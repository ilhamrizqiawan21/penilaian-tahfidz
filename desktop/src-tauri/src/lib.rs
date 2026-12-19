mod commands;
mod error;
mod state;

use tauri::Manager;

use crate::state::AppState;

const DATABASE_FILE: &str = "tahfidz.sqlite";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_path = app.path().app_data_dir()?.join(DATABASE_FILE);
            let conn = tahfidz_core::db::open(&data_path)?;
            app.manage(AppState::new(conn, data_path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![commands::system::app_info])
        .run(tauri::generate_context!())
        .expect("aplikasi Mutaba'ah Tahfidz gagal dijalankan");
}
