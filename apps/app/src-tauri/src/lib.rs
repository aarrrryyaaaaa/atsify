use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::Serialize;
use std::path::Path;
use std::sync::Mutex;

#[derive(Clone, Serialize)]
pub struct LaunchFileDto {
    pub name: String,
    pub bytes_b64: String,
}

#[derive(Clone, Serialize)]
pub struct LaunchPayload {
    pub mode: String,
    pub files: Vec<LaunchFileDto>,
}

struct LaunchState(Mutex<Option<LaunchPayload>>);

fn collect_cli_launch_payload() -> Option<LaunchPayload> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        return None;
    }

    let mut mode = String::from("open");
    let mut files = Vec::new();

    for arg in args {
        let trimmed = arg.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(m) = trimmed.strip_prefix("--mode=") {
            let lower = m.to_ascii_lowercase();
            if lower == "esign" || lower == "convert" || lower == "open" {
                mode = lower;
            }
            continue;
        }
        if trimmed.starts_with('-') {
            continue;
        }

        let path = Path::new(trimmed);
        if path.is_file() {
            if let Ok(bytes) = std::fs::read(path) {
                let name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("dokumen")
                    .to_string();
                files.push(LaunchFileDto {
                    name,
                    bytes_b64: B64.encode(bytes),
                });
            }
        }
    }

    if files.is_empty() && mode == "open" {
        return None;
    }

    Some(LaunchPayload { mode, files })
}

#[cfg(target_os = "windows")]
fn ensure_windows_explorer_menus() {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let Ok(exe_path) = std::env::current_exe() else {
        return;
    };
    let Some(exe_str) = exe_path.to_str() else {
        return;
    };
    // Skip dev debug binary paths if running inside target\debug unless installed
    let icon_val = format!("{exe_str},0");

    let entries = [
        (
            r"HKCU\Software\Classes\*\shell\AtsifyOpen",
            "Buka dengan Atsify",
            format!("\"{exe_str}\" --mode=open \"%1\""),
        ),
        (
            r"HKCU\Software\Classes\*\shell\AtsifyESign",
            "Atsify — E-Sign",
            format!("\"{exe_str}\" --mode=esign \"%1\""),
        ),
        (
            r"HKCU\Software\Classes\*\shell\AtsifyConvert",
            "Atsify — Convert File",
            format!("\"{exe_str}\" --mode=convert \"%1\""),
        ),
    ];

    for (key, label, cmd) in entries {
        let _ = std::process::Command::new("reg")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["add", key, "/ve", "/d", label, "/f"])
            .status();
        let _ = std::process::Command::new("reg")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["add", key, "/v", "Icon", "/d", &icon_val, "/f"])
            .status();
        let cmd_key = format!(r"{key}\command");
        let _ = std::process::Command::new("reg")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["add", &cmd_key, "/ve", "/d", &cmd, "/f"])
            .status();
    }
}

#[tauri::command]
fn take_launch_payload(state: tauri::State<'_, LaunchState>) -> Option<LaunchPayload> {
    state.0.lock().ok().and_then(|mut guard| guard.take())
}

#[tauri::command]
fn engine_info() -> String {
    format!("atsify-core {}", atsify_core::ENGINE_VERSION)
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("mailto:"))
    {
        return Err("Skema tautan tidak diizinkan".into());
    }

    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("cmd")
        .args(["/C", "start", "", trimmed])
        .status();

    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(trimmed).status();

    #[cfg(all(unix, not(target_os = "macos")))]
    let status = std::process::Command::new("xdg-open").arg(trimmed).status();

    status
        .map_err(|e| format!("Gagal membuka tautan: {e}"))?
        .success()
        .then_some(())
        .ok_or_else(|| "Gagal meluncurkan aplikasi tujuan".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_payload = collect_cli_launch_payload();

    tauri::Builder::default()
        .manage(LaunchState(Mutex::new(initial_payload)))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            engine_info,
            open_external_url,
            take_launch_payload
        ])
        .setup(|app| {
            #[cfg(target_os = "windows")]
            std::thread::spawn(|| {
                ensure_windows_explorer_menus();
            });

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
