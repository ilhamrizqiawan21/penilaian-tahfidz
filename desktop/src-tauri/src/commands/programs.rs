use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::{programs::*, students::Enrollment};
use tauri::State;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn flat_program_inputs_match_api() {
        let edit: Edit = serde_json::from_value(json!({
            "programId":"p","versionId":"v","name":"Hafalan","startDate":"2026-01-01",
            "ranges":[{"start":"1:1","end":"1:7"}]
        }))
        .unwrap();
        assert_eq!(edit.key.version_id, "v");
        assert_eq!(edit.data.start_date.as_deref(), Some("2026-01-01"));
        let batch: Batch = serde_json::from_value(json!({
            "programId":"p","versionId":"v","studentIds":["a","b"]
        }))
        .unwrap();
        assert_eq!(batch.key.program_id, "p");
        assert_eq!(batch.student_ids, ["a", "b"]);
    }
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Options {
    include_archived: Option<bool>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Id {
    id: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Version {
    program_id: String,
    version_id: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Edit {
    #[serde(flatten)]
    key: Version,
    #[serde(flatten)]
    data: ProgramInput,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Source {
    program_id: String,
    from_version_id: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Batch {
    #[serde(flatten)]
    key: Version,
    student_ids: Vec<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Transfer {
    enrollment_id: String,
    to_version_id: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct End {
    enrollment_id: String,
}

#[tauri::command]
pub fn programs_list(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Program>> {
    let v: Options = decode(input, "input")?;
    Ok(list(&*state.conn()?, v.include_archived.unwrap_or(false))?)
}

#[tauri::command]
pub fn program_get(state: State<'_, AppState>, input: Value) -> AppResult<Detail> {
    let v: Id = decode(input, "input")?;
    Ok(get(&*state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn program_create(state: State<'_, AppState>, input: Value) -> AppResult<Program> {
    let v: ProgramInput = decode(input, "input")?;
    Ok(create(&mut *state.conn()?, v)?)
}

#[tauri::command]
pub fn program_version_update(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<ProgramVersion> {
    let v: Edit = decode(input, "input")?;
    Ok(update(
        &mut *state.conn()?,
        &v.key.program_id,
        &v.key.version_id,
        v.data,
    )?)
}

#[tauri::command]
pub fn program_version_publish(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<ProgramVersion> {
    let v: Version = decode(input, "input")?;
    Ok(publish(&mut *state.conn()?, &v.program_id, &v.version_id)?)
}

#[tauri::command]
pub fn program_version_clone(
    state: State<'_, AppState>,
    input: Value,
) -> AppResult<ProgramVersion> {
    let v: Source = decode(input, "input")?;
    Ok(clone_version(
        &mut *state.conn()?,
        &v.program_id,
        &v.from_version_id,
    )?)
}

#[tauri::command]
pub fn program_archive(state: State<'_, AppState>, input: Value) -> AppResult<Program> {
    let v: Id = decode(input, "input")?;
    Ok(archive(&mut *state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn program_enroll(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Enrollment>> {
    let v: Batch = decode(input, "input")?;
    Ok(enroll(
        &mut *state.conn()?,
        &v.key.program_id,
        &v.key.version_id,
        &v.student_ids,
    )?)
}

#[tauri::command]
pub fn enrollment_transfer(state: State<'_, AppState>, input: Value) -> AppResult<Enrollment> {
    let v: Transfer = decode(input, "input")?;
    Ok(transfer(
        &mut *state.conn()?,
        &v.enrollment_id,
        &v.to_version_id,
    )?)
}

#[tauri::command]
pub fn enrollment_end(state: State<'_, AppState>, input: Value) -> AppResult<Enrollment> {
    let v: End = decode(input, "input")?;
    Ok(end(&mut *state.conn()?, &v.enrollment_id)?)
}
