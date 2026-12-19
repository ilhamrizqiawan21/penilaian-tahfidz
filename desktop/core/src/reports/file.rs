use super::*;
use std::{io::Write, path::Path};

#[derive(Serialize)]
pub struct Export {
    pub path: String,
    pub rows: usize,
}
/// Ekstensi berkas dalam huruf kecil, hanya untuk jalur absolut.
pub(super) fn extension(path: &str) -> Result<String> {
    let target = Path::new(path);
    target
        .extension()
        .filter(|_| target.is_absolute())
        .and_then(|ext| ext.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| invalid("path"))
}
/// Menulis ke berkas sementara lalu menggantinya sekaligus, agar berkas lama utuh bila gagal.
pub(super) fn save(path: &str, data: &[u8]) -> Result<()> {
    let target = Path::new(path);
    let mut file =
        tempfile::NamedTempFile::new_in(target.parent().ok_or_else(|| invalid("path"))?)?;
    file.write_all(data)?;
    file.as_file().sync_all()?;
    file.persist(target).map_err(|e| e.error)?;
    Ok(())
}
