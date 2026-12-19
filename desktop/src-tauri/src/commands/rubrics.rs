use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use serde_json::Value;
use tahfidz_core::rubrics::*;
use tauri::State;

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
struct Create {
    name: String,
    preset: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Edit {
    rubric_id: String,
    version_id: String,
    draft: Draft,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Key {
    rubric_id: String,
    version_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Source {
    rubric_id: String,
    from_version_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Preview {
    draft: Draft,
    input: ScoreInputDto,
}

#[tauri::command]
pub fn rubrics_list(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Summary>> {
    let v: Options = decode(input, "input")?;
    Ok(list(&*state.conn()?, v.include_archived.unwrap_or(false))?)
}
#[tauri::command]
pub fn rubric_get(state: State<'_, AppState>, input: Value) -> AppResult<Rubric> {
    let v: Id = decode(input, "input")?;
    Ok(get(&*state.conn()?, &v.id)?)
}
#[tauri::command]
pub fn rubric_create(state: State<'_, AppState>, input: Value) -> AppResult<Rubric> {
    let v: Create = decode(input, "input")?;
    Ok(create(
        &mut *state.conn()?,
        &v.name,
        v.preset.as_deref().unwrap_or("blank"),
    )?)
}
#[tauri::command]
pub fn rubric_version_update(state: State<'_, AppState>, input: Value) -> AppResult<Version> {
    let v: Edit = decode(input, "input")?;
    Ok(update(
        &mut *state.conn()?,
        &v.rubric_id,
        &v.version_id,
        v.draft,
    )?)
}
#[tauri::command]
pub fn rubric_version_publish(state: State<'_, AppState>, input: Value) -> AppResult<Version> {
    let v: Key = decode(input, "input")?;
    Ok(publish(&mut *state.conn()?, &v.rubric_id, &v.version_id)?)
}
#[tauri::command]
pub fn rubric_version_clone(state: State<'_, AppState>, input: Value) -> AppResult<Version> {
    let v: Source = decode(input, "input")?;
    Ok(clone_version(
        &mut *state.conn()?,
        &v.rubric_id,
        &v.from_version_id,
    )?)
}
#[tauri::command]
pub fn rubric_archive(state: State<'_, AppState>, input: Value) -> AppResult<Rubric> {
    let v: Id = decode(input, "input")?;
    Ok(archive(&mut *state.conn()?, &v.id)?)
}
#[tauri::command]
pub fn rubric_preview(input: Value) -> AppResult<ScoreResultDto> {
    let v: Preview = decode(input, "input")?;
    Ok(preview(&v.draft, v.input)?)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_preview_matches_api() {
        let data:Preview=serde_json::from_value(serde_json::json!({"draft":{"name":"A","criteria":[],"bands":[],"passThreshold":"75"},"input":{"direct":{},"overrides":{},"events":[]}})).unwrap();
        assert_eq!(data.draft.pass_threshold, "75");
    }
}
