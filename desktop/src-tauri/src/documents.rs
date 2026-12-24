//! Berkas pilihan guru di Android berupa alamat `content://`, bukan jalur yang bisa dibuka core.
//! Core tetap bekerja dengan berkas biasa di folder sementara; modul ini menyalin isinya.
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use std::{
    io,
    path::{Path, PathBuf},
};
use tahfidz_core::{error::CoreError, validation::ValidationError};
use tauri::{AppHandle, Manager, Runtime};

const SCHEME: &str = "content://";
/// Folder di dalam folder data untuk salinan cadangan yang sedang dipulihkan.
const RESTORE_DIR: &str = "berkas-pulih";
const DEFAULT_NAME: &str = "cadangan.mtbackup";

#[derive(Debug, Clone, Deserialize)]
pub struct DocumentInfo {
    pub name: String,
    /// Kosong bila penyedia berkas tidak menyebutkan ukurannya.
    pub size: Option<u64>,
}

/// Akses ke dokumen milik aplikasi lain. Hanya dipasang di Android.
pub trait DocumentStore: Send + Sync {
    fn info(&self, uri: &str) -> io::Result<DocumentInfo>;
    /// Menyalin dokumen ke `to`, berhenti setelah `limit` byte.
    fn read(&self, uri: &str, to: &Path, limit: u64) -> io::Result<()>;
    fn write(&self, uri: &str, from: &Path) -> io::Result<()>;
    fn delete(&self, uri: &str) -> io::Result<()>;
}

pub struct Documents(pub Box<dyn DocumentStore>);

pub fn is_document(path: &str) -> bool {
    path.starts_with(SCHEME)
}

fn data_dir<R: Runtime>(app: &AppHandle<R>) -> io::Result<PathBuf> {
    let state = app.state::<AppState>();
    state
        .data_path
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| io::ErrorKind::NotFound.into())
}

fn unsupported() -> CoreError {
    ValidationError::new("path", "Berkas ini tidak dapat dibuka. Pilih berkas lain.").into()
}

/// Berkas sementara yang ditulis core sebelum isinya dikirim ke dokumen tujuan.
pub struct Outgoing<'a> {
    pub file: PathBuf,
    /// Nama dokumen untuk ditampilkan kepada guru.
    pub name: String,
    store: &'a dyn DocumentStore,
    uri: &'a str,
}

impl Outgoing<'_> {
    pub fn deliver(&self) -> io::Result<()> {
        self.store.write(self.uri, &self.file)
    }
}

/// Android sudah membuat dokumen kosong saat guru memilih nama, jadi dokumen baru dihapus bila `work` gagal.
/// Dokumen yang sebelumnya berisi tidak pernah dihapus.
pub fn save<R: Runtime, T>(
    app: &AppHandle<R>,
    uri: &str,
    extension: &str,
    work: impl FnOnce(&Outgoing<'_>) -> AppResult<T>,
) -> AppResult<T> {
    let documents = app.try_state::<Documents>().ok_or_else(unsupported)?;
    let store = documents.0.as_ref();
    let info = store.info(uri).map_err(CoreError::from)?;
    let result = tempfile::tempdir_in(data_dir(app).map_err(CoreError::from)?)
        .map_err(|e| CoreError::from(e).into())
        .and_then(|dir| {
            work(&Outgoing {
                file: dir.path().join(format!("berkas.{extension}")),
                name: info.name,
                store,
                uri,
            })
        });
    if result.is_err()
        && info.size == Some(0)
        && let Err(error) = store.delete(uri)
    {
        log::warn!("Dokumen kosong tidak dapat dihapus: {error}");
    }
    result
}

/// Menyalin cadangan ke folder data agar konfirmasi pemulihan membaca berkas yang sama.
pub fn stage_restore<R: Runtime>(app: &AppHandle<R>, uri: &str) -> AppResult<PathBuf> {
    let documents = app.try_state::<Documents>().ok_or_else(unsupported)?;
    let copy = || -> io::Result<PathBuf> {
        let name = documents.0.info(uri)?.name;
        clear_restore(app)?;
        let dir = data_dir(app)?.join(RESTORE_DIR);
        std::fs::create_dir_all(&dir)?;
        // Nama berasal dari aplikasi lain: ambil bagian akhirnya saja.
        let file = dir.join(Path::new(&name).file_name().unwrap_or(DEFAULT_NAME.as_ref()));
        documents.0.read(uri, &file, tahfidz_core::backup::MAX_FILE_BYTES + 1)?;
        Ok(file)
    };
    let staged = copy();
    if staged.is_err() {
        discard_restore(app);
    }
    Ok(staged.map_err(CoreError::from)?)
}

fn clear_restore<R: Runtime>(app: &AppHandle<R>) -> io::Result<()> {
    match std::fs::remove_dir_all(data_dir(app)?.join(RESTORE_DIR)) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

/// Membuang salinan pemulihan; kegagalan hanya dicatat karena pekerjaan utamanya sudah selesai.
pub fn discard_restore<R: Runtime>(app: &AppHandle<R>) {
    if let Err(error) = clear_restore(app) {
        log::warn!("Salinan cadangan tidak dapat dihapus: {error}");
    }
}

#[cfg(target_os = "android")]
pub mod android {
    use super::*;
    use serde::{Serialize, de::DeserializeOwned};
    use tauri::plugin::{Builder, PluginHandle, TauriPlugin};

    #[derive(Serialize)]
    struct Args<'a> {
        uri: &'a str,
        #[serde(skip_serializing_if = "Option::is_none")]
        path: Option<&'a Path>,
        #[serde(skip_serializing_if = "Option::is_none")]
        limit: Option<u64>,
    }

    struct Bridge<R: Runtime>(PluginHandle<R>);

    impl<R: Runtime> Bridge<R> {
        fn run<T: DeserializeOwned>(&self, command: &str, args: Args<'_>) -> io::Result<T> {
            self.0.run_mobile_plugin(command, args).map_err(|error| {
                log::error!("Dokumen gagal diproses ({command}): {error}");
                io::Error::other(error)
            })
        }
    }

    impl<R: Runtime> DocumentStore for Bridge<R> {
        fn info(&self, uri: &str) -> io::Result<DocumentInfo> {
            self.run("info", Args { uri, path: None, limit: None })
        }
        fn read(&self, uri: &str, to: &Path, limit: u64) -> io::Result<()> {
            self.run::<serde_json::Value>("read", Args { uri, path: Some(to), limit: Some(limit) })
                .map(drop)
        }
        fn write(&self, uri: &str, from: &Path) -> io::Result<()> {
            self.run::<serde_json::Value>("write", Args { uri, path: Some(from), limit: None })
                .map(drop)
        }
        fn delete(&self, uri: &str) -> io::Result<()> {
            self.run::<serde_json::Value>("delete", Args { uri, path: None, limit: None })
                .map(drop)
        }
    }

    pub fn init<R: Runtime>() -> TauriPlugin<R> {
        Builder::new("documents")
            .setup(|app, api| {
                let handle = api.register_android_plugin("id.tahfidz.mutabaah", "DocumentsPlugin")?;
                app.manage(Documents(Box::new(Bridge(handle))));
                Ok(())
            })
            .build()
    }
}
