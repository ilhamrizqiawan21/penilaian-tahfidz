//! Error validasi yang menunjuk satu field, setara `ValidationException::withMessages` di Laravel.

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, thiserror::Error)]
#[error("{message}")]
pub struct ValidationError {
    /// Jalur field seperti `direct.fashahah` atau `overrides.tajwid.reason`.
    pub field: String,
    /// Pesan berbahasa Indonesia untuk guru.
    pub message: String,
}

impl ValidationError {
    pub fn new(field: impl Into<String>, message: impl Into<String>) -> Self {
        Self { field: field.into(), message: message.into() }
    }
}
