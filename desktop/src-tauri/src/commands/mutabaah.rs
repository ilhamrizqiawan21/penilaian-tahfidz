use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::{audit::Page, mutabaah::*, students::RecitationTarget};
use tauri::State;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Day {
    date: Option<String>,
    group_id: Option<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Start {
    student_id: String,
    kind: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Update {
    id: String,
    #[serde(flatten)]
    data: LogData,
}
#[cfg(test)]
#[test]
fn flat_log_update_matches_api() {
    let v: Update = decode(
        serde_json::json!({
            "id":"log","kind":"ziyadah","loggedOn":"2026-01-12",
            "range":{"start":"1:1","end":"1:7"},"fluencyLevelId":null,
            "mistakeCount":0,"notes":null
        }),
        "input",
    )
    .unwrap();
    assert_eq!(v.data.mistake_count, Some(0));
    assert_eq!(v.data.logged_on, "2026-01-12");
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Void {
    id: String,
    reason: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct End {
    id: String,
    effective_to: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Profile {
    student_id: String,
    weeks: Option<u16>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    student_id: String,
    from: String,
    to: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Group {
    group_id: String,
    from: String,
    to: String,
}
#[tauri::command]
pub fn today_board(state: State<'_, AppState>, input: Value) -> AppResult<Board> {
    let v: Day = decode(input, "input")?;
    Ok(board(
        &*state.conn()?,
        v.date.as_deref(),
        v.group_id.as_deref(),
    )?)
}
#[tauri::command]
pub fn recitation_next_start(state: State<'_, AppState>, input: Value) -> AppResult<Next> {
    let v: Start = decode(input, "input")?;
    Ok(next(&*state.conn()?, &v.student_id, &v.kind)?)
}
#[tauri::command]
pub fn recitation_log_create(state: State<'_, AppState>, input: Value) -> AppResult<Log> {
    let v: Create = decode(input, "input")?;
    Ok(create(&mut *state.conn()?, v)?)
}
#[tauri::command]
pub fn recitation_log_update(state: State<'_, AppState>, input: Value) -> AppResult<Log> {
    let v: Update = decode(input, "input")?;
    Ok(update(&mut *state.conn()?, &v.id, v.data)?)
}
#[tauri::command]
pub fn recitation_log_void(state: State<'_, AppState>, input: Value) -> AppResult<Log> {
    let v: Void = decode(input, "input")?;
    Ok(void(&mut *state.conn()?, &v.id, &v.reason)?)
}
#[tauri::command]
pub fn recitation_logs_list(state: State<'_, AppState>, input: Value) -> AppResult<Page<Log>> {
    let v: Filter = decode(input, "input")?;
    Ok(list(&*state.conn()?, v)?)
}
#[tauri::command]
pub fn recitation_target_set(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<RecitationTarget> {
    let v: SetTarget = decode(input, "input")?;
    Ok(set_target(&mut *state.conn()?, v)?)
}
#[tauri::command]
pub fn recitation_target_end(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<RecitationTarget> {
    let v: End = decode(input, "input")?;
    Ok(end_target(&mut *state.conn()?, &v.id, &v.effective_to)?)
}
#[tauri::command]
pub fn student_progress(state: State<'_, AppState>, input: Value) -> AppResult<Progress> {
    let v: Profile = decode(input, "input")?;
    Ok(progress(&*state.conn()?, &v.student_id, v.weeks)?)
}
#[tauri::command]
pub fn guardian_report(state: State<'_, AppState>, input: Value) -> AppResult<Guardian> {
    let v: Report = decode(input, "input")?;
    Ok(guardian(&*state.conn()?, &v.student_id, &v.from, &v.to)?)
}
#[tauri::command]
pub fn halaqah_recap(state: State<'_, AppState>, input: Value) -> AppResult<Recap> {
    let v: Group = decode(input, "input")?;
    Ok(recap(&*state.conn()?, &v.group_id, &v.from, &v.to)?)
}
#[tauri::command]
pub fn guardian_report_text(state: State<'_, AppState>, input: Value) -> AppResult<Text> {
    let v: Report = decode(input, "input")?;
    Ok(guardian_text(
        &*state.conn()?,
        &v.student_id,
        &v.from,
        &v.to,
    )?)
}
