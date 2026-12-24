use super::system::decode;
use crate::{
    documents,
    error::{AppError, AppResult},
    state::AppState,
};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::{
    error::CoreError,
    reports::{self, ReportFilter},
};
use tauri::{AppHandle, Manager, Runtime, State};
#[tauri::command]
pub fn reports_overview(state: State<'_, AppState>, input: Value) -> AppResult<reports::Overview> {
    let f = decode(input, "input")?;
    Ok(reports::overview(&*state.conn()?, &f)?)
}
#[tauri::command]
pub fn reports_student(state: State<'_, AppState>, input: Value) -> AppResult<reports::Profile> {
    let f = decode(input, "input")?;
    Ok(reports::student(&*state.conn()?, &f)?)
}
/// Dokumen Android ditulis lewat berkas sementara; jalur biasa langsung ditulis core.
fn export_to<R: Runtime>(
    app: &AppHandle<R>,
    path: &str,
    extension: &str,
    write: impl FnOnce(&str) -> AppResult<reports::Export>,
) -> AppResult<reports::Export> {
    if !documents::is_document(path) {
        return write(path);
    }
    documents::save(app, path, extension, |out| {
        let exported = write(&out.file.to_string_lossy())?;
        out.deliver().map_err(CoreError::from)?;
        Ok(reports::Export { path: out.name.clone(), ..exported })
    })
}
#[derive(Deserialize)]
struct ExportInput {
    path: String,
    #[serde(flatten)]
    filter: ReportFilter,
}
#[tauri::command]
pub async fn reports_export_csv<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<reports::Export> {
    let v: ExportInput = decode(input, "input")?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let (rows, language) = {
            let conn = state.conn()?;
            (reports::csv_rows(&conn, &v.filter)?, tahfidz_core::settings::get(&conn)?.language)
        };
        export_to(&app, &v.path, "csv", |path| Ok(reports::export(path, rows, language)?))
    })
    .await
    .map_err(|_| AppError::Locked)?
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecapExportInput {
    path: String,
    group_id: String,
    from: String,
    to: String,
    /// Hanya dipakai untuk dokumen Android; jalur biasa memakai ekstensinya.
    format: Option<RecapFormat>,
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum RecapFormat {
    Xlsx,
    Pdf,
}
#[tauri::command]
pub async fn halaqah_recap_export<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<reports::Export> {
    let v: RecapExportInput = decode(input, "input")?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let report = reports::recap_report(&*state.conn()?, &v.group_id, &v.from, &v.to)?;
        let format = match v.format {
            Some(RecapFormat::Xlsx) => "xlsx",
            Some(RecapFormat::Pdf) => "pdf",
            // Core menolak jalur tanpa ekstensi.
            None => "",
        };
        export_to(&app, &v.path, format, |path| Ok(reports::export_recap(path, &report)?))
    })
    .await
    .map_err(|_| AppError::Locked)?
}
