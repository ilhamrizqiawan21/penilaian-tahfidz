use super::*;
use chacha20poly1305::{
    KeyInit, XChaCha20Poly1305, XNonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use std::io::Read;
use zeroize::Zeroizing;
// Format 2: JSON is deflated before encryption. Format 1 was never released.
const MAGIC: &[u8; 8] = b"MTBACK\0\x02";
/// Maximum size of the encrypted file on disk.
pub(super) const LIMIT: usize = 64 * 1024 * 1024;
/// Maximum size of the decompressed JSON, which also bounds memory on restore.
const RAW_LIMIT: usize = 512 * 1024 * 1024;
fn too_large() -> CoreError {
    crate::validation::ValidationError::new("path", "Berkas cadangan terlalu besar.").into()
}
fn path_error(message: &str) -> CoreError {
    crate::validation::ValidationError::new("path", message).into()
}
fn password_error(message: &str) -> CoreError {
    crate::validation::ValidationError::new("password", message).into()
}
fn compress(body: &[u8]) -> Result<Zeroizing<Vec<u8>>> {
    use flate2::{Compression, write::DeflateEncoder};
    let mut encoder = DeflateEncoder::new(Vec::with_capacity(body.len() / 4), Compression::fast());
    std::io::Write::write_all(&mut encoder, body)?;
    Ok(Zeroizing::new(encoder.finish()?))
}
fn inflate(packed: &[u8], limit: usize) -> Result<Zeroizing<Vec<u8>>> {
    let mut body = Zeroizing::new(Vec::new());
    flate2::read::DeflateDecoder::new(packed)
        .take(limit as u64 + 1)
        .read_to_end(&mut body)
        .map_err(|_| invalid("path"))?;
    if body.len() > limit {
        return Err(too_large());
    }
    Ok(body)
}
pub(super) fn digest(data: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn cipher(password: &str, salt: &[u8]) -> Result<XChaCha20Poly1305> {
    if password.chars().count() < 12 {
        return Err(password_error("Kata sandi minimal 12 karakter."));
    }
    let mut key = Zeroizing::new([0u8; 32]);
    argon2::Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key[..])
        .map_err(|_| invalid("password"))?;
    Ok(XChaCha20Poly1305::new((&*key).into()))
}
pub(super) fn save(path: &Path, password: &str, data: &Archive) -> Result<String> {
    if path.extension().and_then(|s| s.to_str()) != Some("mtbackup") {
        return Err(invalid("path"));
    }
    let mut random = [0u8; 40];
    OsRng
        .try_fill_bytes(&mut random)
        .map_err(|_| std::io::Error::other("random"))?;
    let (salt, nonce) = random.split_at(16);
    let body = Zeroizing::new(serde_json::to_vec(data)?);
    if body.len() > RAW_LIMIT {
        return Err(too_large());
    }
    let encrypted = cipher(password, salt)?
        .encrypt(XNonce::from_slice(nonce), compress(&body)?.as_slice())
        .map_err(|_| invalid("password"))?;
    if encrypted.len() > LIMIT - 48 {
        return Err(too_large());
    }
    let bytes = [MAGIC.as_slice(), &random, &encrypted].concat();
    let mut f = tempfile::NamedTempFile::new_in(path.parent().ok_or_else(|| invalid("path"))?)?;
    std::io::Write::write_all(&mut f, &bytes)?;
    f.as_file().sync_all()?;
    f.persist_noclobber(path).map_err(|e| e.error)?;
    Ok(digest(&bytes))
}
pub(super) fn read(path: &Path, password: &str) -> Result<(Archive, String)> {
    let mut bytes = Vec::new();
    let file = std::fs::File::open(path)?;
    if !file.metadata()?.is_file() {
        return Err(invalid("path"));
    }
    file.take((LIMIT + 1) as u64).read_to_end(&mut bytes)?;
    if bytes.len() > LIMIT {
        return Err(too_large());
    }
    if bytes.len() < 64 || !bytes.starts_with(MAGIC) {
        return Err(path_error("Berkas ini bukan cadangan Mutaba’ah Tahfidz yang utuh."));
    }
    let packed = Zeroizing::new(
        cipher(password, &bytes[8..24])?
            .decrypt(XNonce::from_slice(&bytes[24..48]), &bytes[48..])
            .map_err(|_| password_error("Kata sandi salah atau berkas cadangan rusak."))?,
    );
    let body = inflate(&packed, RAW_LIMIT)?;
    let data: Archive = serde_json::from_slice(&body).map_err(|_| invalid("path"))?;
    if data.manifest.schema_version != db::SCHEMA_VERSION {
        return Err(path_error("Cadangan ini dibuat oleh versi aplikasi yang berbeda."));
    }
    if data.manifest
        != manifest(
            &data.tables,
            data.manifest.sources.clone(),
            data.manifest.app_version.clone(),
        )?
    {
        return Err(invalid("path"));
    }
    Ok((data, digest(&bytes)))
}
#[cfg(test)]
mod tests {
    use super::*;
    const PW: &str = "sandi sintetis panjang";
    fn big_archive(rows: usize) -> Archive {
        let mut conn = db::open(":memory:".as_ref()).unwrap();
        let mut data = snapshot(&mut conn).unwrap();
        let row = vec![Value::from("Catatan muraja'ah sintetis yang berulang untuk uji arsip besar"); 8];
        data.tables.insert("audit_events".into(), vec![row; rows]);
        data.manifest = manifest(&data.tables, data.manifest.sources.clone(), "uji".into()).unwrap();
        data
    }
    #[test]
    fn round_trips_body_larger_than_file_limit() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("besar.mtbackup");
        let data = big_archive(150_000);
        assert!(serde_json::to_vec(&data).unwrap().len() > LIMIT);
        save(&path, PW, &data).unwrap();
        assert!(std::fs::metadata(&path).unwrap().len() < LIMIT as u64);
        let (back, _) = read(&path, PW).unwrap();
        assert_eq!(back.tables["audit_events"].len(), 150_000);
    }
    #[test]
    fn refuses_body_that_inflates_past_limit() {
        let packed = compress(&vec![b' '; 4096]).unwrap();
        let err = inflate(&packed, 1024).unwrap_err();
        assert!(matches!(err, CoreError::Validation(ref e) if e.message.contains("terlalu besar")));
        assert_eq!(inflate(&packed, 4096).unwrap().len(), 4096);
    }
}
