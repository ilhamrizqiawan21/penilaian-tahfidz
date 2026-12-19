use serde::Serialize;
use tauri::State;

use crate::error::AppResult;
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    app_name: &'static str,
    version: &'static str,
    schema_version: u32,
    data_path: String,
}

#[tauri::command]
pub fn app_info(state: State<'_, AppState>) -> AppResult<AppInfo> {
    let conn = state.conn()?;
    Ok(AppInfo {
        app_name: "Mutaba’ah Tahfidz",
        version: env!("CARGO_PKG_VERSION"),
        schema_version: tahfidz_core::db::schema_version(&conn)?,
        data_path: state.data_path.display().to_string(),
    })
}
