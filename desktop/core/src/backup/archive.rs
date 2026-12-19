use super::*;
use chacha20poly1305::{
    KeyInit, XChaCha20Poly1305, XNonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use std::io::Read;
use zeroize::Zeroizing;
const MAGIC: &[u8; 8] = b"MTBACK\0\x01";
const LIMIT: usize = 64 * 1024 * 1024;
pub(super) fn digest(data: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn cipher(password: &str, salt: &[u8]) -> Result<XChaCha20Poly1305> {
    if password.chars().count() < 12 {
        return Err(invalid("password"));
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
    if body.len() > LIMIT - 64 {
        return Err(invalid("path"));
    }
    let encrypted = cipher(password, salt)?
        .encrypt(XNonce::from_slice(nonce), body.as_slice())
        .map_err(|_| invalid("password"))?;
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
    if !(64..=LIMIT).contains(&bytes.len()) || !bytes.starts_with(MAGIC) {
        return Err(invalid("path"));
    }
    let body = Zeroizing::new(
        cipher(password, &bytes[8..24])?
            .decrypt(XNonce::from_slice(&bytes[24..48]), &bytes[48..])
            .map_err(|_| invalid("password"))?,
    );
    let data: Archive = serde_json::from_slice(&body).map_err(|_| invalid("path"))?;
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
