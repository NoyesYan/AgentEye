use serde::Serialize;
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub arch: String,
}

pub fn get_info() -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

/// Focus a terminal window by its PID
#[cfg(windows)]
pub fn focus_terminal(pid: u32) -> Result<(), String> {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible,
        SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    struct SearchData {
        target_pid: u32,
        found_hwnd: Option<HWND>,
    }

    unsafe extern "system" fn enum_callback(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let data = &mut *(lparam.0 as *mut SearchData);
        let mut window_pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut window_pid));

        if window_pid == data.target_pid && IsWindowVisible(hwnd).as_bool() {
            data.found_hwnd = Some(hwnd);
            return BOOL(0); // Stop enumeration
        }
        BOOL(1) // Continue
    }

    let mut data = SearchData {
        target_pid: pid,
        found_hwnd: None,
    };

    unsafe {
        let _ = EnumWindows(
            Some(enum_callback),
            LPARAM(&mut data as *mut SearchData as isize),
        );
    }

    if let Some(hwnd) = data.found_hwnd {
        unsafe {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
        }
        info!("Focused terminal window for PID {pid}");
        Ok(())
    } else {
        warn!("No visible window found for PID {pid}");
        Err(format!("No window found for PID {pid}"))
    }
}

#[cfg(not(windows))]
pub fn focus_terminal(_pid: u32) -> Result<(), String> {
    Err("Terminal focus not implemented on this platform".to_string())
}
