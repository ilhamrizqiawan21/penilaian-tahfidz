mod commands;
#[cfg(test)]
mod contract_tests;
mod dto;
mod error;
mod state;

use tauri::Manager;

use crate::state::AppState;

const DATABASE_FILE: &str = "tahfidz.sqlite";

fn import_resources(state: &AppState, dir: &std::path::Path) -> error::AppResult<()> {
    use tahfidz_core::error::CoreError;
    let read = |name: &str| std::fs::read_to_string(dir.join(name)).map_err(CoreError::from);
    let text = read("quran-uthmani.txt")?;
    let xml = read("quran-data.xml")?;
    // Koneksi sementara agar pembaca WAL tetap bisa memeriksa setup_status.
    let mut writer = tahfidz_core::db::open(&state.data_path)?;
    Ok(tahfidz_core::quran::install(&mut writer, &text, &xml)?)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_path = app.path().app_data_dir()?.join(DATABASE_FILE);
            let conn = tahfidz_core::db::open(&data_path)?;
            let ready = tahfidz_core::settings::quran_ready(&conn)?;
            app.manage(AppState::new(conn, data_path));
            if !ready {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let state = handle.state::<AppState>();
                    let result = handle
                        .path()
                        .resource_dir()
                        .map_err(|_| "Folder referensi tidak ditemukan.")
                        .and_then(|dir| {
                            import_resources(&state, &dir.join("resources/quran")).map_err(|e| {
                                match e {
                                    error::AppError::Core(
                                        tahfidz_core::error::CoreError::InvalidState(_),
                                    ) => "Berkas Tanzil tidak sesuai. Pasang ulang aplikasi.",
                                    error::AppError::Core(tahfidz_core::error::CoreError::Io(
                                        _,
                                    )) => "Berkas Tanzil tidak dapat dibaca.",
                                    _ => "Referensi Al-Qur’an gagal disimpan.",
                                }
                            })
                        });
                    if let Err(message) = result {
                        log::error!("{message}");
                        let _ = state.import_error.set(message);
                    }
                });
            }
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
            commands::quran::quran_surahs,
            commands::quran::quran_juz,
            commands::quran::quran_page,
            commands::quran::quran_ayahs,
            commands::quran::quran_range_summary,
            commands::quran::quran_attribution,
        ])
        .run(tauri::generate_context!())
        .expect("aplikasi Mutaba'ah Tahfidz gagal dijalankan");
}
