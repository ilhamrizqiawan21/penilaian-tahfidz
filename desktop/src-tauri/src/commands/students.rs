use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tahfidz_core::{
    audit::Page,
    mutabaah::{JuzStatus, juz_maps},
    students::*,
};
use tauri::State;

#[derive(Deserialize)]
struct Id {
    id: String,
}
#[derive(Deserialize)]
struct Ids {
    ids: Vec<String>,
}
#[derive(Deserialize)]
struct Edit {
    id: String,
    #[serde(flatten)]
    data: StudentInput,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Options {
    include_archived: Option<bool>,
}
#[derive(Deserialize)]
struct Named {
    name: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ActivityInput {
    name: String,
    counts_toward_progress: bool,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LevelInput {
    name: String,
    needs_repeat: bool,
    sort_order: Option<i64>,
}

/// Baris daftar santri beserta peta 30 juz ringkas (kosong bila Al-Qur'an belum siap).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudentListItem {
    #[serde(flatten)]
    student: Student,
    juz_map: Vec<JuzStatus>,
}

pub(crate) fn list_with_juz(conn: &tahfidz_core::rusqlite::Connection, filter: Filter) -> AppResult<Page<StudentListItem>> {
    let page = list(conn, filter)?;
    let ids: Vec<String> = page.items.iter().map(|s| s.id.clone()).collect();
    let mut maps = juz_maps(conn, &ids)?;
    let items = page
        .items
        .into_iter()
        .map(|student| StudentListItem {
            juz_map: maps.remove(&student.id).unwrap_or_default(),
            student,
        })
        .collect();
    Ok(Page {
        items,
        next_cursor: page.next_cursor,
    })
}

#[tauri::command]
pub fn students_list(state: State<'_, AppState>, input: Value) -> AppResult<Page<StudentListItem>> {
    let v: Filter = decode(input, "input")?;
    list_with_juz(&*state.conn()?, v)
}

#[tauri::command]
pub fn student_get(state: State<'_, AppState>, input: Value) -> AppResult<Detail> {
    let v: Id = decode(input, "id")?;
    Ok(get(&*state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn student_create(state: State<'_, AppState>, input: Value) -> AppResult<Student> {
    let v: StudentInput = decode(input, "input")?;
    Ok(save_student(&mut *state.conn()?, None, v)?)
}

#[tauri::command]
pub fn student_update(state: State<'_, AppState>, input: Value) -> AppResult<Student> {
    let v: Edit = decode(input, "input")?;
    Ok(save_student(&mut *state.conn()?, Some(&v.id), v.data)?)
}

#[tauri::command]
pub fn student_archive(state: State<'_, AppState>, input: Value) -> AppResult<Student> {
    let v: Id = decode(input, "id")?;
    Ok(archive_student(&mut *state.conn()?, &v.id, true)?)
}

#[tauri::command]
pub fn student_restore(state: State<'_, AppState>, input: Value) -> AppResult<Student> {
    let v: Id = decode(input, "id")?;
    Ok(archive_student(&mut *state.conn()?, &v.id, false)?)
}

#[tauri::command]
pub fn groups_list(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Group>> {
    let v: Options = decode(input, "input")?;
    Ok(groups(
        &*state.conn()?,
        v.include_archived.unwrap_or(false),
    )?)
}

#[tauri::command]
pub fn group_create(state: State<'_, AppState>, input: Value) -> AppResult<Group> {
    let v: Named = decode(input, "input")?;
    Ok(save_group(&mut *state.conn()?, None, &v.name)?)
}

#[tauri::command]
pub fn group_update(state: State<'_, AppState>, input: Value) -> AppResult<Group> {
    let id: Id = decode(input.clone(), "id")?;
    let v: Named = decode(input, "input")?;
    Ok(save_group(&mut *state.conn()?, Some(&id.id), &v.name)?)
}

#[tauri::command]
pub fn group_archive(state: State<'_, AppState>, input: Value) -> AppResult<Group> {
    let v: Id = decode(input, "id")?;
    Ok(archive_group(&mut *state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn group_restore(state: State<'_, AppState>, input: Value) -> AppResult<Group> {
    let v: Id = decode(input, "id")?;
    Ok(restore_group(&mut *state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn activity_types_list(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Activity>> {
    let v: Options = decode(input, "input")?;
    Ok(activities(
        &*state.conn()?,
        v.include_archived.unwrap_or(false),
    )?)
}

#[tauri::command]
pub fn activity_type_create(state: State<'_, AppState>, input: Value) -> AppResult<Activity> {
    let v: ActivityInput = decode(input, "input")?;
    Ok(save_activity(
        &mut *state.conn()?,
        None,
        &v.name,
        v.counts_toward_progress,
    )?)
}

#[tauri::command]
pub fn activity_type_update(state: State<'_, AppState>, input: Value) -> AppResult<Activity> {
    let id: Id = decode(input.clone(), "id")?;
    let v: ActivityInput = decode(input, "input")?;
    Ok(save_activity(
        &mut *state.conn()?,
        Some(&id.id),
        &v.name,
        v.counts_toward_progress,
    )?)
}

#[tauri::command]
pub fn activity_type_archive(state: State<'_, AppState>, input: Value) -> AppResult<Activity> {
    let v: Id = decode(input, "id")?;
    Ok(archive_activity(&mut *state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn fluency_levels_list(state: State<'_, AppState>) -> AppResult<Vec<Fluency>> {
    Ok(fluencies(&*state.conn()?)?)
}

#[tauri::command]
pub fn fluency_level_create(state: State<'_, AppState>, input: Value) -> AppResult<Fluency> {
    let v: LevelInput = decode(input, "input")?;
    Ok(save_fluency(
        &mut *state.conn()?,
        None,
        &v.name,
        v.needs_repeat,
        v.sort_order,
    )?)
}

#[tauri::command]
pub fn fluency_level_update(state: State<'_, AppState>, input: Value) -> AppResult<Fluency> {
    let id: Id = decode(input.clone(), "id")?;
    let v: LevelInput = decode(input, "input")?;
    Ok(save_fluency(
        &mut *state.conn()?,
        Some(&id.id),
        &v.name,
        v.needs_repeat,
        v.sort_order,
    )?)
}

#[tauri::command]
pub fn fluency_level_archive(state: State<'_, AppState>, input: Value) -> AppResult<Fluency> {
    let v: Id = decode(input, "id")?;
    Ok(archive_fluency(&mut *state.conn()?, &v.id)?)
}

#[tauri::command]
pub fn fluency_levels_reorder(state: State<'_, AppState>, input: Value) -> AppResult<Vec<Fluency>> {
    let v: Ids = decode(input, "ids")?;
    Ok(reorder(&mut *state.conn()?, &v.ids)?)
}
