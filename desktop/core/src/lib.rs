//! Logika inti Mutaba'ah Tahfidz: database dan aturan domain, tanpa ketergantungan pada Tauri.

pub mod db;

/// Diekspor ulang agar aplikasi Tauri memakai versi rusqlite yang sama.
pub use rusqlite;
