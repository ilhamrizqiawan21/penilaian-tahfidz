use super::system::decode;
use crate::{
    error::{AppError, AppResult},
    state::AppState,
};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::reports::{self, ReportFilter};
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
        Ok(reports::export(&v.path, rows, language)?)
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
}
#[tauri::command]
pub async fn halaqah_recap_export<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<reports::Export> {
    let v: RecapExportInput = decode(input, "input")?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let report = reports::recap_report(&*state.conn()?, &v.group_id, &v.from, &v.to)?;
        Ok(reports::export_recap(&v.path, &report)?)
    })
    .await
    .map_err(|_| AppError::Locked)?
}
