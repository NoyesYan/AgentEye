mod config;
mod hooks;
mod platform;
mod sessions;
mod socket;
mod sound;

use futures_util::SinkExt;
use sessions::{PermissionResponse, SharedSessionStore};
use std::sync::Arc;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, ShortcutState};
use tokio::sync::Mutex;
use tokio_tungstenite::tungstenite::Message;
use tracing::info;

// ─── App State ───

pub struct AppState {
    pub store: SharedSessionStore,
    pub ws_connections: socket::WsConnections,
    pub sound: sound::SoundManager,
    pub config: Arc<Mutex<config::AppConfig>>,
}

// ─── Tauri Commands ───

#[tauri::command]
async fn set_ignore_cursor(app: AppHandle, ignore: bool) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn get_sessions(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<sessions::Session>, String> {
    let store = state.store.lock().await;
    Ok(store.get_sessions())
}

#[tauri::command]
async fn approve_permission(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    session_id: String,
    decision: String,
) -> Result<(), String> {
    let response = PermissionResponse {
        behavior: decision.clone(),
        reason: None,
    };
    let mut store = state.store.lock().await;
    if store.resolve_permission(&session_id, response) {
        let sessions = store.get_sessions();
        drop(store);
        let _ = app.emit("sessions-updated", &sessions);
        // Play approval sound
        state.sound.play("approval");

        // Send action_response to WebSocket clients (for MCP bridge compatibility)
        let ws_msg = serde_json::json!({
            "type": "action_response",
            "session_id": session_id,
            "choice": decision,
        });
        let msg_text = Message::Text(ws_msg.to_string().into());
        let mut conns = state.ws_connections.lock().await;
        for tx in conns.values_mut() {
            let _ = tx.send(msg_text.clone()).await;
        }

        Ok(())
    } else {
        Err("No pending permission for this session".into())
    }
}

#[tauri::command]
async fn answer_question(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    session_id: String,
    answer: serde_json::Value,
) -> Result<(), String> {
    let mut store = state.store.lock().await;
    if store.resolve_question(&session_id, answer) {
        let sessions = store.get_sessions();
        drop(store);
        let _ = app.emit("sessions-updated", &sessions);
        Ok(())
    } else {
        Err("No pending question for this session".into())
    }
}

#[tauri::command]
async fn get_config(
    state: tauri::State<'_, AppState>,
) -> Result<config::AppConfig, String> {
    let config = state.config.lock().await;
    Ok(config.clone())
}

#[tauri::command]
async fn update_config(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    new_config: config::AppConfig,
) -> Result<(), String> {
    // Sync autostart with OS
    let autostart = app.autolaunch();
    if new_config.general.launch_at_login {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }

    config::save_config(&new_config)?;
    let mut config = state.config.lock().await;
    *config = new_config;
    Ok(())
}

#[tauri::command]
async fn install_hooks() -> Result<Vec<String>, String> {
    hooks::install_all()
}

#[tauri::command]
async fn install_copilot_hooks(project_dir: String) -> Result<String, String> {
    hooks::install_copilot_hook_for_project(&project_dir)
}

#[tauri::command]
async fn detect_tools() -> Result<Vec<String>, String> {
    Ok(hooks::detect_installed_tools())
}

#[tauri::command]
async fn play_sound(
    state: tauri::State<'_, AppState>,
    name: String,
) -> Result<(), String> {
    state.sound.play(&name);
    Ok(())
}

#[tauri::command]
async fn get_platform_info() -> Result<platform::PlatformInfo, String> {
    Ok(platform::get_info())
}

#[tauri::command]
async fn focus_terminal(pid: u32) -> Result<(), String> {
    platform::focus_terminal(pid)
}

/// Send response back through a WebSocket connection (MCP compat)
#[tauri::command]
async fn send_ws_response(
    state: tauri::State<'_, AppState>,
    message: String,
) -> Result<(), String> {
    let mut conns = state.ws_connections.lock().await;
    // Send to all connections (broadcast)
    let mut to_remove = Vec::new();
    for (id, sink) in conns.iter_mut() {
        if let Err(e) = sink.send(Message::Text(message.clone().into())).await {
            tracing::warn!("Failed to send WS response to {id}: {e}");
            to_remove.push(id.clone());
        }
    }
    for id in to_remove {
        conns.remove(&id);
    }
    Ok(())
}

#[tauri::command]
async fn resize_window(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;

    // Adjust horizontal position to maintain center when width changes
    if let (Ok(old_size), Ok(pos), Ok(scale)) = (
        window.outer_size(),
        window.outer_position(),
        window.scale_factor(),
    ) {
        let old_w = old_size.width as f64 / scale;
        if (old_w - width).abs() > 1.0 {
            let dx = (old_w - width) / 2.0;
            let new_x = (pos.x as f64 / scale) + dx;
            let new_y = pos.y as f64 / scale;
            let _ = window.set_position(tauri::LogicalPosition::new(new_x as i32, new_y as i32));
        }
    }

    window
        .set_size(tauri::LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn save_window_position(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;
    let pos = window.outer_position().map_err(|e| e.to_string())?;
    let scale = window
        .scale_factor()
        .map_err(|e| e.to_string())?;
    let logical_x = (pos.x as f64 / scale) as i32;
    let logical_y = (pos.y as f64 / scale) as i32;

    let mut config = state.config.lock().await;
    config.display.window_x = Some(logical_x);
    config.display.window_y = Some(logical_y);
    config::save_config(&config).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn approve_all(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<u32, String> {
    let mut store = state.store.lock().await;
    let pending_ids: Vec<String> = store
        .get_sessions()
        .iter()
        .filter(|s| s.status == sessions::SessionStatus::WaitingForApproval)
        .map(|s| s.id.clone())
        .collect();
    let mut count = 0u32;
    let mut approved_ids = Vec::new();
    for id in &pending_ids {
        let response = PermissionResponse {
            behavior: "allow".to_string(),
            reason: None,
        };
        if store.resolve_permission(id, response) {
            count += 1;
            approved_ids.push(id.clone());
        }
    }
    if count > 0 {
        let sessions = store.get_sessions();
        drop(store);
        let _ = app.emit("sessions-updated", &sessions);
        state.sound.play("approval");

        // Broadcast action_response to WebSocket clients
        let mut conns = state.ws_connections.lock().await;
        for sid in &approved_ids {
            let ws_msg = serde_json::json!({
                "type": "action_response",
                "session_id": sid,
                "choice": "allow",
            });
            let msg = Message::Text(ws_msg.to_string().into());
            for tx in conns.values_mut() {
                let _ = tx.send(msg.clone()).await;
            }
        }
    }
    Ok(count)
}

#[tauri::command]
async fn deny_all(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<u32, String> {
    let mut store = state.store.lock().await;
    let pending_ids: Vec<String> = store
        .get_sessions()
        .iter()
        .filter(|s| s.status == sessions::SessionStatus::WaitingForApproval)
        .map(|s| s.id.clone())
        .collect();
    let mut count = 0u32;
    let mut denied_ids = Vec::new();
    for id in &pending_ids {
        let response = PermissionResponse {
            behavior: "deny".to_string(),
            reason: None,
        };
        if store.resolve_permission(id, response) {
            count += 1;
            denied_ids.push(id.clone());
        }
    }
    if count > 0 {
        let sessions = store.get_sessions();
        drop(store);
        let _ = app.emit("sessions-updated", &sessions);

        // Broadcast action_response to WebSocket clients
        let mut conns = state.ws_connections.lock().await;
        for sid in &denied_ids {
            let ws_msg = serde_json::json!({
                "type": "action_response",
                "session_id": sid,
                "choice": "deny",
            });
            let msg = Message::Text(ws_msg.to_string().into());
            for tx in conns.values_mut() {
                let _ = tx.send(msg.clone()).await;
            }
        }
    }
    Ok(count)
}

// ─── App Entry Point ───

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive("agent_eye=info".parse().unwrap()),
        )
        .init();

    info!("AgentEye starting up");

    // Load config
    let app_config = config::load_config();

    // Create shared state
    let store = sessions::new_shared_store();
    let ws_connections = socket::new_ws_connections();
    let sound_manager = sound::SoundManager::new();

    let app_state = AppState {
        store: store.clone(),
        ws_connections: ws_connections.clone(),
        sound: sound_manager,
        config: Arc::new(Mutex::new(app_config)),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .plugin(tauri_plugin_positioner::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state != ShortcutState::Pressed {
                        return;
                    }

                    // Ctrl+Shift+V — Toggle panel visibility
                    if shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyV) {
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }

                    // Ctrl+Shift+A — Approve all pending permissions
                    if shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyA) {
                        let _ = app.emit("shortcut-approve-all", ());
                    }

                    // Ctrl+Shift+D — Deny all pending permissions
                    if shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyD) {
                        let _ = app.emit("shortcut-deny-all", ());
                    }
                })
                .build(),
        )
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            set_ignore_cursor,
            get_sessions,
            approve_permission,
            answer_question,
            approve_all,
            deny_all,
            get_config,
            update_config,
            install_hooks,
            install_copilot_hooks,
            detect_tools,
            play_sound,
            get_platform_info,
            focus_terminal,
            send_ws_response,
            resize_window,
            save_window_position,
        ])
        .setup(move |app| {
            // Register global shortcuts
            app.global_shortcut().register("CmdOrCtrl+Shift+V").ok();
            app.global_shortcut().register("CmdOrCtrl+Shift+A").ok();
            app.global_shortcut().register("CmdOrCtrl+Shift+D").ok();

            // Setup main window
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_background_color(Some(tauri::utils::config::Color(0, 0, 0, 0)));

                // Restore saved position or default to top-center
                let saved_config = config::load_config();
                if let (Some(x), Some(y)) = (saved_config.display.window_x, saved_config.display.window_y) {
                    let _ = window.set_position(tauri::LogicalPosition::new(x, y));
                } else if let Ok(Some(monitor)) = window.primary_monitor() {
                    let screen_w = monitor.size().width as f64 / monitor.scale_factor();
                    let x = ((screen_w - 340.0) / 2.0) as i32;
                    let _ = window.set_position(tauri::LogicalPosition::new(x, 0));
                }

                // Show the window after positioning
                let _ = window.show();
                let _ = window.set_focus();
            }

            // Build system tray
            let toggle_item = MenuItemBuilder::with_id("toggle", "Toggle Panel")
                .build(app)?;
            let settings_item = MenuItemBuilder::with_id("settings", "Settings")
                .build(app)?;
            let install_hooks_item =
                MenuItemBuilder::with_id("install_hooks", "Install Hooks")
                    .build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit AgentEye")
                .build(app)?;

            let tray_menu = MenuBuilder::new(app)
                .item(&toggle_item)
                .separator()
                .item(&settings_item)
                .item(&install_hooks_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().unwrap())
                .menu(&tray_menu)
                .tooltip("AgentEye")
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "toggle" => {
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                    "settings" => {
                        // Show window and emit event to open settings panel
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                        let _ = app.emit("open-settings", ());
                    }
                    "install_hooks" => {
                        let _ = hooks::install_all();
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // Start WebSocket server
            let app_handle = app.handle().clone();
            let store_for_ws = store.clone();
            let ws_for_server = ws_connections.clone();
            tauri::async_runtime::spawn(async move {
                socket::start_ws_server(app_handle, store_for_ws, ws_for_server).await;
            });

            // Start Named Pipe server
            let app_handle = app.handle().clone();
            let store_for_pipe = store.clone();
            tauri::async_runtime::spawn(async move {
                socket::start_pipe_server(app_handle, store_for_pipe).await;
            });

            // Start session cleanup task
            let store_for_cleanup = store.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(std::time::Duration::from_secs(60)).await;
                    let mut store = store_for_cleanup.lock().await;
                    store.cleanup_stale_sessions(chrono::Duration::minutes(15));
                }
            });

            info!("AgentEye setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
