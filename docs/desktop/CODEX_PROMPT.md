# Prompt untuk Codex — backend Mutaba'ah Tahfidz Desktop

> Arsip: instruksi port backend, Desember 2026. Folder `app/`, `database/`, dan `tests/` yang disebut di sini sekarang hanya ada di cabang `arsip/web-laravel`.

Salin seluruh blok di bawah ke Codex, dijalankan dari root repo `penilaian-tahfidz`, branch `feat/desktop-tauri`.

---

```text
Kamu mengerjakan SELURUH backend Rust aplikasi desktop "Mutaba'ah Tahfidz"
(Tauri 2 + Rust + SQLite) di repo ini, branch feat/desktop-tauri. Frontend
dikerjakan pihak lain setelah kamu selesai; tugasmu berakhir di fase B10.

## Baca dulu, berurutan, sebelum menulis kode
1. docs/desktop/ARCHITECTURE.md  — struktur modul, aturan implementasi, fase B1–B10,
   dan daftar "Yang tidak boleh dilakukan Codex". Ini acuan utama.
2. docs/desktop/API.md           — kontrak command Tauri: nama, input, output, error.
   Nama command, field, dan kode error HARUS sama persis.
3. docs/desktop/DATABASE.md + docs/desktop/schema.sql — skema 32 tabel, aturan
   perhitungan mutaba'ah, aturan penilaian, trigger immutability.
4. docs/DESKTOP_PLAN.md          — bagian "Pembagian kerja" dan "Progres".
5. docs/DESIGN.md + docs/mockup/mutabaah-tahfidz.html — hanya untuk memahami
   data apa yang ditampilkan tiap layar (20 layar). Jangan menyentuh UI.
6. Kode yang sudah ada: desktop/core (crate tahfidz_core: scoring.rs,
   validation.rs, 19 test lulus) dan desktop/src-tauri. Jangan tulis ulang.
7. Versi web Laravel di app/, database/, tests/ adalah sumber perilaku.
   Test PHP yang disebut di tiap fase (MasterDataTest, ProgramTest, RubricTest,
   AssessmentDraftTest, DashboardQuranFlowTest, AssessmentReportTest,
   PrivateBackupTest) di-port ke Rust dengan perilaku yang sama.

## Cara kerja
- Kerjakan fase B1 sampai B10 berurutan. Jangan lompat fase.
- TDD: tulis test fase itu dulu (merah), implementasi (hijau), rapikan.
- Fase dianggap selesai hanya bila ketiganya lulus:
    cd desktop/core && cargo test
    cargo clippy --all-targets -- -D warnings   (di desktop/core DAN desktop/src-tauri)
    cd desktop && npm run check
- Setelah tiap fase: tambahkan satu baris di docs/DESKTOP_PLAN.md bagian
  "Progres" (fase, tanggal, jumlah test, catatan penyimpangan bila ada), lalu
  commit dengan format conventional commits, contoh:
    feat(desktop): B3 santri, halaqah, kegiatan, dan kelancaran
  Satu commit per fase. Jangan push, jangan buka PR, jangan merge.

## Aturan keras (ringkasan; detail di ARCHITECTURE.md)
- SQL eksplisit rusqlite dengan parameter terikat. Tanpa ORM, tanpa SQL dari format string input.
- Setiap command yang menulis: BEGIN IMMEDIATE lewat helper db::tx::write; validasi
  lintas tabel di dalam transaksi yang sama.
- Semua skor, bobot, target, halaman: rust_decimal. Dilarang f64 untuk nilai yang disimpan/dibandingkan.
- Versi rubrik dan program yang sudah terbit tidak pernah di-UPDATE (cek di Rust + trigger SQL).
- Tanpa unwrap()/expect() di jalur command. Error ke CoreError/AppError sesuai kode di API.md.
- Command lama (impor Al-Qur'an, backup, CSV) di spawn_blocking; jangan tahan lock koneksi lama.
- Aplikasi sepenuhnya offline: tanpa login, akun, telemetri, atau koneksi jaringan.
- Plugin Tauri yang boleh: tauri-plugin-dialog, tauri-plugin-log. Lainnya: berhenti dan tanya.
- Teks Al-Qur'an: hanya dari berkas Tanzil yang dibundel, diverifikasi checksum, tidak
  pernah diubah/dinormalisasi/dibuat. Jangan pernah mengetik ayat sendiri di kode atau fixture;
  fixture memakai potongan berkas Tanzil asli atau data sintetis berlabel jelas.
- Jangan ubah scoring.rs tanpa menambah kasus uji silang terhadap PHP.
- Jangan sentuh desktop/src/pages, layouts, styles (wilayah frontend). Pengecualian: desktop/src/api/ di B10.
- Jangan hapus atau ubah versi web Laravel.
- Teks yang dibuat Rust untuk layar (mis. summary di audit_events_list, teks rekap wali)
  dalam bahasa Indonesia sederhana; dilarang kata "contoh", "dummy", "sample". Data seed
  boleh berlabel "Rubrik awal (dapat diubah)".

## Tambahan kontrak terbaru (sudah di API.md, pastikan tercakup)
- halaqah_recap {groupId, from, to}  → layar Rekap hafalan; hari libur tidak dihitung. Kerjakan di B7/B8.
- audit_events_list {category?, query?, cursor?, limit?} → layar Riwayat perubahan; riwayat
  hanya bisa ditambah, tidak bisa diubah/dihapus. Setiap hapus/ubah setoran, batal nilai,
  pindah halaqah, cadangan, dan ubah pengaturan menulis event beserta alasan bila ada.
- Settings: theme ('light'|'dark'|'system'), quranFontSize (22–40, default 28),
  backupReminderDays (3|7|null). Validasi rentang di Rust. Kerjakan di B1.

## B10 = serah terima
- desktop/src/api/types.ts berisi semua tipe API.md; satu fungsi pembungkus bertipe
  per command di desktop/src/api/. Tanpa `any`. Frontend tidak boleh memanggil invoke
  di luar folder ini.
- Tulis docs/desktop/HANDOFF_FRONTEND.md: daftar command beserta layar pemakainya
  (nomor layar 01–20 dari docs/DESIGN.md), kode error yang perlu ditangani UI, dan
  cara menjalankan aplikasi (npm run tauri dev) dengan data kosong.

## Bila ragu
Kalau API.md, DATABASE.md, dan perilaku Laravel saling bertentangan, atau sebuah aturan
tidak bisa dipenuhi: JANGAN menebak. Catat pertentangannya di docs/DESKTOP_PLAN.md
bagian "Pertanyaan terbuka" dengan usulanmu, kerjakan bagian lain yang tidak
terdampak, dan laporkan di akhir.

## Laporan akhir
Setelah B10: ringkas per fase (jumlah test, penyimpangan dari kontrak beserta alasannya),
daftar pertanyaan terbuka, dan perintah yang dipakai untuk memverifikasi.
```
