use crate::validation::ValidationError;
pub type Result<T> = std::result::Result<T, CoreError>;
#[derive(Debug, thiserror::Error)]
pub enum CoreError {
    #[error(transparent)]
    Validation(#[from] ValidationError),
    #[error("Data tidak ditemukan.")]
    NotFound,
    #[error("Data telah berubah. Muat ulang untuk melanjutkan.")]
    Conflict { current: serde_json::Value },
    #[error("{0}")]
    InvalidState(String),
    #[error("Referensi Al-Qur’an belum siap.")]
    QuranNotReady,
    #[error("Berkas tidak dapat dibaca atau ditulis.")]
    Io(#[from] std::io::Error),
    #[error("Database tidak dapat diakses.")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Data tersimpan tidak dapat dibaca.")]
    Json(#[from] serde_json::Error),
}
pub fn invalid(field: &str) -> CoreError {
    ValidationError::new(field, "Isian tidak valid.").into()
}
