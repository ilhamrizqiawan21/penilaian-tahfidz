//! Bahasa teks yang disusun backend: rekap, ekspor, riwayat, dan isi awal.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    #[default]
    Id,
    Ms,
}
impl Language {
    /// Memilih teks menurut bahasa; urutannya Indonesia lalu Melayu.
    pub fn pick<T>(self, id: T, ms: T) -> T {
        match self {
            Language::Id => id,
            Language::Ms => ms,
        }
    }
    pub fn code(self) -> &'static str {
        self.pick("id", "ms")
    }
}
