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

    // GitHub Copilot CLI
    if home.join(".copilot").exists() {
        tools.push("copilot".to_string());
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
        "copilot" => install_copilot_hook(&home),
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

/// Copilot CLI hook script — reads stdin JSON from Copilot CLI events,
/// maps to AgentEye HookEvent format, and sends to Named Pipe.
fn get_copilot_hook_script() -> String {
    r#"#!/usr/bin/env python3
"""AgentEye hook for GitHub Copilot CLI.

Receives Copilot CLI hook events via stdin, converts to AgentEye
HookEvent format, and sends to the AgentEye Named Pipe.

Usage: python copilot_hook.py <event_type>
  event_type: sessionStart | sessionEnd | userPromptSubmitted |
              preToolUse | postToolUse | errorOccurred
"""
import json
import sys
import os

EVENT_MAP = {
    "sessionStart": "SessionStart",
    "sessionEnd": "SessionEnd",
    "userPromptSubmitted": "UserPromptSubmit",
    "preToolUse": "PreToolUse",
    "postToolUse": "PostToolUse",
    "errorOccurred": "Error",
}

def send_to_pipe(data):
    """Send JSON to AgentEye Named Pipe. Returns response dict or None."""
    if sys.platform != "win32":
        # Unix socket fallback
        try:
            import socket
            sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            sock.connect("/tmp/agenteye.sock")
            sock.sendall(json.dumps(data).encode("utf-8") + b"\n")
            if data.get("hook_event_name") == "PermissionRequest":
                resp = sock.recv(4096).decode("utf-8").strip()
                sock.close()
                return json.loads(resp) if resp else None
            sock.close()
        except Exception:
            pass
        return None

    try:
        import ctypes
        from ctypes import wintypes

        GENERIC_READ = 0x80000000
        GENERIC_WRITE = 0x40000000
        OPEN_EXISTING = 3
        FILE_ATTRIBUTE_NORMAL = 128

        kernel32 = ctypes.windll.kernel32
        handle = kernel32.CreateFileW(
            r"\\.\pipe\agenteye",
            GENERIC_READ | GENERIC_WRITE,
            0, None, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, None,
        )
        if handle == -1:
            return None  # AgentEye not running

        msg = json.dumps(data).encode("utf-8") + b"\n"
        written = wintypes.DWORD()
        kernel32.WriteFile(handle, msg, len(msg), ctypes.byref(written), None)

        # For permission requests, read response back
        if data.get("hook_event_name") == "PermissionRequest":
            buf = ctypes.create_string_buffer(4096)
            read = wintypes.DWORD()
            kernel32.ReadFile(handle, buf, 4096, ctypes.byref(read), None)
            kernel32.CloseHandle(handle)
            raw = buf.raw[:read.value].decode("utf-8").strip()
            return json.loads(raw) if raw else None

        kernel32.CloseHandle(handle)
    except Exception:
        pass
    return None


def main():
    event_type = sys.argv[1] if len(sys.argv) > 1 else ""
    hook_event_name = EVENT_MAP.get(event_type, event_type)
    if not hook_event_name:
        return

    try:
        input_data = json.loads(sys.stdin.read())
    except (json.JSONDecodeError, IOError):
        return

    # Build AgentEye HookEvent
    hook_event = {
        "session_id": f"copilot-{os.getppid()}",
        "hook_event_name": hook_event_name,
        "cwd": input_data.get("cwd", os.getcwd()),
        "_source": "copilot",
        "_ppid": os.getppid(),
    }

    # Map event-specific fields
    if event_type in ("preToolUse", "postToolUse"):
        hook_event["tool_name"] = input_data.get("toolName", "")
        tool_args = input_data.get("toolArgs", "")
        if isinstance(tool_args, str):
            try:
                hook_event["tool_input"] = json.loads(tool_args)
            except (json.JSONDecodeError, ValueError):
                hook_event["tool_input"] = {"raw": tool_args}
        else:
            hook_event["tool_input"] = tool_args

    if event_type == "userPromptSubmitted":
        hook_event["prompt"] = input_data.get("prompt", "")
    elif event_type == "sessionStart":
        hook_event["prompt"] = input_data.get("initialPrompt", "")
    elif event_type == "errorOccurred":
        hook_event["tool_input"] = input_data.get("error", {})

    # Send to AgentEye
    result = send_to_pipe(hook_event)

    # For preToolUse: output permission decision if AgentEye denied
    if event_type == "preToolUse" and result:
        decision = (result.get("hookSpecificOutput", {})
                         .get("decision", {})
                         .get("behavior", "allow"))
        if decision == "deny":
            print(json.dumps({
                "permissionDecision": "deny",
                "permissionDecisionReason": "Denied by AgentEye",
            }))


if __name__ == "__main__":
    main()
"#
    .to_string()
}

fn get_copilot_hooks_json(script_path: &str) -> String {
    // Escape backslashes for JSON
    let escaped = script_path.replace('\\', "\\\\");
    format!(
        r#"{{
  "version": 1,
  "hooks": {{
    "sessionStart": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" sessionStart",
        "powershell": "python \"{escaped}\" sessionStart",
        "timeoutSec": 5
      }}
    ],
    "sessionEnd": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" sessionEnd",
        "powershell": "python \"{escaped}\" sessionEnd",
        "timeoutSec": 5
      }}
    ],
    "userPromptSubmitted": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" userPromptSubmitted",
        "powershell": "python \"{escaped}\" userPromptSubmitted",
        "timeoutSec": 5
      }}
    ],
    "preToolUse": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" preToolUse",
        "powershell": "python \"{escaped}\" preToolUse",
        "timeoutSec": 10
      }}
    ],
    "postToolUse": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" postToolUse",
        "powershell": "python \"{escaped}\" postToolUse",
        "timeoutSec": 5
      }}
    ],
    "errorOccurred": [
      {{
        "type": "command",
        "bash": "python3 \"{escaped}\" errorOccurred",
        "powershell": "python \"{escaped}\" errorOccurred",
        "timeoutSec": 5
      }}
    ]
  }}
}}"#
    )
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

/// Install hooks for GitHub Copilot CLI.
///
/// 1. Writes the Copilot-specific hook Python script to ~/.agenteye/copilot_hook.py
/// 2. Creates .github/hooks/agenteye.json in the user's home directory as a template
fn install_copilot_hook(home: &PathBuf) -> Result<(), String> {
    // Write the Copilot-specific hook script to a global location
    let agenteye_dir = home.join(".agenteye");
    std::fs::create_dir_all(&agenteye_dir).map_err(|e| format!("mkdir: {e}"))?;

    let script_path = agenteye_dir.join("copilot_hook.py");
    std::fs::write(&script_path, get_copilot_hook_script())
        .map_err(|e| format!("write hook script: {e}"))?;
    info!(
        "Copilot CLI hook script installed to {}",
        script_path.display()
    );

    // Generate the .github/hooks/agenteye.json for the user's home as a template
    let template_dir = agenteye_dir.join("templates");
    std::fs::create_dir_all(&template_dir).map_err(|e| format!("mkdir: {e}"))?;

    let hooks_json = get_copilot_hooks_json(&script_path.to_string_lossy());
    let template_path = template_dir.join("copilot-hooks.json");
    std::fs::write(&template_path, &hooks_json)
        .map_err(|e| format!("write template: {e}"))?;

    info!(
        "Copilot CLI hooks template saved to {}",
        template_path.display()
    );

    Ok(())
}

/// Install Copilot CLI hooks into a specific project directory.
/// Creates .github/hooks/agenteye.json in the given project path.
pub fn install_copilot_hook_for_project(project_dir: &str) -> Result<String, String> {
    let home = dirs::home_dir().ok_or("No home dir")?;
    let script_path = home.join(".agenteye").join("copilot_hook.py");

    // Ensure the global hook script exists
    if !script_path.exists() {
        install_copilot_hook(&home)?;
    }

    let hooks_dir = PathBuf::from(project_dir)
        .join(".github")
        .join("hooks");
    std::fs::create_dir_all(&hooks_dir).map_err(|e| format!("mkdir: {e}"))?;

    let hooks_json = get_copilot_hooks_json(&script_path.to_string_lossy());
    let config_path = hooks_dir.join("agenteye.json");
    std::fs::write(&config_path, &hooks_json)
        .map_err(|e| format!("write: {e}"))?;

    info!(
        "Copilot CLI hooks installed to {}",
        config_path.display()
    );

    Ok(config_path.to_string_lossy().to_string())
}
