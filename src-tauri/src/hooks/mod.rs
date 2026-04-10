use std::path::PathBuf;
use tracing::{info, warn};

/// Detect which AI tools are installed on the system
pub fn detect_installed_tools() -> Vec<String> {
    let mut tools = Vec::new();
    let home = dirs::home_dir().unwrap_or_default();

    // Claude Code
    if home.join(".claude").exists() {
        tools.push("claude".to_string());
    }

    // Codex
    if home.join(".codex").exists() {
        tools.push("codex".to_string());
    }

    // Gemini CLI
    if home.join(".gemini").exists() {
        tools.push("gemini".to_string());
    }

    // Cursor
    if home.join(".cursor").exists() {
        tools.push("cursor".to_string());
    }

    info!("Detected tools: {:?}", tools);
    tools
}

/// Install hook scripts for all detected tools
pub fn install_all() -> Result<Vec<String>, String> {
    let tools = detect_installed_tools();
    let mut installed = Vec::new();

    for tool in &tools {
        match install_hook_for(tool) {
            Ok(()) => {
                installed.push(tool.clone());
                info!("Installed hook for {tool}");
            }
            Err(e) => {
                warn!("Failed to install hook for {tool}: {e}");
            }
        }
    }

    Ok(installed)
}

fn install_hook_for(tool: &str) -> Result<(), String> {
    let home = dirs::home_dir().ok_or("No home dir")?;

    match tool {
        "claude" => install_claude_hook(&home),
        "codex" => install_codex_hook(&home),
        "gemini" => install_gemini_hook(&home),
        "cursor" => install_cursor_hook(&home),
        _ => Err(format!("Unknown tool: {tool}")),
    }
}

fn get_hook_script() -> String {
    // Python hook script that communicates via Named Pipe (Windows) or Unix Socket
    r#"#!/usr/bin/env python3
"""AgentEye hook script — sends events to the AgentEye indicator."""
import json
import sys
import os

def send_event(data):
    """Send event data to AgentEye via Named Pipe (Windows) or Unix Socket."""
    if sys.platform == "win32":
        try:
            pipe_path = r"\\.\pipe\agenteye"
            import ctypes
            from ctypes import wintypes
            
            GENERIC_WRITE = 0x40000000
            GENERIC_READ = 0x80000000
            OPEN_EXISTING = 3
            FILE_ATTRIBUTE_NORMAL = 128
            
            kernel32 = ctypes.windll.kernel32
            handle = kernel32.CreateFileW(
                pipe_path,
                GENERIC_READ | GENERIC_WRITE,
                0, None, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, None
            )
            if handle == -1:
                return  # AgentEye not running, silently skip
            
            message = json.dumps(data).encode("utf-8") + b"\n"
            bytes_written = wintypes.DWORD()
            kernel32.WriteFile(handle, message, len(message), ctypes.byref(bytes_written), None)
            
            # Read response if this is a permission request
            if data.get("hook_event_name") == "PermissionRequest":
                buf = ctypes.create_string_buffer(4096)
                bytes_read = wintypes.DWORD()
                kernel32.ReadFile(handle, buf, 4096, ctypes.byref(bytes_read), None)
                response = buf.raw[:bytes_read.value].decode("utf-8").strip()
                kernel32.CloseHandle(handle)
                if response:
                    return json.loads(response)
                return None
            
            kernel32.CloseHandle(handle)
        except Exception:
            pass  # Silently fail if AgentEye is not running
    else:
        try:
            import socket
            sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            sock.connect("/tmp/agenteye.sock")
            message = json.dumps(data).encode("utf-8") + b"\n"
            sock.sendall(message)
            
            if data.get("hook_event_name") == "PermissionRequest":
                response = sock.recv(4096).decode("utf-8").strip()
                sock.close()
                if response:
                    return json.loads(response)
                return None
            sock.close()
        except Exception:
            pass

def main():
    """Entry point for hook invocation."""
    hook_data = {}
    
    # Read from environment or stdin depending on the tool
    if "HOOK_EVENT_NAME" in os.environ:
        hook_data = {
            "session_id": os.environ.get("SESSION_ID", ""),
            "hook_event_name": os.environ.get("HOOK_EVENT_NAME", ""),
            "cwd": os.environ.get("CWD", os.getcwd()),
            "tool_name": os.environ.get("TOOL_NAME", ""),
            "_source": os.environ.get("AGENT_SOURCE", "unknown"),
            "_ppid": os.getppid(),
        }
        
        tool_input_str = os.environ.get("TOOL_INPUT", "")
        if tool_input_str:
            try:
                hook_data["tool_input"] = json.loads(tool_input_str)
            except json.JSONDecodeError:
                hook_data["tool_input"] = {"raw": tool_input_str}
    else:
        # Read JSON from stdin
        try:
            input_data = sys.stdin.read()
            if input_data.strip():
                hook_data = json.loads(input_data)
        except (json.JSONDecodeError, IOError):
            pass
    
    if hook_data:
        result = send_event(hook_data)
        if result:
            print(json.dumps(result))

if __name__ == "__main__":
    main()
"#
    .to_string()
}

fn write_hook_script(dir: &PathBuf) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("mkdir: {e}"))?;
    let script_path = dir.join("agenteye_hook.py");
    std::fs::write(&script_path, get_hook_script())
        .map_err(|e| format!("write: {e}"))?;
    Ok(script_path)
}

fn install_claude_hook(home: &PathBuf) -> Result<(), String> {
    let claude_dir = home.join(".claude");
    let hooks_dir = claude_dir.join("hooks");
    let script_path = write_hook_script(&hooks_dir)?;

    // Update settings.json to register the hook
    let settings_path = claude_dir.join("settings.json");
    let mut settings: serde_json::Value = if settings_path.exists() {
        let content = std::fs::read_to_string(&settings_path)
            .map_err(|e| format!("read settings: {e}"))?;
        serde_json::from_str(&content).unwrap_or(serde_json::json!({}))
    } else {
        serde_json::json!({})
    };

    let hook_cmd = format!("python \"{}\"", script_path.display());
    let hooks = settings
        .as_object_mut()
        .ok_or("settings not object")?
        .entry("hooks")
        .or_insert(serde_json::json!({}));

    for event in &["PreToolUse", "PostToolUse", "Stop"] {
        let event_hooks = hooks
            .as_object_mut()
            .ok_or("hooks not object")?
            .entry(*event)
            .or_insert(serde_json::json!([]));
        if let Some(arr) = event_hooks.as_array_mut() {
            let hook_entry = serde_json::json!({
                "type": "command",
                "command": hook_cmd
            });
            if !arr.iter().any(|h| h.get("command").and_then(|c| c.as_str()) == Some(&hook_cmd)) {
                arr.push(hook_entry);
            }
        }
    }

    let content = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("serialize: {e}"))?;
    std::fs::write(&settings_path, content)
        .map_err(|e| format!("write settings: {e}"))?;

    Ok(())
}

fn install_codex_hook(home: &PathBuf) -> Result<(), String> {
    let codex_dir = home.join(".codex");
    let hooks_dir = codex_dir.join("hooks");
    write_hook_script(&hooks_dir)?;
    info!("Codex hook script installed to {}", hooks_dir.display());
    Ok(())
}

fn install_gemini_hook(home: &PathBuf) -> Result<(), String> {
    let gemini_dir = home.join(".gemini");
    let hooks_dir = gemini_dir.join("hooks");
    write_hook_script(&hooks_dir)?;
    info!("Gemini hook script installed to {}", hooks_dir.display());
    Ok(())
}

fn install_cursor_hook(home: &PathBuf) -> Result<(), String> {
    let cursor_dir = home.join(".cursor");
    let hooks_dir = cursor_dir.join("hooks");
    write_hook_script(&hooks_dir)?;
    info!("Cursor hook script installed to {}", hooks_dir.display());
    Ok(())
}
