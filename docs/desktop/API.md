# Kontrak API — Command Tauri

Versi 1 · 19 Desember 2026 · Pelaksana backend: Codex. Pemakai: frontend (Gemini).

Kontrak ini mengikat kedua sisi. Perubahan nama, field, atau error **wajib** diperbarui di dokumen ini dan di `desktop/src/api/types.ts` dalam commit yang sama.

## Aturan umum

- Frontend mengimpor fungsi bernama sama dengan command dari `desktop/src/api/client.ts`. Klien membungkus objek menjadi **satu argumen bernama `input`** atau memanggil command tanpa argumen.
- JSON memakai **camelCase** di kedua arah. Di Rust gunakan DTO dengan `#[serde(rename_all = "camelCase")]`. Struct domain di `core` (mis. `scoring::ScoreResult`) dipetakan ke DTO, bukan diserialisasi langsung.
- Tanggal kalender `"YYYY-MM-DD"`, waktu ISO-8601 UTC. Desimal dikirim sebagai **string** (`"86.00"`, `"1.5"`), tidak pernah sebagai `number`.
- Ayat dirujuk dengan **`AyahKey`** berupa string `"surah:ayah"` (`"2:255"`). Backend menerjemahkannya ke `ayahs.id` pada dataset aktif. ID internal ayat tidak pernah dikirim ke frontend.
- Daftar panjang memakai `Page<T> = { items: T[]; nextCursor: string | null }`, dengan `limit` default 50 dan maksimum 200.
- Teks error dari Rust berbahasa Indonesia dan aman ditampilkan. Klien menerjemahkannya lewat `translateMessage` (`src/i18n`) bila bahasa aplikasi Melayu; kalimat baru wajib ditambahkan ke `src/i18n/ms/backend.ts`.

### Error

Command yang gagal me-reject Promise dengan objek ini (serialisasi `AppError`):

```ts
type ApiErrorBody = {
  code: 'validation' | 'not_found' | 'conflict' | 'invalid_state' | 'quran_not_ready' | 'io' | 'internal';
  message: string;                    // ringkasan untuk toast/banner
  fields?: Record<string, string>;    // hanya untuk 'validation'; kunci jalur field, mis. "direct.<criterionId>", "ranges.0.end"
  current?: unknown;                  // hanya untuk 'conflict': salinan terbaru dari server (lihat SaveDraft)
};
```

| code | Kapan | Perlakuan UI |
|---|---|---|
| `validation` | Input tidak sah | Tampilkan di samping field |
| `not_found` | ID tidak ada atau terarsip saat tidak boleh | Kembali ke daftar |
| `conflict` | `expectedRevision` basi | Tawarkan muat ulang tanpa membuang isian lokal |
| `invalid_state` | Mengubah versi terbit, mengedit santri terarsip, final dua kali | Banner informasi |
| `quran_not_ready` | Impor Al-Qur'an belum/gagal | Layar setup |
| `io` | Gagal baca/tulis berkas (backup, CSV) | Banner dengan pesan |
| `internal` | Bug; detail hanya di log | Banner umum + sarankan backup |

`ApiError` di `client.ts` menyimpan `command`, `code`, `message`, `fields`, dan `current`.

### Idempotensi

Tidak ada `mutation_id`. Penggandaan dicegah oleh:
- `expectedRevision` pada `assessment_save_draft` dan `assessment_finalize` (bandingkan `lock_version`);
- `clientEventId` unik per anotasi;
- `clientRequestId` (ULID dari frontend) pada `recitation_log_create`: bila ID yang sama sudah tersimpan, kembalikan baris yang ada.

## Tipe bersama

```ts
type AyahKey = string;               // "2:255"
type DateString = string;            // "2025-12-19"
type Timestamp = string;             // ISO-8601 UTC
type Decimal = string;
type Page<T> = { items: T[]; nextCursor: string | null };

type AyahRange = { start: AyahKey; end: AyahKey };      // inklusif, boleh lintas surah
type RangeSummary = {
  label: string;               // "Al-Baqarah 1–5" atau "Al-Baqarah 250 – Ali 'Imran 10"
  ayahCount: number;
  pageCount: Decimal;          // perkiraan, tampilkan dengan "≈"
  pages: { from: number; to: number };
  juz: number[];
};

type SurahInfo = { number: number; nameArabic: string; nameLatin: string; nameLocal: string; ayahCount: number; revelation: 'meccan' | 'medinan' };
type JuzInfo = { number: number; start: AyahKey; end: AyahKey; ayahCount: number };
type Word = { id: string; position: number; text: string };
type Ayah = { key: AyahKey; surah: number; number: number; juz: number; page: number; text: string; words: Word[] };
```

## 1. Sistem dan pengaturan

| Command | Input | Output |
|---|---|---|
| `app_info` | — | `{ appName, version, schemaVersion: number, dataPath }` (sudah ada) |
| `setup_status` | — | `{ quran: 'ready' \| 'importing' \| 'failed'; quranError: string \| null; onboardingCompleted: boolean }` |
| `settings_get` | — | `Settings` |
| `settings_update` | `Partial<Settings>` | `Settings` |
| `calendar_get` | `{ month: "YYYY-MM" }` | `{ offDays: { day: DateString; label: string \| null }[]; weeklyOffDays: number[] }` |
| `off_day_set` | `{ day, label? }` | `void` |
| `off_day_remove` | `{ day }` | `void` |
| `weekly_off_days_set` | `{ weekdays: number[] }` (ISO 1–7) | `void` |
| `audit_events_list` | `{ category?: 'recitation' \| 'assessment' \| 'student' \| 'backup' \| 'settings'; query?; cursor?; limit? }` | `Page<{ id; at: Timestamp; category; summary: string; subject: string \| null; reason: string \| null }>`. `subject` nama santri, halaqah, atau pengaturan yang diubah (ikut dicari oleh `query`). `summary` kalimat jadi menurut `Settings.language`, dibuat Rust (layar 16) |

```ts
type Settings = {
  language: 'id' | 'ms';                        // layar, rekap, ekspor; default "id"
  teacherName: string; institutionName: string; timezone: string;   // default "Asia/Jakarta"
  weekStartsOn: 'monday' | 'saturday' | 'sunday';
  defaultActivityTypeId: string | null; defaultRubricId: string | null;
  reportFooter: string; onboardingCompleted: boolean;
  theme: 'light' | 'dark' | 'system';          // tambahan mockup v1
  quranFontSize: number;                        // 22–40, default 28
  backupReminderDays: 3 | 7 | null;             // null = tidak mengingatkan
};
```

## 2. Al-Qur'an

| Command | Input | Output |
|---|---|---|
| `quran_surahs` | — | `SurahInfo[]` (114) |
| `quran_juz` | — | `JuzInfo[]` (30) |
| `quran_page` | `{ page: number }` (1–604) | `{ page; ayahs: Ayah[]; surahsStarting: number[] }` |
| `quran_ayahs` | `{ range: AyahRange }` | `Ayah[]` (maks. 300 ayat; lebih → `validation`, pecah dengan `splitAyahRange`) |
| `quran_range_summary` | `{ ranges: AyahRange[] }` | `RangeSummary & { union: AyahRange[] }` |
| `quran_attribution` | — | `{ text: string; url: string }` |

`quran_range_summary` dipakai pratinjau formulir setoran dan program; validasinya sama dengan saat menyimpan.

## 3. Santri, kelompok, kegiatan, kelancaran

```ts
type Student = {
  id: string; code: string; name: string; gender: 'male' | 'female' | null;
  guardianName: string | null; guardianPhone: string | null; notes: string | null;
  archived: boolean; groups: { id: string; name: string }[];
};
type StudentInput = Omit<Student, 'id' | 'archived' | 'groups'> & { groupIds: string[] };
```

| Command | Input | Output |
|---|---|---|
| `students_list` | `{ query?; groupId?; includeArchived?; cursor?; limit? }` | `Page<Student & { juzMap: JuzStatus[] }>` (`StudentListItem`; `juzMap` 30 elemen, `[]` bila Al-Qur'an belum siap) |
| `student_get` | `{ id }` | `Student & { enrollments: Enrollment[]; targets: RecitationTarget[] }` |
| `student_create` | `StudentInput` | `Student` (`code` unik → `validation.code`) |
| `student_update` | `{ id } & StudentInput` | `Student` (terarsip → `invalid_state`) |
| `student_archive` / `student_restore` | `{ id }` | `Student` (arsip mengakhiri keanggotaan kelompok) |
| `groups_list` | `{ includeArchived? }` | `{ id; name; memberCount; archived }[]` |
| `group_create` / `group_update` | `{ id?; name }` | grup |
| `group_archive` | `{ id }` | grup |
| `group_restore` | `{ id }` | grup. Anggota lama tidak ikut kembali; ditolak bila nama sudah dipakai halaqah aktif |
| `activity_types_list` | `{ includeArchived? }` | `{ id; name; countsTowardProgress; archived }[]` |
| `activity_type_create` / `_update` / `_archive` | sesuai field | baris |
| `fluency_levels_list` | — | `{ id; name; needsRepeat; sortOrder; archived }[]` |
| `fluency_level_create` / `_update` / `_archive` | sesuai field | baris |
| `fluency_levels_reorder` | `{ ids: string[] }` | daftar |

## 4. Mutaba'ah harian (CAP-09, baru)

```ts
type RecitationKind = 'ziyadah' | 'murajaah' | 'tasmi';
type RecitationLog = {
  id: string; studentId: string; kind: RecitationKind; loggedOn: DateString;
  range: AyahRange; summary: RangeSummary;
  fluency: { id: string; name: string; needsRepeat: boolean } | null;
  mistakeCount: number | null; notes: string | null;
  assessmentRecordId: string | null; voided: boolean; voidReason: string | null;
  createdAt: Timestamp;
};
type RecitationLogInput = {
  clientRequestId: string; studentId: string; kind: RecitationKind; loggedOn: DateString;
  range: AyahRange; fluencyLevelId: string | null; mistakeCount: number | null; notes: string | null;
  enrollmentId?: string | null; assessmentRecordId?: string | null;
};
type RecitationTarget = {
  id: string; kind: 'ziyadah' | 'murajaah'; unit: 'ayah' | 'page'; amount: Decimal;
  period: 'day' | 'week'; effectiveFrom: DateString; effectiveTo: DateString | null;
};
type TargetProgress = { target: RecitationTarget; achieved: Decimal; percent: number; met: boolean };
```

| Command | Input | Output |
|---|---|---|
| `today_board` | `{ date?: DateString; groupId?: string }` | `TodayBoard` |
| `recitation_next_start` | `{ studentId; kind }` | `{ start: AyahKey \| null; reason: string }`. Ziyadah: ayat setelah akhir ziyadah sah terakhir. Murajaah: awal siklus berikutnya. `null` bila belum ada riwayat |
| `recitation_log_create` | `RecitationLogInput` | `RecitationLog` |
| `recitation_log_update` | `{ id } & Omit<RecitationLogInput, 'clientRequestId' \| 'studentId'>` | `RecitationLog` (tercatat di audit) |
| `recitation_log_void` | `{ id; reason }` | `RecitationLog` |
| `recitation_logs_list` | `{ studentId?; from?; to?; kind?; includeVoided?; cursor?; limit? }` | `Page<RecitationLog>` (terbaru dulu) |
| `recitation_target_set` | `{ studentId } & Omit<RecitationTarget, 'id' \| 'effectiveTo'>` | `RecitationTarget` (menutup target terbuka sejenis pada `effectiveFrom`) |
| `recitation_target_end` | `{ id; effectiveTo }` | `RecitationTarget` |
| `student_progress` | `{ studentId; weeks?: number }` (default 12) | `StudentProgress` |
| `guardian_report` | `{ studentId; from; to }` | `GuardianReport` |
| `halaqah_recap` | `{ groupId; from; to }` | `{ workingDays: number; rows: { studentId; name; ziyadahAyahs; targetAyahs: number \| null; murajaahPages: Decimal; daysLogged; needsRepeat }[] }` (layar 10; hari libur tidak dihitung; target pekanan diprorata menurut hari aktif pekan itu yang masuk periode dan masa berlaku target, lalu dibulatkan ke ayat terdekat) |
| `guardian_report_text` | `{ studentId; from; to }` | `{ text: string; phone: string \| null }`: teks siap tempel WhatsApp, tanpa kirim otomatis |

```ts
type TodayBoard = {
  date: DateString; isOffDay: boolean; offDayLabel: string | null;
  totals: { students: number; done: number; pending: number; ziyadahAyahs: number; murajaahPages: Decimal };
  rows: {
    student: Pick<Student, 'id' | 'code' | 'name'>;
    status: 'done' | 'pending' | 'repeat';     // repeat: ada setoran hari ini berlabel needsRepeat
    todayLogs: RecitationLog[];
    lastZiyadah: { range: AyahRange; label: string; loggedOn: DateString } | null;
    nextStart: AyahKey | null;
    targets: TargetProgress[];
    streak: number;
    juzMap: JuzStatus[];             // 30 elemen per tanggal board; [] bila Al-Qur'an belum siap
  }[];
};
type JuzStatus = { juz: number; percent: number; status: 'memorized' | 'partial' | 'none' };
type StudentProgress = {
  student: Student;
  uniqueAyahs: number; uniquePages: Decimal; juzMap: JuzStatus[];   // 30 elemen
  weekly: { weekStart: DateString; ziyadahAyahs: number; murajaahPages: Decimal; activeDays: number; offDays: number }[];
  streak: number; lastZiyadah: RecitationLog | null; lastMurajaah: RecitationLog | null;
  targets: TargetProgress[];
  assessments: { latest: AssessmentListItem[]; passedCount: number; total: number };
  repeatedMistakes: { ayah: AyahKey; label: string; events: number; sessions: number }[];  // dari penilaian
};
type GuardianReport = {
  student: Student; period: { from: DateString; to: DateString };
  teacherName: string; institutionName: string; footer: string;
  totals: { ziyadahAyahs: number; ziyadahPages: Decimal; murajaahPages: Decimal; activeDays: number; logDays: number };
  logs: RecitationLog[]; juzMap: JuzStatus[]; targets: TargetProgress[];
  assessments: AssessmentListItem[]; teacherNote: string | null;
};
```

## 5. Program hafalan

Port dari `ProgramController` dan `ProgramTargets`. Rentang dikirim sebagai `AyahRange[]`.

```ts
type ProgramVersion = {
  id: string; version: number; status: 'draft' | 'published' | 'retired';
  name: string; description: string | null; startDate: DateString | null; targetDate: DateString | null;
  ranges: AyahRange[];
  rangeAyahCounts: number[];     // jumlah ayat tiap baris ranges, urutan sama; [] bila ranges dikosongkan
  summary: RangeSummary; publishedAt: Timestamp | null;
};
type Program = { id: string; name: string; archived: boolean; versions: ProgramVersion[]; activeEnrollments: number };
type Enrollment = { id: string; programId: string; programName: string; version: number; studentId: string; startedAt: Timestamp; endedAt: Timestamp | null };
```

| Command | Input | Output |
|---|---|---|
| `programs_list` | `{ includeArchived? }` | `Program[]` (tanpa ranges versi lama) |
| `program_get` | `{ id }` | `Program & { enrollments: (Enrollment & { studentName: string })[] }` |
| `program_create` | `{ name; description?; startDate?; targetDate?; ranges }` | `Program` (versi 1 draf) |
| `program_version_update` | `{ programId; versionId; name; description?; startDate?; targetDate?; ranges }` | `ProgramVersion` (bukan draf → `invalid_state`) |
| `program_version_publish` | `{ programId; versionId }` | `ProgramVersion` |
| `program_version_clone` | `{ programId; fromVersionId }` | `ProgramVersion` (draf baru) |
| `program_archive` | `{ id }` | `Program` |
| `program_enroll` | `{ programId; versionId; studentIds: string[] }` | `Enrollment[]` (santri yang sudah aktif → `validation`) |
| `enrollment_transfer` | `{ enrollmentId; toVersionId }` | `Enrollment` |
| `enrollment_end` | `{ enrollmentId }` | `Enrollment` |

Validasi publish sama dengan web: minimal satu rentang, `start <= end`, dataset aktif.

## 6. Rubrik

Port dari `RubricController`, `RubricVersions`, `ScoreCalculator` (sudah di `core::scoring`).

```ts
type MistakeRule = { id: string; name: string; severityLabel: string | null; deductionPoints: Decimal };
type Criterion = {
  id: string; name: string; description: string | null; method: 'direct' | 'deduction';
  minScore: Decimal; maxScore: Decimal; weight: Decimal /* data lama, tidak dihitung */; minPassNormalized: Decimal | null;
  rules: MistakeRule[];
};
type GradeBand = { id: string; label: string; lowerBound: Decimal; upperBound: Decimal };
type RubricVersion = {
  id: string; version: number; status: 'draft' | 'published' | 'retired'; name: string;
  passThreshold: Decimal; criteria: Criterion[]; bands: GradeBand[]; publishedAt: Timestamp | null;
};
type Rubric = { id: string; name: string; archived: boolean; versions: RubricVersion[] };
type RubricDraftInput = Omit<RubricVersion, 'id' | 'version' | 'status' | 'publishedAt'>;  // id anak boleh "new:<x>" untuk baris baru
```

| Command | Input | Output |
|---|---|---|
| `rubrics_list` | `{ includeArchived? }` | `{ id; name; archived; latestVersion: number; latestStatus; hasPublished: boolean }[]` |
| `rubric_get` | `{ id }` | `Rubric` |
| `rubric_create` | `{ name; preset?: 'blank' \| 'tahfidz_basic' }` | `Rubric` (versi 1 draf) |
| `rubric_version_update` | `{ rubricId; versionId; draft: RubricDraftInput }` | `RubricVersion` |
| `rubric_version_publish` | `{ rubricId; versionId }` | `RubricVersion` (validasi CAP-03: max > min, potongan > 0, band tanpa overlap dan menutup 0–100) |
| `rubric_version_clone` | `{ rubricId; fromVersionId }` | `RubricVersion` |
| `rubric_archive` | `{ id }` | `Rubric` |
| `rubric_preview` | `{ draft: RubricDraftInput; input: ScoreInputDto }` | `ScoreResultDto` (tidak menyimpan apa pun) |

Preset `tahfidz_basic` mengikuti preset yang ada di `resources/js/Pages/Rubrics/Index.tsx`. Di UI ditulis "Rubrik awal (dapat diubah)". Ini titik awal guru, bukan standar resmi; kata "contoh", "dummy", dan "sample" dilarang di UI.

## 7. Sesi penilaian

Port dari `AssessmentController` dan `AssessmentDrafts`. Perilaku konflik, anotasi di luar cakupan, dan revisi mengikuti `TODO_AUDIT.md` butir 6, 13, dan 15.

```ts
type ScoringEventDto = { id: string; kind: 'penalty'; criterionId: string; ruleId: string; active: boolean }
                     | { id: string; kind: 'note'; active: boolean };
type ScoreInputDto = { direct: Record<string, string>; overrides: Record<string, { raw: string; reason: string }>; events: ScoringEventDto[] };
type ScoreResultDto = {
  complete: boolean; unroundedScore: Decimal | null; displayScore: Decimal | null; passed: boolean | null; grade: string | null;
  criteria: { id: string; name: string; method: 'direct' | 'deduction'; computedRaw: Decimal | null; effectiveRaw: Decimal | null;
              normalized: Decimal | null; deductions: { eventId: string; ruleId: string; name: string; points: Decimal }[] }[];
};
type Annotation = {
  clientEventId: string; ayah: AyahKey; wordId: string | null; kind: 'note' | 'penalty';
  ruleId: string | null; note: string | null; active: boolean;
};
type AssessmentListItem = {
  recordId: string; assessmentId: string; student: Pick<Student, 'id' | 'name' | 'code'>;
  activityName: string; status: 'draft' | 'final' | 'superseded' | 'cancelled'; voided: boolean;
  assessedAt: Timestamp; actualLabel: string | null; displayScore: Decimal | null; passed: boolean | null; grade: string | null;
  currentFinalId: string | null; hasDraftRevision: boolean;
};
type AssessmentWork = {
  id: string; recordId: string; revision: number; lockVersion: number; status: 'draft';
  student: Student; activity: { id: string; name: string; countsTowardProgress: boolean };
  rubric: RubricVersion; edition: { id: string; name: string; attribution: string };
  planned: AyahRange[]; actual: AyahRange[]; lastAyah: AyahKey | null; notes: string | null;
  direct: Record<string, string>; overrides: Record<string, { raw: string; reason: string }>;
  annotations: Annotation[]; preview: ScoreResultDto;
  previousFinal: { assessmentId: string; displayScore: Decimal | null; passed: boolean | null } | null;
};
```

| Command | Input | Output |
|---|---|---|
| `assessments_list` | `{ studentId?; query?; status?; from?; to?; cursor?; limit? }` | `Page<AssessmentListItem>`. `query` mencari nama/kode santri dan nama kegiatan. Nilai final yang dibatalkan masuk `status: 'cancelled'`, bukan `'final'`. Tanpa `status`, revisi yang sudah digantikan atau dibatalkan tidak ikut |
| `assessment_create_draft` | `{ studentId; activityTypeId; rubricVersionId; enrollmentId?; planned: AyahRange[] }` | `{ id; recordId }` |
| `assessment_work` | `{ id }` | `AssessmentWork` (hanya draf; selain draf → `invalid_state`) |
| `assessment_save_draft` | `{ id; expectedRevision; actual; lastAyah; notes; direct; overrides; annotations: Annotation[] }` | `{ lockVersion; preview: ScoreResultDto }`. `conflict` membawa `current: AssessmentWork`. Anotasi aktif di luar `actual` → `validation` dengan `fields["annotations.<clientEventId>"]` |
| `assessment_finalize` | `{ id; expectedRevision }` | `AssessmentResult` |
| `assessment_cancel` | `{ id }` | `void` (hanya draf) |
| `assessment_get` | `{ id }` | `AssessmentResult` |
| `record_revise` | `{ recordId; reason }` | `{ id }` (draf revisi; final lama tetap current sampai revisi final) |
| `record_void` | `{ recordId; reason }` | `AssessmentListItem` |

```ts
type AssessmentResult = Omit<AssessmentWork, 'lockVersion' | 'status' | 'preview'> & {
  status: 'final' | 'superseded'; result: ScoreResultDto; finalizedAt: Timestamp;
  voided: boolean; voidReason: string | null; revisionReason: string | null;
};
```

## 8. Laporan

| Command | Input | Output |
|---|---|---|
| `reports_overview` | `ReportFilter` | `{ summary: { sessions; passed; murajaah; students }; rows: AssessmentListItem[] }` |
| `reports_student` | `{ studentId } & ReportFilter` | `StudentReport`, port dari `AssessmentReports::profile` |
| `reports_export_csv` | `ReportFilter & { path: string }` | `{ path; rows: number }`. Path dari dialog simpan (`@tauri-apps/plugin-dialog`) |
| `halaqah_recap_export` | `{ groupId; from; to; path: string; format?: 'xlsx' \| 'pdf' }` | `{ path; rows: number }`. Isi sama dengan `halaqah_recap`; `path` berakhiran `.xlsx` (Excel) atau `.pdf`. `format` hanya dipakai, dan wajib, bila `path` berupa dokumen Android |

```ts
type ReportFilter = { from?: DateString; to?: DateString; studentId?: string; programId?: string; activityTypeId?: string; rubricId?: string };
type ReportPosition = { surah: string; surahNumber: number; ayahNumber: number };
type StudentReport = {
  student: Student;
  summary: { sessions: number; murajaah: number; lastAyah: ReportPosition | null };
  progress: { id: string; programName: string; version: number; versionName: string; active: boolean;
    uniqueAyahs: number; targetAyahs: number; percent: Decimal; sessions: number }[];
  mistakes: (ReportPosition & { ruleName: string; eventCount: number; sessionCount: number })[];
  history: AssessmentListItem[];
};
```

Tanggal lokal bersifat inklusif. `rubricId` mencakup semua versi rubrik. Progres per pendaftaran memakai target versi tersebut dan hanya menghitung ayat unik dari sesi lulus yang diperhitungkan dalam progres. `reports_export_csv` menerima jalur absolut berakhiran `.csv` dan memakai nilai tampilan tersimpan.

Laporan rekap halaqah selalu A4. Kolom target hanya hadir bila ada santri bertarget; kertas tegak selama lebar kolom muat, selain itu mendatar (saat ini: 6 kolom tegak, 8 kolom mendatar). Kepala tabel berulang di tiap halaman.

Cetak dan PDF rekap wali memakai tampilan cetak di frontend (`window.print()`, pilih "Simpan sebagai PDF"). Tidak ada command PDF untuk rekap wali.

## 9. Backup dan pemulihan

Port dari `PrivateBackups`. Format arsip `.mtbackup`: XChaCha20-Poly1305, kunci Argon2id dari kata sandi minimal 12 karakter, manifest berisi versi skema dan aplikasi, checksum, jumlah baris per tabel, serta checksum dataset Al-Qur'an. Arsip **tidak** memuat tabel referensi Al-Qur'an (dibundel di aplikasi).

| Command | Input | Output |
|---|---|---|
| `backups_list` | — | `BackupRun[]` |
| `backup_create` | `{ password; path }` | `BackupRun` |
| `restore_preview` | `{ path; password }` | `{ stagingId; manifest; counts: Record<string, { current: number; incoming: number }> }`. Kata sandi salah atau arsip rusak → `validation`, data tidak berubah |
| `restore_confirm` | `{ stagingId; password; confirmation: 'GANTI DATA' }` | `BackupRun`. Membuat backup pra-restore di folder data lalu mengganti data dalam satu transaksi |

```ts
type BackupRun = { id: string; operation: 'backup' | 'restore' | 'auto'; status: string; filePath: string | null; startedAt: Timestamp; completedAt: Timestamp | null; errorCode: string | null };
type BackupManifest = { schemaVersion: number; appVersion: string; checksum: string; counts: Record<string, number>; sources: string[] };
type RestorePreview = { stagingId: string; manifest: BackupManifest; counts: Record<string, { current: number; incoming: number }> };
```

**Berkas di Android.** Pemilih berkas memberi alamat `content://`, bukan jalur. `backup_create`, `restore_preview`, `reports_export_csv`, dan `halaqah_recap_export` menerimanya: `documents.rs` memberi core berkas sementara di folder data, lalu plugin `DocumentsPlugin.kt` menyalin isinya dari atau ke dokumen. `path` dalam hasil dan riwayat berisi nama dokumen. Bila gagal, dokumen yang baru dibuat (0 byte) dihapus dan cadangan tidak tercatat; dokumen yang sudah berisi tidak dihapus. Salinan untuk pemulihan disimpan di `berkas-pulih/` dan dibuang setelah pemulihan selesai. Di desktop alamat `content://` ditolak dengan galat `validation`.

Pilih nama baru berakhiran `.mtbackup`. Format arsip versi 2 mengompres JSON dengan deflate sebelum enkripsi. Berkas terenkripsi maksimal 64 MiB dan JSON setelah dekompresi maksimal 512 MiB, kira-kira 180 ribu penilaian. Arsip yang melampaui batas ditolak dengan galat validasi `path` berpesan "Arsip melebihi batas ukuran cadangan." Pratinjau berlaku 30 menit dan konfirmasi membaca ulang berkas yang sama. Cadangan otomatis memakai kata sandi pemulihan. Riwayat audit digabung menurut ID dan riwayat operasi cadangan tetap lokal. Kolom `sources` berisi identitas sumber untuk pemeriksaan kompatibilitas.
