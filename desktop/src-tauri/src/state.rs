//! Status aplikasi bersama: satu koneksi SQLite untuk satu proses penulis.

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use tahfidz_core::rusqlite::Connection;

use crate::error::{AppError, AppResult};

pub struct AppState {
    conn: Mutex<Connection>,
    pub data_path: PathBuf,
}

impl AppState {
    pub fn new(conn: Connection, data_path: PathBuf) -> Self {
        Self { conn: Mutex::new(conn), data_path }
    }

    pub fn conn(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.conn.lock().map_err(|_| AppError::Locked)
    }
}
