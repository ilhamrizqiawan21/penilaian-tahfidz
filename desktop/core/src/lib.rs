//! Logika inti Mutaba'ah Tahfidz: database dan aturan domain, tanpa ketergantungan pada Tauri.

pub mod db;
pub mod scoring;
pub mod validation;

/// Diekspor ulang agar aplikasi Tauri memakai versi rusqlite yang sama.
pub use rusqlite;
