use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, ShortcutState};
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use tokio_tungstenite::{accept_async, tungstenite::Message};

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AgentPayload {
    state: String,
    message: String,
    progress: Option<u8>,
    #[serde(rename = "actionOptions")]
    action_options: Option<Vec<String>>,
    log: Option<String>,
}

type WsSink = futures_util::stream::SplitSink<
    tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>,
    Message,
>;

struct AppState {
    ws_writer: Arc<Mutex<Option<WsSink>>>,
}

/// Toggle click-through (mouse passthrough) on the main window
#[tauri::command]
async fn set_ignore_cursor(app: AppHandle, ignore: bool) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Send a response back through the active WebSocket connection
#[tauri::command]
async fn send_ws_response(
    state: tauri::State<'_, AppState>,
    message: String,
) -> Result<(), String> {
    let mut guard = state.ws_writer.lock().await;
    if let Some(writer) = guard.as_mut() {
        writer
            .send(Message::Text(message.into()))
            .await
            .map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("No active WebSocket connection".into())
    }
}

async fn start_ws_server(app: AppHandle, ws_writer: Arc<Mutex<Option<WsSink>>>) {
    let addr: SocketAddr = "127.0.0.1:14141".parse().unwrap();
    let listener = TcpListener::bind(&addr)
        .await
        .expect("Failed to bind WebSocket server");
    println!("AgentEye WebSocket server listening on ws://{}", addr);

    loop {
        if let Ok((stream, peer)) = listener.accept().await {
            let app_handle = app.clone();
            let writer_ref = ws_writer.clone();
            tokio::spawn(async move {
                println!("New WebSocket connection from: {}", peer);
                let ws_stream = match accept_async(stream).await {
                    Ok(ws) => ws,
                    Err(e) => {
                        eprintln!("WebSocket handshake error: {}", e);
                        return;
                    }
                };

                let (write, mut read) = ws_stream.split();
                *writer_ref.lock().await = Some(write);

                while let Some(msg) = read.next().await {
                    match msg {
                        Ok(msg) if msg.is_text() => {
                            let text = msg.into_text().unwrap_or_default();
                            match serde_json::from_str::<AgentPayload>(&text) {
                                Ok(payload) => {
                                    let _ = app_handle.emit("agent-state", &payload);
                                }
                                Err(e) => {
                                    eprintln!("Invalid JSON payload: {}", e);
                                }
                            }
                        }
                        Ok(msg) if msg.is_close() => break,
                        Err(e) => {
                            eprintln!("WebSocket error: {}", e);
                            break;
                        }
                        _ => {}
                    }
                }

                *writer_ref.lock().await = None;
                println!("WebSocket connection closed: {}", peer);
            });
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let ws_writer: Arc<Mutex<Option<WsSink>>> = Arc::new(Mutex::new(None));
    let ws_writer_for_setup = ws_writer.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == ShortcutState::Pressed
                        && shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyE)
                    {
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .build(),
        )
        .manage(AppState { ws_writer })
        .invoke_handler(tauri::generate_handler![set_ignore_cursor, send_ws_response])
        .setup(move |app| {
            // Register Ctrl+Shift+E global shortcut
            app.global_shortcut().register("CmdOrCtrl+Shift+E").ok();

            if let Some(window) = app.get_webview_window("main") {
                // Force transparent background to prevent gray frame on Windows
                let _ = window.set_background_color(Some(tauri::utils::config::Color(0, 0, 0, 0)));
                let _ = window.set_ignore_cursor_events(true);

                // Center the fixed-size window on primary monitor
                if let Ok(Some(monitor)) = window.primary_monitor() {
                    let screen_w = monitor.size().width as f64 / monitor.scale_factor();
                    let x = ((screen_w - 400.0) / 2.0) as i32;
                    let _ = window.set_position(tauri::LogicalPosition::new(x, 0));
                }
            }

            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(start_ws_server(app_handle, ws_writer_for_setup));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
