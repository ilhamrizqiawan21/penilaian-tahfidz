# Panduan Agen — Penilaian Tahfidz

## Konteks dan cakupan

- Aktor utama: guru tahfidz pribadi, banyak santri, kelompok opsional.
- Penilaian gabungan berarti metode dipilih per kriteria: nilai langsung atau pengurangan. Anotasi tanpa potongan diperbolehkan.
- Repo ini hanya berisi aplikasi desktop (Tauri 2 + Rust + React). Rencana dan status fitur ada di [DESKTOP_PLAN](docs/DESKTOP_PLAN.md).
- Tidak membuat SaaS multi-lembaga, billing, portal wali, AI penilai, atau sistem ujian banyak penguji tanpa permintaan lanjutan.
- Instruksi eksplisit pengguna mengungguli pedoman proyek. Bila mengubah kontrak domain, selaraskan dokumentasi dan pengujian.

## Sumber kebenaran

1. [PRD](docs/PRD.md): perilaku produk dan acceptance criteria ber-ID `CAP-xx`.
2. [ERD](docs/ERD.md): data dan integritas untuk memenuhi PRD.
3. [AI Rules](docs/AI_RULES.md): aturan implementasi.
4. [TODO](TODO.md): pekerjaan, dependensi, dan bukti selesai.

Jika terjadi konflik, jangan menebak diam-diam. Jelaskan konflik, gunakan arahan terbaru pengguna, lalu perbarui semua dokumen terkait. Jangan menduplikasi aturan hitung ke tempat lain tanpa merujuk kontrak CAP-04.

## Alur kerja

1. Aktifkan direktori proyek yang benar dengan Serena; baca initial instructions dan periksa onboarding. Pada fase dokumentasi tidak ada simbol aplikasi untuk diindeks.
2. Sebelum mengubah kode aplikasi, gunakan overview, symbol lookup, dan reference lookup Serena untuk memahami jalur yang terdampak. Baca file penuh hanya bila perlu.
3. Pilih skill ECC sesuai pekerjaan: product-capability untuk kontrak, tdd-workflow untuk logika domain, security-review untuk autentikasi/otorisasi. Baca skill sebelum menggunakannya; jangan memasang salinan ECC baru.
4. Untuk API/library/framework/CLI, resolve library lalu query dokumentasi Context7 per konsep. Bila tidak tersedia, gunakan dokumentasi resmi dan laporkan batasannya.
5. Implementasikan irisan fitur beserta verifikasi sesuai risiko. Jangan menambah unit test yang hanya menyalin markup untuk perubahan kosmetik.
6. Tinjau keamanan, konsistensi PRD–ERD, dan regresi. Perbarui TODO hanya berdasarkan bukti aktual.
7. Laporkan apa yang selesai, yang diuji, hasil, dan keterbatasan. Bedakan tool terkonfigurasi dengan tool yang benar-benar dipakai.

## Lingkungan desktop

- Aplikasi ada di `desktop/`: `core/` (Rust: domain, SQLite, laporan, cadangan), `src-tauri/` (adapter command), `src/` (React + TypeScript). Struktur dan aturannya di [ARCHITECTURE](docs/desktop/ARCHITECTURE.md); kontrak command di [API](docs/desktop/API.md).
- Jalankan dari `desktop/`: `npm ci`, `npm run tauri dev`, `npm run check` (lint, typecheck, build), dan `node --test 'src/**/*.test.mjs'`.
- Uji Rust: `cargo test --manifest-path core/Cargo.toml`, lalu `cargo test --manifest-path src-tauri/Cargo.toml`. Keduanya berbagi satu folder build, jadi jalankan berurutan. Jalankan juga clippy dengan `--all-targets -- -D warnings`.
- Teks layar atau galat baru wajib punya terjemahan Melayu di `desktop/src/i18n/ms`.
- Untuk mencoba aplikasi tanpa menyentuh data guru di Linux, jalankan dengan `XDG_DATA_HOME="$(mktemp -d)"`.
- Installer Windows dan Linux dibuat oleh `.github/workflows/desktop.yml`.
- Versi web Laravel sudah dihapus dari repo ini; kode terakhirnya ada di cabang `arsip/web-laravel`. Jangan menambahkan PHP atau Laravel kembali tanpa permintaan pemilik.

## Batas perubahan

- Pertahankan perubahan pengguna. Jangan overwrite file, reset git, menghapus data, atau menjalankan migrate:fresh pada database aplikasi.
- Gunakan patch untuk perubahan file. Jangan menyimpan rahasia, data santri, dump produksi, atau kredensial dalam repository/log.
- Jangan mengklaim sumber mushaf sah, akses API berhasil, atau lisensi sesuai tanpa verifikasi aset yang benar-benar digunakan.
- Jangan menjalankan subagen kecuali diminta pengguna atau skill yang sedang berlaku.
- Jangan publish, deploy, mengirim pesan eksternal, atau melakukan pembelian sebagai efek samping implementasi.

## Definition of done

- Acceptance criteria fitur terkait terpenuhi dan dapat ditunjukkan.
- Aturan skor, histori, kepemilikan, dan integritas mushaf tidak dilanggar.
- Pemeriksaan yang relevan benar-benar dijalankan; kegagalan/batasan dicatat.
- PRD, ERD, TODO, dan kontrak API tetap selaras.
- Jangan membuat daftar command test fiktif. Tetapkan command konkret setelah scaffold dan scripts tersedia.
