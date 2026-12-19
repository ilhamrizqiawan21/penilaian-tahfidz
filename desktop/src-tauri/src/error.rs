//! Hanya informasi aman yang diteruskan ke layar.
use serde_json::json;
use tahfidz_core::error::CoreError;

use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error(transparent)]
    Core(#[from] CoreError),
    #[error(transparent)]
    Db(#[from] tahfidz_core::db::DbError),
    #[error("Database sedang dipakai proses lain. Coba lagi.")]
    Locked,
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let body = match self {
            Self::Core(CoreError::Validation(e)) => {
                json!({"code":"validation","message":"Periksa kembali isian Anda.","fields":{(e.field.clone()):e.message}})
            }
            Self::Core(CoreError::Conflict { current }) => {
                json!({"code":"conflict","message":self.to_string(),"current":current})
            }
            Self::Core(CoreError::NotFound) => {
                json!({"code":"not_found","message":self.to_string()})
            }
            Self::Core(CoreError::InvalidState(_)) => {
                json!({"code":"invalid_state","message":self.to_string()})
            }
            Self::Core(CoreError::QuranNotReady) => {
                json!({"code":"quran_not_ready","message":self.to_string()})
            }
            Self::Core(CoreError::Io(_)) => json!({"code":"io","message":self.to_string()}),
            _ => {
                log::error!(
                    "Kesalahan internal saat menjalankan perintah: {:?}",
                    std::mem::discriminant(self)
                );
                json!({"code":"internal","message":"Terjadi kesalahan. Buat cadangan data lalu coba lagi."})
            }
        };
        body.serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;
