use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tracing::{info, warn};

// ─── AppConfig ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default = "default_display")]
    pub display: DisplayConfig,
    #[serde(default)]
    pub shortcuts: ShortcutConfig,
    #[serde(default)]
    pub sound: SoundConfig,
    #[serde(default)]
    pub general: GeneralConfig,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            display: default_display(),
            shortcuts: ShortcutConfig::default(),
            sound: SoundConfig::default(),
            general: GeneralConfig::default(),
        }
    }
}

// ─── Display ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayConfig {
    #[serde(default = "default_position")]
    pub position: String,
    #[serde(default = "default_opacity")]
    pub opacity: f32,
    #[serde(default = "default_layout")]
    pub layout: String,
    #[serde(default = "default_true")]
    pub show_tool_names: bool,
    #[serde(default = "default_true")]
    pub show_session_time: bool,
    #[serde(default)]
    pub window_x: Option<i32>,
    #[serde(default)]
    pub window_y: Option<i32>,
}

fn default_display() -> DisplayConfig {
    DisplayConfig {
        position: default_position(),
        opacity: default_opacity(),
        layout: default_layout(),
        show_tool_names: true,
        show_session_time: true,
        window_x: None,
        window_y: None,
    }
}

fn default_position() -> String {
    "top-center".to_string()
}
fn default_opacity() -> f32 {
    1.0
}
fn default_layout() -> String {
    "clean".to_string()
}
fn default_true() -> bool {
    true
}

// ─── Shortcuts ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutConfig {
    #[serde(default = "default_toggle_panel")]
    pub toggle_panel: String,
    #[serde(default = "default_approve_all")]
    pub approve_all: String,
    #[serde(default = "default_deny_all")]
    pub deny_all: String,
}

impl Default for ShortcutConfig {
    fn default() -> Self {
        Self {
            toggle_panel: default_toggle_panel(),
            approve_all: default_approve_all(),
            deny_all: default_deny_all(),
        }
    }
}

fn default_toggle_panel() -> String {
    "CmdOrCtrl+Shift+V".to_string()
}
fn default_approve_all() -> String {
    "CmdOrCtrl+Shift+A".to_string()
}
fn default_deny_all() -> String {
    "CmdOrCtrl+Shift+D".to_string()
}

// ─── Sound ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoundConfig {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_volume")]
    pub volume: f32,
}

impl Default for SoundConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            volume: 0.7,
        }
    }
}

fn default_volume() -> f32 {
    0.7
}

// ─── General ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneralConfig {
    #[serde(default)]
    pub launch_at_login: bool,
    #[serde(default = "default_true")]
    pub auto_install_hooks: bool,
    #[serde(default = "default_stale_session_minutes")]
    pub stale_session_cleanup_minutes: u64,
}

impl Default for GeneralConfig {
    fn default() -> Self {
        Self {
            launch_at_login: false,
            auto_install_hooks: true,
            stale_session_cleanup_minutes: default_stale_session_minutes(),
        }
    }
}

fn default_stale_session_minutes() -> u64 {
    15
}

// ─── Config file I/O ───

fn config_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("AgentEye")
}

fn config_path() -> PathBuf {
    config_dir().join("config.json")
}

pub fn load_config() -> AppConfig {
    let path = config_path();
    if path.exists() {
        match std::fs::read_to_string(&path) {
            Ok(content) => match serde_json::from_str::<AppConfig>(&content) {
                Ok(config) => {
                    info!("Config loaded from {}", path.display());
                    return config;
                }
                Err(e) => {
                    warn!("Failed to parse config, using defaults: {e}");
                }
            },
            Err(e) => {
                warn!("Failed to read config file: {e}");
            }
        }
    } else {
        info!("No config file found, using defaults");
    }
    let config = AppConfig::default();
    // Save defaults so the file exists for future edits
    let _ = save_config(&config);
    config
}

pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let dir = config_dir();
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {e}"))?;
    let path = config_path();
    let content =
        serde_json::to_string_pretty(config).map_err(|e| format!("Failed to serialize: {e}"))?;
    std::fs::write(&path, content).map_err(|e| format!("Failed to write config: {e}"))?;
    info!("Config saved to {}", path.display());
    Ok(())
}
