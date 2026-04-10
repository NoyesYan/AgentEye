use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use tauri::{AppHandle, Emitter, Manager};
use tokio::net::TcpListener;
use tokio_tungstenite::accept_async;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AgentPayload {
    state: String,
    message: String,
    progress: Option<u8>,
    #[serde(rename = "actionOptions")]
    action_options: Option<Vec<String>>,
    log: Option<String>,
}

/// Resize the main window to fit the current state
#[tauri::command]
async fn resize_window(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;
    let size = tauri::LogicalSize::new(width, height);
    window.set_size(size).map_err(|e| e.to_string())?;

    // Re-center horizontally on the primary monitor
    if let Ok(monitor) = window.primary_monitor() {
        if let Some(monitor) = monitor {
            let screen_width = monitor.size().width as f64 / monitor.scale_factor();
            let x = ((screen_width - width) / 2.0) as i32;
            window
                .set_position(tauri::LogicalPosition::new(x, 0))
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Toggle click-through (mouse passthrough) on the main window
#[tauri::command]
async fn set_ignore_cursor(app: AppHandle, ignore: bool) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("window not found")?;
    window.set_ignore_cursor_events(ignore).map_err(|e| e.to_string())?;
    Ok(())
}

async fn start_ws_server(app: AppHandle) {
    let addr: SocketAddr = "127.0.0.1:14141".parse().unwrap();
    let listener = TcpListener::bind(&addr).await.expect("Failed to bind WebSocket server");
    println!("AgentEye WebSocket server listening on ws://{}", addr);

    loop {
        if let Ok((stream, peer)) = listener.accept().await {
            let app_handle = app.clone();
            tokio::spawn(async move {
                println!("New WebSocket connection from: {}", peer);
                let ws_stream = match accept_async(stream).await {
                    Ok(ws) => ws,
                    Err(e) => {
                        eprintln!("WebSocket handshake error: {}", e);
                        return;
                    }
                };

                let (_write, mut read) = ws_stream.split();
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
                println!("WebSocket connection closed: {}", peer);
            });
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![resize_window, set_ignore_cursor])
        .setup(|app| {
            // Set initial mouse passthrough
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_ignore_cursor_events(true);
            }

            // Start WebSocket server in background
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(start_ws_server(app_handle));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
