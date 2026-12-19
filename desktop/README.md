# Mutaba'ah Tahfidz — Desktop

Aplikasi desktop (Tauri 2 + Rust + React) untuk Windows dan Linux. Rencana dan fase ada di [../docs/DESKTOP_PLAN.md](../docs/DESKTOP_PLAN.md).

## Struktur

- `core/` — crate Rust tanpa Tauri: database SQLite, migrasi, dan aturan domain. Diuji dengan `cargo test`.
- `src-tauri/` — aplikasi Tauri: command tipis yang memanggil `core`.
- `src/` — antarmuka React + TypeScript.

## Persiapan Linux (Fedora)

```
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel libxdo-devel clippy
sudo dnf group install c-development
```

## Perintah

- `npm ci` — pasang dependensi frontend.
- `npm run tauri dev` — jalankan aplikasi dalam mode pengembangan.
- `npm run check` — lint, typecheck, dan build frontend.
- `npm run test:core` — test Rust untuk database dan domain.
- `npx tauri build` — buat installer (NSIS di Windows; AppImage, .deb, .rpm di Linux).

Data tersimpan di folder data aplikasi milik pengguna (`~/.local/share/id.tahfidz.mutabaah/` di Linux, `%APPDATA%\id.tahfidz.mutabaah\` di Windows) dalam file `tahfidz.sqlite`.
