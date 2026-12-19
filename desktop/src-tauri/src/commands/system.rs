use serde::Serialize;
use tauri::State;

use crate::dto::*;
use crate::error::AppResult;
use crate::state::AppState;
use serde_json::Value;
use tahfidz_core::{audit, settings};

pub(super) fn decode<T: serde::de::DeserializeOwned>(v: Value, field: &str) -> AppResult<T> {
    serde_json::from_value(v).map_err(|_| tahfidz_core::error::invalid(field).into())
}

#[tauri::command]
pub fn setup_status(state: State<'_, AppState>) -> AppResult<SetupStatus> {
    status(&state)
}
pub(crate) fn status(state: &AppState) -> AppResult<SetupStatus> {
    let c = state.conn()?;
    let ready = settings::quran_ready(&c)?;
    let error = state.import_error.get().copied();
    Ok(SetupStatus {
        quran: if ready {
            "ready"
        } else if error.is_some() {
            "failed"
        } else {
            "importing"
        },
        quran_error: if ready { None } else { error },
        onboarding_completed: settings::get(&c)?.onboarding_completed,
    })
}
#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> AppResult<Settings> {
    Ok(settings::get(&*state.conn()?)?.into())
}
#[tauri::command]
pub fn settings_update(state: State<'_, AppState>, input: Value) -> AppResult<Settings> {
    Ok(settings::update(&mut *state.conn()?, input)?.into())
}
#[tauri::command]
pub fn calendar_get(state: State<'_, AppState>, input: Value) -> AppResult<Calendar> {
    let m: Month = decode(input, "month")?;
    Ok(settings::calendar(&*state.conn()?, &m.month)?.into())
}
#[tauri::command]
pub fn off_day_set(state: State<'_, AppState>, input: Value) -> AppResult<()> {
    let d: Day = decode(input, "day")?;
    Ok(settings::set_day(
        &mut *state.conn()?,
        &d.day,
        d.label.as_deref(),
    )?)
}
#[tauri::command]
pub fn off_day_remove(state: State<'_, AppState>, input: Value) -> AppResult<()> {
    let d: Day = decode(input, "day")?;
    Ok(settings::remove_day(&mut *state.conn()?, &d.day)?)
}
#[tauri::command]
pub fn weekly_off_days_set(state: State<'_, AppState>, input: Value) -> AppResult<()> {
    let days: Weekdays = decode(input, "weekdays")?;
    Ok(settings::set_weekly(&mut *state.conn()?, days.weekdays)?)
}
#[tauri::command]
pub fn audit_events_list(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<audit::Page<audit::Event>> {
    let filter = decode(input, "input")?;
    Ok(audit::list(&*state.conn()?, filter)?)
}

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
