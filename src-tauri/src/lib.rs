//! The whole game runs in the web view. The native shell opens the window and
//! stores save games as files in the app data directory
//! (~/Library/Application Support/com.epochs.game/saves on macOS):
//! `<slot>.sav` holds the game, `<slot>.meta.json` the list entry (name, time,
//! era, faction, thumbnail) so the Save/Load screen can list saves quickly.

use std::fs;
use std::path::PathBuf;
use tauri::Manager;

fn saves_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("saves");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Slot names become file names: allow only letters, digits, '-' and '_'.
fn check_slot(slot: &str) -> Result<(), String> {
    if slot.is_empty() || slot.len() > 64 || !slot.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(format!("bad save slot name: {slot:?}"));
    }
    Ok(())
}

/// Write to a temp file, then rename, so a crash mid-save never leaves a half file.
fn write_atomic(path: &PathBuf, data: &str) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, data).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_write(app: tauri::AppHandle, slot: String, data: String, meta: String) -> Result<(), String> {
    check_slot(&slot)?;
    let dir = saves_dir(&app)?;
    write_atomic(&dir.join(format!("{slot}.sav")), &data)?;
    write_atomic(&dir.join(format!("{slot}.meta.json")), &meta)
}

#[tauri::command]
fn save_read(app: tauri::AppHandle, slot: String) -> Result<Option<String>, String> {
    check_slot(&slot)?;
    let path = saves_dir(&app)?.join(format!("{slot}.sav"));
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_list(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let dir = saves_dir(&app)?;
    let mut out = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.to_string_lossy().ends_with(".meta.json") {
            if let Ok(text) = fs::read_to_string(&path) {
                out.push(text);
            }
        }
    }
    Ok(out)
}

#[tauri::command]
fn save_delete(app: tauri::AppHandle, slot: String) -> Result<(), String> {
    check_slot(&slot)?;
    let dir = saves_dir(&app)?;
    for name in [format!("{slot}.sav"), format!("{slot}.meta.json")] {
        let p = dir.join(name);
        if p.exists() {
            fs::remove_file(p).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Quit Game: close the app cleanly.
#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_write, save_read, save_list, save_delete, quit_app])
        .run(tauri::generate_context!())
        .expect("error while running Nations Through Fire");
}
