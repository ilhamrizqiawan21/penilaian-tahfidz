//! Error yang dikirim ke frontend sebagai pesan string berbahasa Indonesia.

use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error(transparent)]
    Db(#[from] tahfidz_core::db::DbError),
    #[error("Database sedang dipakai proses lain. Coba lagi.")]
    Locked,
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
