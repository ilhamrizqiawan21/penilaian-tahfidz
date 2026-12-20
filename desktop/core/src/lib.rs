//! Logika inti Mutaba'ah Tahfidz: database dan aturan domain, tanpa ketergantungan pada Tauri.

pub mod assessments;
pub mod audit;
pub mod backup;
pub mod db;
pub mod decimal;
pub mod error;
pub mod ids;
pub mod language;
pub mod mutabaah;
pub mod programs;
pub mod reports;
pub mod rubrics;
pub mod quran;
pub mod scoring;
pub mod seed;
pub mod settings;
pub mod students;
pub mod time;
pub mod validation;

/// Diekspor ulang agar aplikasi Tauri memakai versi rusqlite yang sama.
pub use rusqlite;
