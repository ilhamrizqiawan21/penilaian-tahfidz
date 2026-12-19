# Database — Mutaba'ah Tahfidz Desktop

Versi 1 · 19 Desember 2026 · DDL lengkap: [schema.sql](schema.sql). Model logis asal: [../ERD.md](../ERD.md).

Dokumen ini menjelaskan keputusan yang tidak terlihat dari DDL. Bila ERD web dan dokumen ini berbeda, **dokumen ini yang berlaku untuk desktop**.

## Perbedaan dari versi web (MySQL)

| Web | Desktop | Alasan |
|---|---|---|
| `users`, `owner_id` di setiap agregat | Dihapus | Satu pengguna per instalasi, tanpa login dan tanpa PIN |
| `sessions`, `cache`, `jobs`, `password_reset_tokens` | Dihapus | Tidak ada server HTTP |
| `mutation_receipts` | Dihapus | Pemanggilan `invoke()` berada dalam satu proses. Retry ganda dicegah `lock_version` (draf) dan `expected_revision` (finalisasi). Lihat API.md "Idempotensi" |
| Kolom `active_student_id` + unique | Partial unique index `WHERE left_at IS NULL` / `ended_at IS NULL` | SQLite mendukung partial index |
| `DECIMAL(12,4)` / `DECIMAL(18,8)` | `TEXT` desimal kanonik | SQLite tidak punya DECIMAL; `REAL` kehilangan presisi |
| `assessments.active_draft_record_id` | Partial unique `assessments_one_draft` | Sama, lebih sederhana |
| — | `students.gender`, `guardian_name`, `guardian_phone` | Rekap wali dan teks WhatsApp |
| — | `surahs.name_arabic/name_latin/revelation`, `ayahs.juz_number/page_number`, `ayahs.text_uthmani NOT NULL` | Data Tanzil dibundel lengkap |
| — | `assessments.display_score` | Menyimpan string tampilan agar laporan tidak membulatkan ulang |
| — | `settings`, `fluency_levels`, `recitation_logs`, `recitation_targets`, `off_days`, `weekly_off_days` | Fitur mutaba'ah (CAP-09) |

## Konvensi

- **ID**: ULID string, dibuat di Rust (crate `ulid`). Jangan memakai `INTEGER PRIMARY KEY` untuk data aplikasi, agar backup/restore tidak bertabrakan.
- **Waktu**: `TEXT` ISO-8601 UTC dengan milidetik dan sufiks `Z`. Tanggal kalender (`logged_on`, `effective_from`, `off_days.day`) memakai `YYYY-MM-DD` menurut zona `settings.timezone` (default `Asia/Jakarta`). Konversi untuk data dan filter di lapisan Rust; tampilan memakai zona yang sama lewat `setTimeZone` di `desktop/src/lib/format.ts`, bukan zona perangkat.
- **Desimal**: simpan hasil `Decimal::normalize().to_string()` untuk konfigurasi (`"85"`, `"12.5"`). Kolom hasil skor (`computed_raw`, `normalized_score`, `weighted_score`, `final_score`) menyimpan string 8 desimal persis seperti keluaran `scoring::calculate`. Jangan pernah membandingkan atau mengurutkan desimal dengan SQL. Muat ke Rust, lalu hitung.
- **Enum** berupa `TEXT` dengan `CHECK`, dipetakan ke enum Rust dengan `serde(rename_all = "snake_case")`.
- **STRICT**: semua tabel memakai `STRICT` sehingga tipe salah ditolak SQLite.
- **Koneksi**: `foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL`, `busy_timeout=5000` (sudah ada di `db::open`).
- **Transaksi tulis**: `BEGIN IMMEDIATE` untuk setiap command yang menulis lebih dari satu baris.
- **Hapus**: data domain tidak pernah di-`DELETE`. Gunakan `archived_at`, `voided_at`, `retracted_at`, atau status. Pengecualian: baris anak milik versi **draf** (kriteria, aturan, band, rentang program, rentang dan anotasi draf penilaian) boleh dihapus dan ditulis ulang saat menyimpan draf.

## Referensi Al-Qur'an

- Berkas `quran-uthmani.txt` (Tanzil Uthmani v1.1, format `surah|ayah|teks`) dan `quran-data.xml` dibundel sebagai **resource Tauri** di `desktop/src-tauri/resources/quran/`, bersama `LICENSE-TANZIL.txt`.
- Checksum SHA-256 yang dipancang sama dengan versi web (`app/Console/Commands/InstallTanzilReference.php`). Teks: `bf4f57b968d03f4131c070b1e285da9be0e0a108a21c910e872801ca273312c8`. Metadata: `8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a`.
- Impor berjalan sekali saat database belum punya dataset `active`. Urutannya: verifikasi checksum, parse, validasi 114 surah / 6.236 ayat / 30 juz / 604 halaman, insert dalam satu transaksi, lalu status `active`. Checksum gagal berarti aplikasi menampilkan layar error dan tidak membuat data parsial.
- `edition_words`: `trim` teks ayat lalu pecah dengan regex Unicode whitespace `\s+`, posisi mulai 1. Setiap token menjadi `word` dengan `source_word_key = "surah:ayah:posisi"`. Sama dengan versi web (`InstallTanzilReference.php` baris 92); baris teks dibaca dengan pemisah `|` maksimal 3 bagian (`TanzilReferenceSource.php`).
- Teks tidak boleh dinormalisasi, dipangkas, atau diubah (lisensi Tanzil dan AI Rules).

## Satuan halaman (`recitation_logs.page_count`)

Tanzil hanya memberi halaman awal setiap ayat, tanpa data baris. Karena itu jumlah halaman adalah **perkiraan proporsional**:

```
untuk setiap halaman p yang disentuh rentang:
    porsi(p) = jumlah ayat rentang di halaman p / jumlah seluruh ayat yang mulai di halaman p
page_count = Σ porsi(p)   (dibulatkan 2 desimal, disimpan sebagai TEXT)
```

UI wajib menampilkannya dengan tanda "≈" ("≈ 1,5 halaman"). Bila layout 604 halaman berlisensi tersedia (D-01), rumus ini diganti hitungan baris tanpa mengubah kolom.

## Aturan perhitungan mutaba'ah (CAP-09)

Semua dihitung di Rust (`core::mutabaah`), bukan di SQL.

- **Setoran sah**: `voided_at IS NULL`.
- **Hafalan unik santri**: union rentang `global_order` dari setoran sah `kind = 'ziyadah'` dengan `needs_repeat_snapshot = 0`. Murajaah dan tasmi' tidak menambah hafalan unik.
- **Peta 30 juz**: untuk setiap juz, `persen = |hafalan unik ∩ rentang juz| / jumlah ayat juz`. Status `hafal` jika 100%, `sedang` jika > 0, `belum` jika 0.
- **Capaian target**: jumlah `ayah_count` atau `page_count` setoran sah sesuai `kind` dalam periode target (hari, atau pekan mulai `settings.week_starts_on`).
- **Hari aktif**: semua hari kecuali `off_days` dan `weekly_off_days`.
- **Belum setor hari ini**: santri aktif tanpa setoran sah pada `logged_on = hari ini`, dan hari ini hari aktif.
- **Runtun (streak)**: jumlah hari aktif berturut-turut ke belakang yang punya minimal satu setoran sah. Hari libur dilewati, tidak memutus runtun.
- **Tautan ke penilaian**: setoran boleh menunjuk `assessment_record_id`. Nilai tetap hanya berasal dari tabel penilaian; setoran tidak punya skor.

## Aturan penilaian (dipertahankan dari web)

Seluruh bagian "Integritas transaksi" dan "Query dan progres" di [../ERD.md](../ERD.md) tetap berlaku, kecuali butir yang menyebut `owner_id` dan `mutation_receipts`. Ringkasannya:

- `assessment_records.current_final_id` hanya menunjuk revisi dari record yang sama. Finalisasi revisi menandai final lama `superseded` dan memindahkan pointer dalam satu transaksi.
- Rentang `actual` wajib subset union `planned` dan tidak kosong saat final. Anotasi aktif wajib berada di dalam `actual`.
- Kriteria dan aturan potongan wajib dari `rubric_version` sesi. Kata anotasi wajib dari edisi dan ayat yang sama.
- Laporan hanya membaca `current_final_id` dari record yang tidak di-void.

## Indeks dan performa

Target data uji: 200 santri, 10.000 sesi, 100.000 anotasi, 50.000 setoran. Indeks di `schema.sql` mencakup query halaman Hari ini, profil santri, dan sesi penilaian. Tambahkan indeks hanya setelah `EXPLAIN QUERY PLAN` menunjukkan scan penuh pada data uji. Pengecualian: setiap kolom foreign key anak wajib berindeks (migrasi 0008, dijaga `tests/schema.rs`). Tanpa indeks itu, pemulihan 12 ribu penilaian butuh 5 detik untuk tabel `assessments` saja karena SQLite memindai tabel anak setiap kali induk disisipkan dengan FK tertunda.

## Migrasi

- `PRAGMA user_version` adalah versi skema (`db::SCHEMA_VERSION`). Migrasi lama tidak pernah diedit.
- Usulan pemecahan: `0002_reference.sql` (bagian 1–2), `0003_master.sql` (3–4), `0004_rubrics.sql` (5), `0005_assessments.sql` (6), `0006_mutabaah.sql` (7), `0007_backup.sql` (8).
- Data awal (seed) dibuat oleh Rust pada start pertama, bukan di SQL, setelah impor Al-Qur'an: jenis kegiatan "Setoran" (dihitung progres) dan "Murajaah" (tidak), tiga `fluency_levels` (Lancar; Cukup; Perlu diulang, needs_repeat=1), `weekly_off_days` kosong. Tidak ada santri, program, atau rubrik contoh di database produksi.
