# Arsitektur Backend — Mutaba'ah Tahfidz Desktop

Versi 1 · 19 Desember 2026 · Pelaksana: Codex. Kontrak: [API.md](API.md). Data: [DATABASE.md](DATABASE.md), [schema.sql](schema.sql).

## Gambaran

```
React (desktop/src)  ──invoke("cmd", {input})──▶  src-tauri  ──▶  core
                                                  (adapter)       (seluruh logika + SQL)
```

- **`desktop/core`** (crate `tahfidz_core`): semua aturan domain, query SQL, impor Al-Qur'an, mutaba'ah, laporan, backup. **Tidak bergantung pada Tauri.** Seluruh test ditulis di sini.
- **`desktop/src-tauri`**: adapter tipis. Satu fungsi `#[tauri::command]` per baris di API.md yang hanya mengurai `input`, memanggil `core`, dan memetakan hasil ke DTO dan error ke `AppError`. Tidak ada SQL dan tidak ada aturan bisnis di sini.
- **Versi web Laravel** (`app/`, `resources/js/`) adalah **rujukan perilaku**. Saat ragu, perilaku PHP plus test PHP yang menang, kecuali bila DATABASE.md atau API.md menyatakan perbedaan.

## Yang sudah ada (jangan ditulis ulang)

| Bagian | Lokasi | Status |
|---|---|---|
| Koneksi + migrasi `user_version` | `core/src/db/mod.rs` | 4 test lulus |
| Mesin skor CAP-04 | `core/src/scoring.rs` | 15 test lulus; uji silang 2.000 kasus acak identik dengan `ScoreCalculator.php` |
| Error validasi | `core/src/validation.rs` | dipakai scoring |
| Shell Tauri, `AppState`, `app_info` | `src-tauri/src/` | berjalan |

Catatan: struct `scoring` saat ini diserialisasi snake_case. Jangan mengubahnya; buat DTO camelCase di `src-tauri` (lihat API.md).

## Struktur modul target

```
core/src/
  lib.rs
  db/            mod.rs, migrations/0001..0007.sql, tx.rs (helper BEGIN IMMEDIATE)
  ids.rs         ULID baru, validasi format
  time.rs        now_utc(), today_local(tz), konversi tanggal lokal
  decimal.rs     parse/format TEXT <-> rust_decimal
  error.rs       CoreError { Validation(ValidationError|Vec), NotFound, Conflict{current}, InvalidState(msg), QuranNotReady, Io, Sqlite }
  validation.rs  (ada)
  scoring.rs     (ada)
  quran/         import.rs (resource + checksum + parse Tanzil), ranges.rs (AyahKey <-> global_order, union, summary, page_count), repo.rs
  settings.rs    settings, calendar (off days)
  students.rs    students, groups, memberships, activity_types, fluency_levels
  programs.rs    port ProgramController + ProgramTargets
  rubrics.rs     port RubricController + RubricVersions (validasi publish CAP-03)
  assessments/   drafts.rs (port AssessmentDrafts), results.rs, revisions.rs
  mutabaah/      logs.rs, targets.rs, board.rs (today_board), progress.rs (juz map, streak, weekly), guardian.rs
  reports.rs     port AssessmentReports + CSV
  backup.rs      port PrivateBackups (format .mtbackup)
  seed.rs        data awal (DATABASE.md "Migrasi")
src-tauri/src/
  lib.rs         setup: buka DB, impor Al-Qur'an di thread latar, seed; daftar command
  state.rs       (ada)
  error.rs       AppError -> ApiErrorBody (API.md "Error")
  dto/           DTO camelCase per domain + From<core types>
  commands/      system.rs, quran.rs, students.rs, mutabaah.rs, programs.rs, rubrics.rs, assessments.rs, reports.rs, backup.rs
```

Batas ukuran mengikuti aturan proyek: fungsi < 50 baris, berkas < 400 baris (maks. 800).

## Aturan implementasi

1. **SQL eksplisit** dengan `rusqlite` dan parameter terikat (`params![]`/named). Tanpa ORM dan tanpa string SQL hasil format dari input.
2. **Transaksi**: setiap command yang menulis memakai `BEGIN IMMEDIATE` lewat helper `db::tx::write(&mut conn, |tx| ...)`. Validasi lintas tabel (status draf, kepemilikan record, subset rentang) dicek **di dalam** transaksi yang sama.
3. **Desimal**: semua angka skor, bobot, target, dan halaman memakai `rust_decimal`. Dilarang `f64` untuk nilai yang disimpan atau dibandingkan.
4. **Immutability**: versi rubrik dan program yang terbit tidak pernah di-UPDATE. Selain dicek di Rust, pasang trigger di schema.sql bagian 5.
5. **Tanpa `unwrap()`/`expect()`** di jalur command. Error dipetakan ke `CoreError`; `internal` hanya untuk bug, dicatat lewat `log`/`tracing` beserta konteks.
6. **Mutex koneksi**: satu `Connection` di `AppState`. Command yang lama (impor, backup, CSV) berjalan di `tauri::async_runtime::spawn_blocking` dan tidak memegang lock lebih lama dari perlu.
7. **Impor Al-Qur'an** berjalan di latar saat start. `setup_status` melaporkan `importing`/`ready`/`failed`; command yang butuh referensi mengembalikan `quran_not_ready` sampai siap.
8. **Plugin Tauri yang boleh ditambah**: `tauri-plugin-dialog` (pilih path backup/CSV), `tauri-plugin-log`. Izin capability seminimal mungkin. Plugin lain perlu persetujuan pemilik.
9. **Teks Al-Qur'an** tidak pernah diubah, dinormalisasi, atau dibuat oleh AI. Fixture test memakai potongan berkas Tanzil asli yang dibundel atau data sintetis berlabel jelas.

## Urutan kerja dan kriteria selesai

Kerjakan berurutan. Setiap fase selesai bila `cargo test` (core), `cargo clippy --all-targets -- -D warnings` (kedua crate), dan `npm run check` lulus, lalu hasilnya dicatat di `docs/DESKTOP_PLAN.md` bagian Progres.

| Fase | Isi | Test wajib minimum |
|---|---|---|
| B1 | Migrasi 0002–0007 dari schema.sql; `ids`, `time`, `decimal`, `error`; `AppError` + DTO dasar; `setup_status`, `settings_*`, `calendar_*` | Skema terbentuk dari nol; trigger immutability menolak update; partial unique menolak dua keanggotaan aktif |
| B2 | Impor Tanzil (resource + checksum), `quran_*`, `quran::ranges` (AyahKey, union, `RangeSummary`, `page_count`) | 114/6.236/30/604; checksum salah → gagal tanpa data parsial; union overlap/lintas surah; rumus page_count pada 3 contoh hitung tangan |
| B3 | Santri, kelompok, kegiatan, kelancaran, seed | Port `MasterDataTest.php`; kode unik; arsip mengakhiri keanggotaan |
| B4 | Program + enrollment | Port `ProgramTest.php`; versi terbit immutable; transfer menyimpan histori |
| B5 | Rubrik (CRUD draf, publish, clone, preview) | Port `RubricTest.php`; semua aturan publish CAP-03 |
| B6 | Sesi penilaian (draf, save, finalize, cancel, revise, void) | Port `AssessmentDraftTest.php` + `DashboardQuranFlowTest.php`; konflik `expectedRevision`; anotasi di luar cakupan; revisi tidak menggandakan laporan |
| B7 | Mutaba'ah: log, target, `today_board`, `student_progress`, `recitation_next_start`, rekap wali | Hafalan unik tidak dihitung dari murajaah/needs_repeat; streak melewati hari libur; target pekan mengikuti `weekStartsOn`; `clientRequestId` ganda tidak membuat baris kedua |
| B8 | Laporan + CSV | Port `AssessmentReportTest.php` |
| B9 | Backup/restore `.mtbackup` | Port `PrivateBackupTest.php`; kata sandi salah dan arsip rusak tidak mengubah data; round-trip identik |
| B10 | `desktop/src/api/types.ts` + fungsi pembungkus per command di `desktop/src/api/`, sesuai API.md | `npm run check` lulus; tidak ada `any` |

B10 adalah serah terima ke Gemini. Frontend tidak boleh memanggil `invoke` di luar `desktop/src/api/`.

## Yang tidak boleh dilakukan Codex

- Mengubah UI di `desktop/src/pages`, `layouts`, atau `styles` (wilayah Gemini). Pengecualian: `src/api/`.
- Menambah login, akun, telemetri, atau koneksi jaringan apa pun. Aplikasi sepenuhnya offline.
- Mengubah `scoring.rs` tanpa menambah kasus uji silang terhadap PHP.
- Menghapus versi web Laravel. Penghapusan diputuskan pemilik setelah fitur setara.
