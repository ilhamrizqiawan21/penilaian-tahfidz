# ADR-001 Aplikasi desktop dengan Tauri 2 + Rust, bukan Electron

- Status: accepted
- Tanggal: 2026-12-19
- Lingkup: penilaian-tahfidz (versi desktop "Mutaba'ah Tahfidz")
- Pemilik keputusan: pemilik proyek
- Kebutuhan terkait: [DESKTOP_PLAN.md](../DESKTOP_PLAN.md), DOK-3 standard-project
- Keputusan terkait: menyimpang dari [stack acuan](../../../standard-project/standards/stack.md) baris "Desktop offline: Electron, TypeScript, Svelte"

## Konteks

Aplikasi web Laravel + MySQL dipindahkan menjadi aplikasi desktop offline satu pengguna untuk Windows dan Linux. Pemilik meminta runtime yang lebih ringan dari Electron. Kode React/TypeScript yang ada (±2.600 baris) ingin dipakai ulang.

## Pilihan dan konsekuensi

| Pilihan | Manfaat | Biaya atau risiko | Bukti |
| --- | --- | --- | --- |
| Electron + TS + Svelte (stack acuan) | Seragam dengan jurnal-guru-ai; backend TypeScript | Installer dan RAM besar karena membawa Chromium; frontend React ditulis ulang ke Svelte | Permintaan pemilik 19 Des 2026 |
| NativePHP (bungkus Laravel) | Kode PHP tetap | v2 belum mendukung Laravel 13; v3 memakai kontrol native, React tidak jalan; tetap membawa runtime PHP | Dokumentasi NativePHP (Context7) |
| **Tauri 2 + Rust + React** | Memakai WebView sistem, installer kecil; React dipakai ulang; Rust kuat untuk perhitungan desimal dan SQLite | Backend PHP ditulis ulang di Rust; WebView2 diperlukan di Windows (dipasang bootstrapper) | Scaffold D0 berjalan; mesin skor Rust identik dengan PHP pada 2.000 kasus acak |

## Keputusan

Tauri 2 + Rust (crate `core` tanpa Tauri untuk logika dan test) + React/TypeScript + SQLite. Evaluasi ulang bila WebKitGTK di Linux tidak mampu merender teks Al-Qur'an dengan benar, atau bila ukuran installer melebihi 15 MB.
