# Rencana Versi Desktop — Mutaba'ah Tahfidz

Draf 19 Desember 2026 · Status: disetujui; D0 berjalan.

## Keputusan yang sudah diambil

- Aplikasi desktop **Tauri 2 + Rust**, bukan Electron. Tanpa login dan tanpa PIN. Target: installer Windows dan Linux beberapa MB, RAM rendah, berjalan offline.
- Frontend tetap **React + TypeScript + Vite**. Halaman di `resources/js/Pages` dipakai ulang; Inertia diganti router klien dan pemanggilan `invoke()` ke Rust.
- Cakupan: semua fitur penilaian (CAP-01–CAP-08) dipertahankan, lalu ditambah **mutaba'ah harian** (CAP-09, di bawah).
- Kontrak domain di [PRD](PRD.md), [ERD](ERD.md), dan [AI Rules](AI_RULES.md) tetap berlaku: skor CAP-04, versi immutable, histori, dan larangan teks Al-Qur'an buatan AI.

## Ukuran kode yang dipindahkan

| Bagian | Saat ini | Rencana |
|---|---|---|
| Backend | ±2.000 baris PHP (7 service, 10 controller) | Ditulis ulang di Rust: `services/` + `commands/` Tauri |
| Frontend | ±2.600 baris TSX | Dipakai ulang; ganti lapisan Inertia (`router`, `useForm`, `usePage`) |
| Skema | 35 tabel MySQL | ±27 tabel SQLite (tabel Laravel `sessions`, `cache`, `jobs`, `password_reset_tokens` dibuang) |

## Arsitektur

```
src-tauri/            Rust
  db/                 koneksi SQLite (rusqlite, bundled), migrasi berurutan, PRAGMA foreign_keys/WAL
  domain/             tipe dan aturan murni: ScoreCalculator, ProgramTargets (union rentang), validasi rubrik
  services/           port dari app/Services: AssessmentDrafts, RubricVersions, AssessmentReports, PrivateBackups, Mutabaah
  commands/           #[tauri::command] tipis per halaman; error -> pesan Indonesia
  quran/              impor Tanzil Uthmani v1.1 + checksum, dataset dibundel sebagai resource
src/                  React (dipindah dari resources/js)
  api/                pembungkus invoke() bertipe; satu tempat untuk penanganan error
```

Pemetaan pilihan teknis (versi dipastikan lewat dokumentasi saat D0):

| Kebutuhan | Laravel sekarang | Rust |
|---|---|---|
| Database | MySQL + Eloquent | SQLite via `rusqlite` (fitur `bundled`), query SQL eksplisit |
| Desimal skor | `bcmath` | `rust_decimal` — fixture CAP-04 harus menghasilkan angka identik |
| Login | akun pemilik + sesi | Tidak ada login; aplikasi satu pengguna. Opsional: PIN pembuka aplikasi |
| Konkurensi (`lockForUpdate`) | transaksi MySQL | transaksi `BEGIN IMMEDIATE` SQLite; satu proses penulis |
| Idempotensi (`mutation_receipts`) | tabel receipt | Dipertahankan untuk autosave draf, tanpa throttle HTTP |
| Backup terenkripsi | arsip + kata sandi | Argon2id + XChaCha20-Poly1305 sesuai API desktop §9, format arsip berversi |
| Lokasi data | server | Folder data aplikasi per pengguna OS; satu file `.sqlite` |

## CAP-09 — Mutaba'ah harian (fitur baru)

- **Setoran**: santri, tanggal, jenis (`ziyadah` hafalan baru / `murajaah` / `tasmi'`), rentang ayat, jumlah baris/halaman otomatis, kelancaran (label dari pengaturan guru), catatan. Input cepat: pilih santri, lanjutkan dari ayat terakhir, simpan dalam beberapa ketukan.
- **Target**: target ziyadah per hari/pekan per santri (baris, halaman, atau ayat) dan siklus murajaah.
- **Progres**: peta 30 juz per santri (hafal, sedang, belum), grafik setoran per pekan, streak dan hari kosong. Hafalan unik dihitung sebagai union rentang ziyadah, memakai logika `ProgramTargets` yang sama.
- **Hubungan dengan penilaian**: penilaian tetap terpisah. Setoran boleh ditautkan ke sesi penilaian, tetapi tidak menghasilkan skor.
- **Laporan wali**: rekap pekanan/bulanan per santri, diekspor ke PDF dan teks siap tempel ke WhatsApp. Tanpa server dan tanpa kirim otomatis.
- Lulus verifikasi bila guru dapat mencatat 20 setoran santri berbeda dalam satu sesi halaqah tanpa berpindah layar lebih dari sekali per santri, dan rekap pekanan sama dengan jumlah setoran tercatat.

## Fase

Setiap fase selesai hanya setelah test terkait dijalankan dan hasilnya dicatat di TODO.

| Fase | Isi | Selesai bila |
|---|---|---|
| D0 | Scaffold Tauri 2 di folder `desktop/`, pindahkan frontend, `invoke()` contoh, CI build Windows/Linux | Aplikasi kosong terbuka; `cargo test`, `npm run check` lulus |
| D1 | Skema SQLite + migrasi, impor Tanzil dengan checksum, Pembaca Al-Qur'an | 114 surah / 6.236 ayat terverifikasi; halaman Quran Reader berjalan |
| D2 | Port domain murni dengan TDD: ScoreCalculator (fixture CAP-04 dipindah dulu), union rentang, validasi rubrik | Semua fixture PHP lama lulus di Rust dengan angka identik |
| D3 | Santri, kelompok, kegiatan, program berversi, enrollment, rubrik | Halaman Students/Programs/Rubrics setara versi web |
| D4 | Sesi penilaian: draf, autosave, finalisasi, koreksi, pembatalan, lembar mushaf | Alur Work.tsx lengkap; test konflik dan anotasi lulus |
| D5 | Mutaba'ah harian (CAP-09) + dashboard baru | Kriteria lulus CAP-09 terpenuhi |
| D6 | Laporan, ekspor PDF/CSV, backup/restore terenkripsi, installer Windows bertanda versi | Restore arsip di mesin bersih berhasil; installer < 15 MB |

Fitur di luar cakupan (tetap): multi-pengguna, sinkronisasi antar perangkat, akun wali, penilaian AI, audio.

## Keputusan pemilik (19 Desember 2026)

1. **Lokasi kode**: folder `desktop/` di repo ini, branch `feat/desktop-tauri`. Versi Laravel tetap ada sampai D4 setara, lalu dihapus.
2. **Nama aplikasi**: "Mutaba'ah Tahfidz"; identifier `id.tahfidz.mutabaah`.
3. **Data lama**: tidak dipindahkan; data MySQL dianggap data demo.
4. **PIN pembuka aplikasi**: tidak ada.
5. **Target OS**: Windows (NSIS installer) dan Linux (AppImage + .deb/.rpm). macOS di luar cakupan.

## Risiko

- **Mushaf produksi (F2)**: izin aset font/layout QPC V2 belum beres. Versi desktop tetap memakai teks Tanzil + tampilan ayat adaptif sampai izin ada.
- **WebView2 di Windows**: Windows 10 lama mungkin belum punya WebView2. Installer memakai bootstrapper WebView2.
- **Ketepatan skor**: perbedaan pembulatan PHP `bcmath` dan `rust_decimal`. Diatasi dengan menjalankan fixture yang sama di kedua versi sebelum D3.

## Progres

- [x] B1 — 19 Desember 2026. Migrasi 0002–0007, transaksi, pengaturan, kalender, audit dan error Tauri. Lulus 27 tes core, 2 tes adapter, Clippy kedua crate dan `npm run check`. Tema awal mengikuti sistem dan pengingat cadangan nonaktif. Tanpa dataset aktif, `setup_status` melaporkan `failed` sampai impor latar B2 tersedia.
- [x] B2 — 19 Desember 2026. Impor latar Tanzil dengan koneksi tulis sementara agar status tetap terbaca, enam command Al-Qur’an, gabungan rentang dan estimasi halaman. Kedua checksum cocok dan seluruh 6.236 teks ayat sama dengan sumber. Lulus 30 tes core, 4 tes adapter, Clippy kedua crate dan `npm run check`.
- [x] B3 — 19 Desember 2026. Santri, halaqah, riwayat keanggotaan, kegiatan, kelancaran dan data awal satu kali termasuk peningkatan dari B2. Keanggotaan diatur lewat `groupIds` santri sesuai API desktop. Tes akun web tidak berlaku untuk instalasi satu pengguna. Lulus 37 tes core, 4 tes adapter, Clippy kedua crate dan `npm run check`.

- [x] B4 — 19 Desember 2026. Sepuluh command program berversi, pendaftaran massal atomik, transfer eksplisit dan riwayat peserta. Lulus 42 tes core, 5 tes adapter, Clippy kedua crate dan `npm run check`. Status versi lama dihitung saat dibaca.
- [x] B5 — 19 Desember 2026. Delapan command rubrik, validasi CAP-03, kloning, arsip dan pratinjau CAP-04. Lulus 46 tes core, 6 tes adapter, Clippy kedua crate dan `npm run check`. Status lama dihitung seperti B4. Penyesuaian preset dan pratinjau dicatat di bawah.
- [x] B6 — 19 Desember 2026. Sembilan command penilaian, konflik dengan salinan draf, anotasi, finalisasi, revisi dan pembatalan beraudit. Lulus 51 tes core, 6 tes adapter, Clippy kedua crate dan `npm run check`. Sesuai API desktop, retry memakai `expectedRevision` tanpa receipt Laravel. Tes dasbor mencakup filter sesi dan referensi mushaf. Agregasi `today_board` di B7 dan laporan di B8.

- [x] B7 — 19 Desember 2026. Dua belas command mutabaah untuk setoran, target, papan harian, progres, rekap wali dan halaqah. ULID `clientRequestId` menjadi ID setoran untuk mencegah duplikasi tanpa mengubah skema. Tes awal gagal karena modul belum ada, lalu tes perubahan catatan menemukan status kelancaran lama tertimpa. Setelah perbaikan, lulus 57 tes core, 7 tes adapter, Clippy kedua crate dan `npm run check`. Asumsi rekap dan siklus dicatat di bawah.

- [x] B8 — 19 Desember 2026. Ringkasan, laporan santri dan CSV. Tes awal gagal karena modul belum tersedia. Lulus 60 tes core termasuk revisi, pembatalan, penalti, transfer versi dan keamanan CSV, 7 tes adapter, Clippy kedua crate dan `npm run check`. Kontrak profil diperjelas di API.md. Ekspor berjalan di `spawn_blocking` dengan penulisan atomik setelah kunci koneksi dilepas.

- [x] B9 — 19 Desember 2026. Arsip terenkripsi, pratinjau dan pemulihan atomik dengan cadangan otomatis. Tes kegagalan transaksi menemukan berkas otomatis tertinggal, lalu lulus setelah pembersihan ditambahkan. Lulus 63 tes core termasuk pemulihan lintas instalasi, 7 tes adapter, Clippy kedua crate dan `npm run check`. Audit tetap bisa ditambah saja.

- [x] B10 — 19 Desember 2026. Tipe API dan 80 fungsi klien, detail error serta [panduan 20 layar](desktop/HANDOFF_FRONTEND.md). Dua tes simulasi IPC awal gagal pada nama command dan detail validasi, kemudian lulus. Lulus 63 tes core, 7 tes adapter, Clippy kedua crate dan `npm run check`. UI dan dialog berkas masih bagian pekerjaan frontend.

### D0 — 19 Desember 2026 (selesai lokal)

- [x] Scaffold Tauri 2 + React/TS di `desktop/`; nama, identifier, CSP ketat, target bundle NSIS/AppImage/deb/rpm.
- [x] Crate `desktop/core`: SQLite (`rusqlite` bundled), migrasi `user_version`, WAL + foreign keys, tolak skema lebih baru. `cargo test`: 4 lulus.
- [x] Frontend: `HashRouter`, layout Workspace dipindah dari Inertia, klien `invoke()` bertipe, halaman Ringkasan membaca `app_info`. `npm run check` lulus.
- [x] Workflow CI `.github/workflows/desktop.yml` untuk Ubuntu dan Windows.
- [x] `cargo build` dan `cargo clippy -D warnings` lulus untuk kedua crate; `npm run tauri dev` membuka jendela dan membuat `~/.local/share/id.tahfidz.mutabaah/tahfidz.sqlite` (user_version 1). Tampilan belum diperiksa visual oleh pemilik.
- [ ] CI hijau di GitHub (setelah branch di-push).

## Pembagian kerja (keputusan pemilik, 19 Desember 2026)

| Peran | Pelaksana | Acuan |
|---|---|---|
| Arah visual, mockup FigCraft, kontrak API, skema database, arsitektur | Claude | [DESIGN.md](DESIGN.md), [desktop/API.md](desktop/API.md), [desktop/DATABASE.md](desktop/DATABASE.md), [desktop/schema.sql](desktop/schema.sql), [desktop/ARCHITECTURE.md](desktop/ARCHITECTURE.md) |
| Seluruh backend Rust (fase B1–B10) sampai selesai | Codex | [desktop/ARCHITECTURE.md](desktop/ARCHITECTURE.md) "Urutan kerja" |
| Frontend sesuai mockup yang disetujui, setelah backend selesai | Gemini | [DESIGN.md](DESIGN.md), mockup FigCraft, `desktop/src/api/` dari fase B10 |

Fase D1–D6 di atas digantikan fase B1–B10 (backend) lalu fase frontend. Keputusan stack: [decisions/2026-12-19-desktop-tauri.md](decisions/2026-12-19-desktop-tauri.md).

### Sudah dikerjakan Claude sebelum serah terima

- `desktop/core/src/scoring.rs` + `validation.rs`: port `ScoreCalculator.php`. 15 test lulus. Uji silang 2.000 kasus acak terhadap PHP: 1.998 identik; 2 berbeda hanya pada event `note` yang membawa field `criterion_id` liar, yang tidak bisa terjadi lewat `AssessmentDrafts.php` (event catatan dinormalisasi lebih dulu) maupun lewat tipe Rust.

## Pertanyaan terbuka

- B9 — Rencana awal menyebut AES-256-GCM. Implementasi mengikuti kontrak desktop §9 yang menetapkan XChaCha20-Poly1305. Apakah batas arsip 64 MiB dan masa berlaku pratinjau 30 menit cukup untuk pemakaian guru?
  - Uji beban 2026-12-19 (`desktop/core/tests/backup_large.rs`, diabaikan secara bawaan): JSON mentah sekitar 2,85 KB per penilaian final, sehingga format 1 gagal di sekitar 22 ribu penilaian dengan galat `path` yang menyesatkan. Format 2 mengompres dengan deflate. 24 ribu penilaian (300 santri × 80) menjadi 8,21 MiB, create 1,7 detik, preview 1,0 detik, confirm 17,5 detik (build release). Batas 64 MiB kini cukup. Confirm yang tumbuh kuadratik disebabkan 27 kolom foreign key tanpa indeks. Migrasi 0008 menambahkannya: 24 ribu penilaian kini confirm 2,9 detik (dari 17,5 detik), mendekati linear. UI tetap perlu indikator proses untuk create, preview dan confirm. Masa berlaku pratinjau 30 menit belum diuji dengan guru.

- B8 — API semula merujuk `AssessmentReports::student`, sedangkan Laravel menyediakan `profile`. Usulan yang diterapkan memakai isi `profile` dengan histori berformat `AssessmentListItem[]` tanpa paginasi dan filter `rubricId` lintas versi sesuai kontrak desktop. Apakah perlu filter versi khusus seperti di web?

- B7 — Bagaimana batas siklus murajaah ditentukan? Belum ada konfigurasi siklus di skema. Usulan yang diterapkan melanjutkan ke ayat berikutnya dalam gabungan hafalan sah dan kembali ke awal saat selesai. Tanpa hafalan tercatat, siklus mengikuti urutan mushaf. Tanpa riwayat jenis tersebut, hasilnya `null`.
- B7 — Untuk rekap halaqah, satu target pekanan dihitung sekali per pekan yang memiliki hari aktif dalam periode berlaku, termasuk pekan parsial. Target halaman tidak dikonversi menjadi ayat. `needsRepeat` menghitung setoran yang perlu diulang. Apakah pekan parsial perlu diprorata? Catatan khusus wali belum punya kolom tersendiri sehingga `teacherNote` tetap `null` demi menjaga catatan internal santri.

- B5 — Apakah preset web akan diselaraskan? Desktop memakai batas atas 60, 70, 80 dan 90 agar predikat berurutan tanpa celah sesuai CAP-03. Preset web memakai 59,99 sampai 89,99 yang menyisakan celah. Pratinjau desktop mengikuti API.md dengan draf yang memenuhi syarat terbit dan nilai langsung yang boleh belum lengkap. Laravel mensyaratkan versi terbit. Untuk B6, gunakan versi terbit terbaru saat membuka sesi baru dan ID versi asli saat membaca histori.

- B4 — Apakah status historis perlu disimpan terpisah? Laravel mengubah versi terbit menjadi `retired`, sedangkan arsitektur desktop dan trigger SQLite melarang pembaruan itu. Usulan yang diterapkan di `programs.rs` menghitung `retired` bila sudah ada versi terbit lebih baru. Hanya versi terbit terbaru menerima pendaftaran dan transfer. Peserta lama tetap terdaftar sampai dipindahkan atau diakhiri secara eksplisit. Query berikutnya yang memerlukan versi aktif perlu memakai aturan yang sama.
