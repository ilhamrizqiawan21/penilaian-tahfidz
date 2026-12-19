# Serah terima frontend desktop

## Menjalankan instalasi kosong

Gunakan profil pengguna OS baru untuk pengujian agar data guru tetap terpisah. Di Linux, alternatifnya gunakan satu direktori data sementara per sesi. Dari root repositori dengan prasyarat Tauri 2, Rust, Node dan npm tersedia, jalankan

```sh
cd desktop
npm ci
npm run tauri dev
```

Di Linux, untuk direktori sementara ganti perintah terakhir dengan `XDG_DATA_HOME="$(mktemp -d)" npm run tauri dev`. Catat lokasi dari `(await app_info()).dataPath`. Database SQLite, migrasi dan data awal dibuat otomatis. Tidak perlu server Laravel atau login. Instalasi baru belum memiliki santri. UI yang ada masih berupa scaffold.

Panggil `setup_status()` selama impor berlangsung. Saat `failed`, tampilkan `quranError`. Saat `ready` dan `onboardingCompleted` masih salah, buka layar 18. Simpan status selesai dengan `settings_update({ onboardingCompleted: true })` setelah langkah terakhir.

## Pemakaian

Impor fungsi dari `desktop/src/api/client.ts` dan tipe dari `desktop/src/api/types.ts`. Fungsi mengembalikan Promise. Berikan objek langsung tanpa lapisan `input`. Hanya klien yang memanggil `invoke`. Lihat [kontrak lengkap](API.md) dan [nomor layar](../DESIGN.md).

```ts
import { today_board, students_list } from '../api/client';

const board = await today_board();
const firstPage = await students_list({ limit: 50 });
```

| Layar | Command |
|---|---|
| 01 Hari ini | today_board, recitation_next_start, recitation_log_create, recitation_log_update, recitation_log_void, fluency_levels_list, quran_range_summary, groups_list |
| 02 Santri | students_list, student_get, student_create, student_update, student_archive, student_restore, groups_list |
| 03 Profil santri | student_get, student_progress, recitation_logs_list, recitation_target_set, recitation_target_end, reports_student |
| 04 Lembar penilaian | assessment_work, assessment_save_draft, assessment_finalize, assessment_cancel, assessment_get, record_revise, quran_ayahs, quran_page |
| 05 Kriteria nilai | rubrics_list, rubric_get, rubric_create, rubric_version_update, rubric_version_publish, rubric_version_clone, rubric_archive, rubric_preview |
| 06 Rekap untuk wali | guardian_report, guardian_report_text |
| 07 Cadangan data | backups_list, backup_create, restore_preview, restore_confirm |
| 08 Daftar penilaian | assessments_list, assessment_create_draft, assessment_get, students_list, activity_types_list, rubrics_list, rubric_get, reports_overview, reports_export_csv |
| 09 Al-Qur’an | quran_surahs, quran_juz, quran_page, quran_ayahs, quran_attribution |
| 10 Rekap hafalan | groups_list, halaqah_recap, halaqah_recap_export, student_progress |
| 11 Kelompok halaqah | groups_list, group_create, group_update, group_archive, group_restore, students_list, student_update |
| 12 Kurikulum hafalan | programs_list, program_get, program_create, program_version_update, program_version_publish, program_version_clone, program_archive, program_enroll, enrollment_transfer, enrollment_end, quran_range_summary |
| 13 Kalender libur | calendar_get, off_day_set, off_day_remove, weekly_off_days_set |
| 14 Pengaturan umum | settings_get, settings_update |
| 15 Setoran dan kelancaran | activity_types_list, activity_type_create, activity_type_update, activity_type_archive, fluency_levels_list, fluency_level_create, fluency_level_update, fluency_level_archive, fluency_levels_reorder, settings_update |
| 16 Riwayat perubahan | audit_events_list |
| 17 Tentang aplikasi | app_info, quran_attribution |
| 18 Persiapan | setup_status, settings_get, settings_update, group_create, student_create, rubric_create |
| 19 Dialog | student_create, restore_preview, restore_confirm, record_void |
| 20 Hari ini saat libur | today_board, calendar_get |

## Penanganan ApiError

| code | Tindakan |
|---|---|
| validation | Tampilkan message dan pasangkan fields ke jalur isian, termasuk annotations.&lt;clientEventId&gt;. |
| not_found | Segarkan daftar dan tutup detail yang sudah tidak tersedia. |
| conflict | Pertahankan isian lokal, tawarkan perbandingan dengan current dan muat ulang draf. |
| invalid_state | Tampilkan message dan segarkan status sebelum menawarkan tindakan berikutnya. |
| quran_not_ready | Buka persiapan dan periksa setup_status. |
| io | Tawarkan pemilihan berkas atau lokasi lain. |
| internal | Tampilkan pesan umum dan sarankan membuat cadangan. |

## Catatan integrasi

- Gunakan tanggal lokal YYYY-MM-DD, desimal string, dan kunci ayat seperti `2:255`. Ambil teks dan atribusi dari backend. Tampilkan perkiraan halaman dengan tanda ≈.
- Saat mencoba ulang pembuatan setoran, gunakan ULID clientRequestId yang sama. Pertahankan clientEventId anotasi. Tunggu hasil simpan draf sebelum finalisasi dan teruskan lockVersion terbaru sebagai expectedRevision.
- Peta Hafalan 30 juz sudah ada di `today_board.rows[].juzMap` dan `students_list.items[].juzMap`; tidak perlu memanggil `student_progress` per santri untuk daftar. Jumlah ayat per baris kurikulum ada di `ProgramVersion.rangeAyahCounts`.
- Ambil halaman berikutnya dengan cursor dari nextCursor sampai null. Gunakan groupIds pada student_update untuk mengubah keanggotaan.
- Cetak rekap wali melalui window.print(). Penyalinan teks ke WhatsApp memerlukan tindakan guru.
- Pilih berkas lewat `pick_save_path('backup' | 'csv' | 'xlsx' | 'pdf', namaBawaan)` dan `pick_open_path('backup')` dari client.ts (plugin dialog Tauri; izin `dialog:allow-save` dan `dialog:allow-open`). Keduanya mengembalikan jalur absolut atau `null` bila guru membatalkan, dan `pick_save_path` menambahkan ekstensi yang hilang. Kegagalan membuka dialog dilempar sebagai `ApiError` berkode `io`. Jangan simpan kata sandi. Tampilkan jumlah data saat ini dan masuk, minta guru mengetik GANTI DATA lalu kirim stagingId dan kata sandi. Setelah berhasil, muat ulang seluruh data.
- Uji klien dengan `node --experimental-strip-types src/api/client.test.mjs` dari desktop (diuji dengan Node 22.23.4). Simulasi IPC memeriksa nama dan argumen terhadap registrasi Rust serta penanganan error. Jalankan juga `npm run check`.
