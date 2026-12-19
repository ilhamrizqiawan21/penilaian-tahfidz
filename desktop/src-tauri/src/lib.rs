mod commands;
#[cfg(test)]
mod contract_tests;
mod dto;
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
        .invoke_handler(tauri::generate_handler![
            commands::system::app_info,
            commands::system::setup_status,
            commands::system::settings_get,
            commands::system::settings_update,
            commands::system::calendar_get,
            commands::system::off_day_set,
            commands::system::off_day_remove,
            commands::system::weekly_off_days_set,
            commands::system::audit_events_list,
        ])
        .run(tauri::generate_context!())
        .expect("aplikasi Mutaba'ah Tahfidz gagal dijalankan");
}
