mod commands;
#[cfg(test)]
mod command_tests;
#[cfg(test)]
mod contract_tests;
#[cfg(test)]
mod document_tests;
mod documents;
mod dto;
mod error;
mod state;

use tauri::Manager;

use crate::state::AppState;

const DATABASE_FILE: &str = "tahfidz.sqlite";

#[cfg(any(not(target_os = "android"), test))]
fn import_resources(state: &AppState, dir: &std::path::Path) -> error::AppResult<()> {
    use tahfidz_core::error::CoreError;
    let read = |name: &str| std::fs::read_to_string(dir.join(name)).map_err(CoreError::from);
    let text = read("quran-uthmani.txt")?;
    let xml = read("quran-data.xml")?;
    install_quran(state, &text, &xml)
}

// Aset APK tidak memiliki path berkas biasa untuk std::fs.
#[cfg(any(target_os = "android", test))]
fn import_android_resources(state: &AppState) -> error::AppResult<()> {
    install_quran(
        state,
        include_str!("../resources/quran/quran-uthmani.txt"),
        include_str!("../resources/quran/quran-data.xml"),
    )
}

fn install_quran(state: &AppState, text: &str, xml: &str) -> error::AppResult<()> {
    // Koneksi sementara agar pembaca WAL tetap bisa memeriksa setup_status.
    let mut writer = tahfidz_core::db::open(&state.data_path)?;
    Ok(tahfidz_core::quran::install(&mut writer, text, xml)?)
}

fn import_message(error: error::AppError) -> &'static str {
    use tahfidz_core::error::CoreError;
    match error {
        error::AppError::Core(CoreError::InvalidState(_)) => {
            "Berkas teks Al-Qur’an tidak sesuai. Pasang ulang aplikasi."
        }
        error::AppError::Core(CoreError::Io(_)) => "Berkas teks Al-Qur’an tidak dapat dibaca.",
        _ => "Teks Al-Qur’an gagal disimpan.",
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(documents::android::init());
    builder
        .setup(|app| {
            let data_path = app.path().app_data_dir()?.join(DATABASE_FILE);
            let mut conn = tahfidz_core::db::open(&data_path)?;
            let ready = tahfidz_core::settings::quran_ready(&conn)?;
            if ready {
                tahfidz_core::seed::ensure(&mut conn)?;
            }
            app.manage(AppState::new(conn, data_path));
            if !ready {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let state = handle.state::<AppState>();
                    #[cfg(target_os = "android")]
                    let result = import_android_resources(&state).map_err(import_message);
                    #[cfg(not(target_os = "android"))]
                    let result = handle
                        .path()
                        .resource_dir()
                        .map_err(|_| "Folder teks Al-Qur’an tidak ditemukan. Pasang ulang aplikasi.")
                        .and_then(|dir| {
                            import_resources(&state, &dir.join("resources/quran"))
                                .map_err(import_message)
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
            commands::programs::programs_list,
            commands::programs::program_get,
            commands::programs::program_create,
            commands::programs::program_version_update,
            commands::programs::program_version_publish,
            commands::programs::program_version_clone,
            commands::programs::program_archive,
            commands::programs::program_enroll,
            commands::programs::enrollment_transfer,
            commands::programs::enrollment_end,
            commands::assessments::assessments_list,
            commands::assessments::assessment_create_draft,
            commands::assessments::assessment_work,
            commands::assessments::assessment_save_draft,
            commands::assessments::assessment_finalize,
            commands::assessments::assessment_cancel,
            commands::assessments::assessment_get,
            commands::assessments::record_revise,
            commands::assessments::record_void,
            commands::mutabaah::today_board,
            commands::mutabaah::recitation_next_start,
            commands::mutabaah::recitation_log_create,
            commands::mutabaah::recitation_log_update,
            commands::mutabaah::recitation_log_void,
            commands::mutabaah::recitation_logs_list,
            commands::mutabaah::recitation_target_set,
            commands::mutabaah::recitation_target_end,
            commands::mutabaah::student_progress,
            commands::mutabaah::guardian_report,
            commands::mutabaah::halaqah_recap,
            commands::mutabaah::guardian_report_text,
            commands::reports::reports_overview,
            commands::reports::reports_student,
            commands::reports::reports_export_csv,
            commands::reports::halaqah_recap_export,
            commands::backup::backups_list,
            commands::backup::backup_create,
            commands::backup::restore_preview,
            commands::backup::restore_confirm,
            commands::rubrics::rubrics_list,
            commands::rubrics::rubric_get,
            commands::rubrics::rubric_create,
            commands::rubrics::rubric_version_update,
            commands::rubrics::rubric_version_publish,
            commands::rubrics::rubric_version_clone,
            commands::rubrics::rubric_archive,
            commands::rubrics::rubric_preview,
            commands::students::students_list,
            commands::students::student_get,
            commands::students::student_create,
            commands::students::student_update,
            commands::students::student_archive,
            commands::students::student_restore,
            commands::students::groups_list,
            commands::students::group_create,
            commands::students::group_update,
            commands::students::group_archive,
            commands::students::group_restore,
            commands::students::activity_types_list,
            commands::students::activity_type_create,
            commands::students::activity_type_update,
            commands::students::activity_type_archive,
            commands::students::fluency_levels_list,
            commands::students::fluency_level_create,
            commands::students::fluency_level_update,
            commands::students::fluency_level_archive,
            commands::students::fluency_levels_reorder,
        ])
        .run(tauri::generate_context!())
        .expect("aplikasi Mutaba'ah Tahfidz gagal dijalankan");
}
