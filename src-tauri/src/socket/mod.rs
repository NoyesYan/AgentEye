use crate::sessions::{HookEvent, LegacyPayload, SharedSessionStore};
use futures_util::StreamExt;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use tokio_tungstenite::accept_async;
use tracing::{error, info, warn};

type WsSink = futures_util::stream::SplitSink<
    tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>,
    tokio_tungstenite::tungstenite::Message,
>;

/// Active WebSocket connections for responding to MCP clients
pub type WsConnections = Arc<Mutex<std::collections::HashMap<String, WsSink>>>;

pub fn new_ws_connections() -> WsConnections {
    Arc::new(Mutex::new(std::collections::HashMap::new()))
}

// ─── WebSocket Server (MCP compatibility) ───

pub async fn start_ws_server(
    app: AppHandle,
    store: SharedSessionStore,
    connections: WsConnections,
) {
    let addr = "127.0.0.1:14141";

    // Retry binding with backoff — handles port still held by a dying instance
    let listener = {
        let mut attempts = 0;
        loop {
            match TcpListener::bind(addr).await {
                Ok(l) => {
                    info!("WebSocket server listening on {addr}");
                    break l;
                }
                Err(e) => {
                    attempts += 1;
                    if attempts >= 5 {
                        error!(
                            "Failed to bind WebSocket on {addr} after {attempts} attempts: {e}. \
                             Another AgentEye instance may be running."
                        );
                        // Notify the frontend about the port conflict
                        let _ = app.emit(
                            "server-error",
                            "Port 14141 is in use. Another AgentEye instance may be running.",
                        );
                        return;
                    }
                    warn!("Port {addr} busy, retrying in 1s (attempt {attempts}/5): {e}");
                    tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                }
            }
        }
    };

    loop {
        match listener.accept().await {
            Ok((stream, peer)) => {
                info!("WS connection from {peer}");
                let app = app.clone();
                let store = store.clone();
                let connections = connections.clone();

                tauri::async_runtime::spawn(async move {
                    let ws_stream = match accept_async(stream).await {
                        Ok(ws) => ws,
                        Err(e) => {
                            warn!("WS handshake failed: {e}");
                            return;
                        }
                    };

                    let (sink, mut stream) = ws_stream.split();
                    let conn_id = uuid::Uuid::new_v4().to_string();
                    connections.lock().await.insert(conn_id.clone(), sink);

                    while let Some(msg) = stream.next().await {
                        match msg {
                            Ok(tokio_tungstenite::tungstenite::Message::Text(text)) => {
                                handle_ws_message(&app, &store, &text).await;
                            }
                            Ok(tokio_tungstenite::tungstenite::Message::Close(_)) => break,
                            Err(e) => {
                                warn!("WS error: {e}");
                                break;
                            }
                            _ => {}
                        }
                    }

                    connections.lock().await.remove(&conn_id);
                    info!("WS connection {conn_id} closed");
                });
            }
            Err(e) => {
                error!("WS accept error: {e}");
            }
        }
    }
}

async fn handle_ws_message(app: &AppHandle, store: &SharedSessionStore, text: &str) {
    // Try parsing as a HookEvent first
    if let Ok(hook_event) = serde_json::from_str::<HookEvent>(text) {
        if hook_event.hook_event_name.len() > 0 {
            let mut store = store.lock().await;
            if let Some(_session_id) = store.apply_hook_event(&hook_event) {
                let sessions = store.get_sessions();
                drop(store);
                let _ = app.emit("sessions-updated", &sessions);
                return;
            }
        }
    }

    // Fallback: parse as legacy MCP payload
    if let Ok(payload) = serde_json::from_str::<LegacyPayload>(text) {
        let session_id = "mcp-default".to_string();
        let mut store = store.lock().await;
        store.apply_legacy_payload(&payload, &session_id);
        let sessions = store.get_sessions();
        drop(store);
        let _ = app.emit("sessions-updated", &sessions);
        // Also emit legacy event for backward compat
        let _ = app.emit("agent-state", &payload);
    } else {
        warn!("Failed to parse WS message: {text}");
    }
}

// ─── Named Pipe Server (Windows) ───

#[cfg(windows)]
pub async fn start_pipe_server(
    app: AppHandle,
    store: SharedSessionStore,
) {
    use tokio::net::windows::named_pipe::{PipeMode, ServerOptions};

    let pipe_name = r"\\.\pipe\agenteye";
    info!("Named pipe server starting on {pipe_name}");

    loop {
        let server = match ServerOptions::new()
            .pipe_mode(PipeMode::Byte)
            .first_pipe_instance(false)
            .create(pipe_name)
        {
            Ok(s) => s,
            Err(e) => {
                error!("Failed to create named pipe: {e}");
                tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                continue;
            }
        };

        match server.connect().await {
            Ok(()) => {
                let app = app.clone();
                let store = store.clone();

                tauri::async_runtime::spawn(async move {
                    handle_pipe_connection(app, store, server).await;
                });
            }
            Err(e) => {
                error!("Pipe connect error: {e}");
            }
        }
    }
}

#[cfg(windows)]
async fn handle_pipe_connection(
    app: AppHandle,
    store: SharedSessionStore,
    pipe: tokio::net::windows::named_pipe::NamedPipeServer,
) {
    let (reader, mut writer) = tokio::io::split(pipe);
    let mut buf_reader = BufReader::new(reader);
    let mut line = String::new();

    loop {
        line.clear();
        match buf_reader.read_line(&mut line).await {
            Ok(0) => break, // EOF
            Ok(_) => {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }

                if let Ok(hook_event) = serde_json::from_str::<HookEvent>(trimmed) {
                    let is_permission_req =
                        hook_event.hook_event_name == "PermissionRequest";

                    let mut store_lock = store.lock().await;
                    let session_id = store_lock.apply_hook_event(&hook_event);
                    let sessions = store_lock.get_sessions();

                    if is_permission_req {
                        if let Some(ref sid) = session_id {
                            // Create a oneshot channel for held connection
                            let (tx, rx) =
                                tokio::sync::oneshot::channel();
                            let perm =
                                crate::sessions::PendingPermission {
                                    request_id: uuid::Uuid::new_v4().to_string(),
                                    session_id: sid.clone(),
                                    tool_name: hook_event
                                        .tool_name
                                        .unwrap_or_default(),
                                    tool_input: hook_event
                                        .tool_input
                                        .unwrap_or(serde_json::Value::Null),
                                    responder: tx,
                                };
                            store_lock.add_pending_permission(perm);
                            drop(store_lock);

                            let _ = app.emit("sessions-updated", &sessions);
                            let _ = app.emit("permission-requested", &sid);

                            // Hold the connection — wait for user response or timeout
                            let response = tokio::time::timeout(
                                std::time::Duration::from_secs(300),
                                rx,
                            )
                            .await;

                            let hook_response = match response {
                                Ok(Ok(resp)) => serde_json::json!({
                                    "hookSpecificOutput": {
                                        "decision": {
                                            "behavior": resp.behavior
                                        }
                                    }
                                }),
                                _ => serde_json::json!({
                                    "hookSpecificOutput": {
                                        "decision": {
                                            "behavior": "deny"
                                        }
                                    }
                                }),
                            };

                            let response_str =
                                serde_json::to_string(&hook_response)
                                    .unwrap_or_default()
                                    + "\n";
                            let _ = writer.write_all(response_str.as_bytes()).await;
                            continue;
                        }
                    }

                    drop(store_lock);
                    let _ = app.emit("sessions-updated", &sessions);
                } else {
                    warn!("Pipe: failed to parse: {trimmed}");
                }
            }
            Err(e) => {
                warn!("Pipe read error: {e}");
                break;
            }
        }
    }
}

#[cfg(not(windows))]
pub async fn start_pipe_server(
    _app: AppHandle,
    _store: SharedSessionStore,
) {
    // Unix socket implementation would go here
    info!("Named pipe server not available on this platform (use Unix socket)");
}
