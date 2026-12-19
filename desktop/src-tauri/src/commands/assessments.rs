use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::{assessments::*, audit::Page};
use tauri::State;
#[derive(Deserialize)]
struct Key {
    id: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Finalize {
    id: String,
    expected_revision: i64,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Change {
    record_id: String,
    reason: String,
}
#[tauri::command]
pub fn assessments_list(state: State<'_, AppState>, input: Value) -> AppResult<Page<Item>> {
    let v: Filter = decode(input, "input")?;
    Ok(list(&*state.conn()?, v)?)
}
#[tauri::command]
pub fn assessment_create_draft(state: State<'_, AppState>, input: Value) -> AppResult<Created> {
    let v: Create = decode(input, "input")?;
    Ok(create(&mut *state.conn()?, v)?)
}
#[tauri::command]
pub fn assessment_work(state: State<'_, AppState>, input: Value) -> AppResult<Work> {
    let v: Key = decode(input, "input")?;
    Ok(work(&*state.conn()?, &v.id)?)
}
#[tauri::command]
pub fn assessment_save_draft(state: State<'_, AppState>, input: Value) -> AppResult<Saved> {
    let v: Save = decode(input, "input")?;
    Ok(save(&mut *state.conn()?, v)?)
}
#[tauri::command]
pub fn assessment_finalize(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<AssessmentResult> {
    let v: Finalize = decode(input, "input")?;
    Ok(finalize(&mut *state.conn()?, &v.id, v.expected_revision)?)
}
#[tauri::command]
pub fn assessment_cancel(state: State<'_, AppState>, input: Value) -> AppResult<()> {
    let v: Key = decode(input, "input")?;
    Ok(cancel(&mut *state.conn()?, &v.id)?)
}
#[tauri::command]
pub fn assessment_get(state: State<'_, AppState>, input: Value) -> AppResult<AssessmentResult> {
    let v: Key = decode(input, "input")?;
    Ok(get(&*state.conn()?, &v.id)?)
}
#[tauri::command]
pub fn record_revise(state: State<'_, AppState>, input: Value) -> AppResult<Id> {
    let v: Change = decode(input, "input")?;
    Ok(revise(&mut *state.conn()?, &v.record_id, &v.reason)?)
}
#[tauri::command]
pub fn record_void(state: State<'_, AppState>, input: Value) -> AppResult<Item> {
    let v: Change = decode(input, "input")?;
    Ok(void(&mut *state.conn()?, &v.record_id, &v.reason)?)
}
