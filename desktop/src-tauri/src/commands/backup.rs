use super::system::decode;
use crate::{
    documents,
    error::{AppError, AppResult},
    state::AppState,
};
use serde::Deserialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use tahfidz_core::{
    backup::{self, BackupRun, Preview},
    db,
    rusqlite::Connection,
};
use tauri::{AppHandle, Manager, Runtime, State};

#[derive(Deserialize)]
struct FileInput {
    path: PathBuf,
    password: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Confirm {
    staging_id: String,
    password: String,
    confirmation: String,
}

fn document(path: &Path) -> Option<&str> {
    path.to_str().filter(|p| documents::is_document(p))
}
// A dedicated WAL connection keeps file I/O and Argon2 outside the UI mutex.
async fn blocking<R: Runtime, T: Send + 'static>(
    app: AppHandle<R>,
    work: impl FnOnce(&mut Connection, &Path) -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let path = &state.data_path;
        let mut c = db::open(path)?;
        work(&mut c, path.parent().ok_or(AppError::Locked)?)
    })
    .await
    .map_err(|_| AppError::Locked)?
}
#[tauri::command]
pub fn backups_list(state: State<'_, AppState>) -> AppResult<Vec<BackupRun>> {
    Ok(backup::list(&*state.conn()?)?)
}
#[tauri::command]
pub async fn backup_create<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<BackupRun> {
    let v: FileInput = decode(input, "input")?;
    let handle = app.clone();
    blocking(app, move |c, _| match document(&v.path) {
        Some(uri) => documents::save(&handle, uri, "mtbackup", |out| {
            Ok(backup::create_delivered(c, &out.file, &out.name, &v.password, || out.deliver())?)
        }),
        None => Ok(backup::create(c, &v.path, &v.password)?),
    })
    .await
}
#[tauri::command]
pub async fn restore_preview<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<Preview> {
    let v: FileInput = decode(input, "input")?;
    let handle = app.clone();
    blocking(app, move |c, _| match document(&v.path) {
        Some(uri) => {
            let file = documents::stage_restore(&handle, uri)?;
            let preview = backup::preview(c, &file, &v.password);
            if preview.is_err() {
                documents::discard_restore(&handle);
            }
            Ok(preview?)
        }
        None => Ok(backup::preview(c, &v.path, &v.password)?),
    })
    .await
}
#[tauri::command]
pub async fn restore_confirm<R: Runtime>(app: AppHandle<R>, input: Value) -> AppResult<BackupRun> {
    let v: Confirm = decode(input, "input")?;
    let handle = app.clone();
    blocking(app, move |c, dir| {
        let run = backup::confirm(
            c,
            dir,
            &v.staging_id,
            &v.password,
            &v.confirmation,
        )?;
        documents::discard_restore(&handle);
        Ok(run)
    })
    .await
}
