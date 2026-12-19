-- Skema SQLite Mutaba'ah Tahfidz (desktop) — versi 1
--
-- Sumber kebenaran untuk Codex. Pecah menjadi migrasi berurutan di
-- desktop/core/src/db/migrations/ (0002_reference.sql, 0003_master.sql, ...).
-- Migrasi 0001_app_meta.sql sudah ada dan tidak boleh diubah.
--
-- Konvensi (lihat docs/desktop/DATABASE.md):
--   * id            TEXT ULID (26 karakter, huruf besar Crockford), dibuat di Rust.
--   * waktu         TEXT ISO-8601 UTC "YYYY-MM-DDTHH:MM:SS.sssZ"; tanggal saja "YYYY-MM-DD" (zona Asia/Jakarta).
--   * desimal       TEXT berisi angka desimal kanonik ("85", "12.5"); dihitung dengan rust_decimal, jangan REAL.
--   * boolean       INTEGER 0/1 dengan CHECK.
--   * semua tabel   STRICT; FK memakai ON DELETE RESTRICT (default SQLite = NO ACTION, setara).
--   * aplikasi satu pengguna: tidak ada tabel users/owner_id.

------------------------------------------------------------------------------
-- 1. Pengaturan dan audit
------------------------------------------------------------------------------

CREATE TABLE settings (
    key        TEXT PRIMARY KEY NOT NULL,
    value      TEXT NOT NULL,              -- JSON
    updated_at TEXT NOT NULL
) STRICT;
-- Kunci yang dipakai: teacher_name, institution_name, timezone ("Asia/Jakarta"),
-- default_activity_type_id, default_rubric_id, week_starts_on ("monday"),
-- report_footer, onboarding_completed.

CREATE TABLE audit_events (
    id            TEXT PRIMARY KEY NOT NULL,
    entity_type   TEXT NOT NULL,           -- assessment_record, recitation_log, backup, ...
    entity_id     TEXT NOT NULL,
    action        TEXT NOT NULL,           -- finalized, revised, voided, restored, ...
    safe_metadata TEXT NOT NULL DEFAULT '{}', -- JSON tanpa data pribadi
    created_at    TEXT NOT NULL
) STRICT;
CREATE INDEX audit_events_entity ON audit_events (entity_type, entity_id, created_at);

------------------------------------------------------------------------------
-- 2. Referensi Al-Qur'an (diimpor dari Tanzil, read-only setelah aktif)
------------------------------------------------------------------------------

CREATE TABLE quran_datasets (
    id                TEXT PRIMARY KEY NOT NULL,
    source_name       TEXT NOT NULL,       -- "Tanzil Quran Text (Uthmani)"
    source_url        TEXT NOT NULL,
    version           TEXT NOT NULL,       -- "1.1"
    riwayah           TEXT NOT NULL,       -- "Hafs 'an 'Asim"
    license_metadata  TEXT NOT NULL,
    text_checksum     TEXT NOT NULL,       -- SHA-256 berkas teks
    metadata_checksum TEXT NOT NULL,       -- SHA-256 quran-data.xml
    validation_status TEXT NOT NULL CHECK (validation_status IN ('imported', 'validated', 'active', 'retired')),
    imported_at       TEXT NOT NULL,
    UNIQUE (text_checksum, metadata_checksum)
) STRICT;

CREATE TABLE surahs (
    id           TEXT PRIMARY KEY NOT NULL,
    dataset_id   TEXT NOT NULL REFERENCES quran_datasets (id),
    number       INTEGER NOT NULL CHECK (number BETWEEN 1 AND 114),
    name_arabic  TEXT NOT NULL,            -- dari metadata Tanzil
    name_latin   TEXT NOT NULL,            -- transliterasi metadata Tanzil (tname)
    name_local   TEXT NOT NULL,            -- terjemahan nama (ename) atau nama Indonesia
    revelation   TEXT NOT NULL CHECK (revelation IN ('meccan', 'medinan')),
    ayah_count   INTEGER NOT NULL CHECK (ayah_count > 0),
    UNIQUE (dataset_id, number)
) STRICT;

CREATE TABLE ayahs (
    id           TEXT PRIMARY KEY NOT NULL,
    dataset_id   TEXT NOT NULL REFERENCES quran_datasets (id),
    surah_id     TEXT NOT NULL REFERENCES surahs (id),
    number       INTEGER NOT NULL CHECK (number > 0),
    global_order INTEGER NOT NULL CHECK (global_order BETWEEN 1 AND 6236),
    juz_number   INTEGER NOT NULL CHECK (juz_number BETWEEN 1 AND 30),
    page_number  INTEGER NOT NULL CHECK (page_number BETWEEN 1 AND 604), -- halaman awal ayat menurut metadata Tanzil (Madinah)
    text_uthmani TEXT NOT NULL,            -- verbatim, tidak pernah diubah
    UNIQUE (surah_id, number),
    UNIQUE (dataset_id, global_order)
) STRICT;
CREATE INDEX ayahs_page ON ayahs (dataset_id, page_number);

CREATE TABLE juz_ranges (
    id            TEXT PRIMARY KEY NOT NULL,
    dataset_id    TEXT NOT NULL REFERENCES quran_datasets (id),
    juz_number    INTEGER NOT NULL CHECK (juz_number BETWEEN 1 AND 30),
    start_ayah_id TEXT NOT NULL REFERENCES ayahs (id),
    end_ayah_id   TEXT NOT NULL REFERENCES ayahs (id),
    UNIQUE (dataset_id, juz_number)
) STRICT;

CREATE TABLE mushaf_editions (
    id               TEXT PRIMARY KEY NOT NULL,
    dataset_id       TEXT NOT NULL REFERENCES quran_datasets (id),
    name             TEXT NOT NULL,        -- "Tampilan ayat adaptif (Tanzil Uthmani)"
    version          TEXT NOT NULL,
    status           TEXT NOT NULL CHECK (status IN ('imported', 'validated', 'active', 'retired')),
    checksum         TEXT NOT NULL,
    license_metadata TEXT NOT NULL,
    created_at       TEXT NOT NULL
) STRICT;

CREATE TABLE edition_words (
    id              TEXT PRIMARY KEY NOT NULL,
    edition_id      TEXT NOT NULL REFERENCES mushaf_editions (id),
    ayah_id         TEXT NOT NULL REFERENCES ayahs (id),
    position        INTEGER NOT NULL CHECK (position > 0),
    source_word_key TEXT NOT NULL,         -- "surah:ayah:position"
    text_or_glyph   TEXT NOT NULL,
    token_kind      TEXT NOT NULL CHECK (token_kind IN ('word', 'ayah_marker', 'decoration')),
    UNIQUE (edition_id, source_word_key),
    UNIQUE (edition_id, ayah_id, position)
) STRICT;

------------------------------------------------------------------------------
-- 3. Master data guru
------------------------------------------------------------------------------

CREATE TABLE students (
    id          TEXT PRIMARY KEY NOT NULL,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 1 AND 40),
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    gender      TEXT CHECK (gender IN ('male', 'female')),
    guardian_name  TEXT CHECK (length(guardian_name) <= 160),
    guardian_phone TEXT CHECK (length(guardian_phone) <= 40),  -- untuk teks WhatsApp; tidak ada kirim otomatis
    notes       TEXT,
    archived_at TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
) STRICT;
CREATE INDEX students_active_name ON students (archived_at, name);

CREATE TABLE study_groups (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    archived_at TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
) STRICT;

CREATE TABLE group_memberships (
    id         TEXT PRIMARY KEY NOT NULL,
    group_id   TEXT NOT NULL REFERENCES study_groups (id),
    student_id TEXT NOT NULL REFERENCES students (id),
    joined_at  TEXT NOT NULL,
    left_at    TEXT,
    CHECK (left_at IS NULL OR left_at >= joined_at)
) STRICT;
-- Satu keanggotaan aktif per pasangan (pengganti kolom active_student_id MySQL).
CREATE UNIQUE INDEX group_memberships_one_active ON group_memberships (group_id, student_id) WHERE left_at IS NULL;
CREATE INDEX group_memberships_student ON group_memberships (student_id, left_at);

CREATE TABLE activity_types (
    id                     TEXT PRIMARY KEY NOT NULL,
    name                   TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    counts_toward_progress INTEGER NOT NULL CHECK (counts_toward_progress IN (0, 1)),
    archived_at            TEXT,
    created_at             TEXT NOT NULL,
    updated_at             TEXT NOT NULL
) STRICT;

-- Label kelancaran setoran harian (CAP-09), dikonfigurasi guru. Contoh awal: Lancar, Cukup, Perlu diulang.
CREATE TABLE fluency_levels (
    id            TEXT PRIMARY KEY NOT NULL,
    name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    needs_repeat  INTEGER NOT NULL DEFAULT 0 CHECK (needs_repeat IN (0, 1)), -- setoran dengan label ini tidak menambah hafalan unik
    sort_order    INTEGER NOT NULL,
    archived_at   TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX fluency_levels_order ON fluency_levels (sort_order) WHERE archived_at IS NULL;

------------------------------------------------------------------------------
-- 4. Program hafalan berversi
------------------------------------------------------------------------------

CREATE TABLE programs (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    archived_at TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
) STRICT;

CREATE TABLE program_versions (
    id            TEXT PRIMARY KEY NOT NULL,
    program_id    TEXT NOT NULL REFERENCES programs (id),
    version       INTEGER NOT NULL CHECK (version > 0),
    dataset_id    TEXT NOT NULL REFERENCES quran_datasets (id),
    name_snapshot TEXT NOT NULL,
    description   TEXT,
    start_date    TEXT,
    target_date   TEXT,
    status        TEXT NOT NULL CHECK (status IN ('draft', 'published', 'retired')),
    published_at  TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    UNIQUE (program_id, version),
    CHECK ((status = 'draft') = (published_at IS NULL))
) STRICT;
CREATE UNIQUE INDEX program_versions_one_draft ON program_versions (program_id) WHERE status = 'draft';

CREATE TABLE program_ranges (
    id                 TEXT PRIMARY KEY NOT NULL,
    program_version_id TEXT NOT NULL REFERENCES program_versions (id),
    start_ayah_id      TEXT NOT NULL REFERENCES ayahs (id),
    end_ayah_id        TEXT NOT NULL REFERENCES ayahs (id),
    sort_order         INTEGER NOT NULL,
    UNIQUE (program_version_id, sort_order)
) STRICT;

CREATE TABLE enrollments (
    id                     TEXT PRIMARY KEY NOT NULL,
    student_id             TEXT NOT NULL REFERENCES students (id),
    program_id             TEXT NOT NULL REFERENCES programs (id),
    program_version_id     TEXT NOT NULL REFERENCES program_versions (id),
    previous_enrollment_id TEXT REFERENCES enrollments (id),
    started_at             TEXT NOT NULL,
    ended_at               TEXT
) STRICT;
CREATE UNIQUE INDEX enrollments_one_active ON enrollments (program_id, student_id) WHERE ended_at IS NULL;
CREATE INDEX enrollments_student ON enrollments (student_id, ended_at);

------------------------------------------------------------------------------
-- 5. Rubrik berversi
------------------------------------------------------------------------------

CREATE TABLE rubrics (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    archived_at TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
) STRICT;

CREATE TABLE rubric_versions (
    id                  TEXT PRIMARY KEY NOT NULL,
    rubric_id           TEXT NOT NULL REFERENCES rubrics (id),
    version             INTEGER NOT NULL CHECK (version > 0),
    name_snapshot       TEXT NOT NULL,
    status              TEXT NOT NULL CHECK (status IN ('draft', 'published', 'retired')),
    pass_threshold      TEXT NOT NULL,     -- desimal 0–100
    calculation_version INTEGER NOT NULL DEFAULT 1,
    published_at        TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    UNIQUE (rubric_id, version)
) STRICT;
CREATE UNIQUE INDEX rubric_versions_one_draft ON rubric_versions (rubric_id) WHERE status = 'draft';

CREATE TABLE criteria (
    id                  TEXT PRIMARY KEY NOT NULL,
    rubric_version_id   TEXT NOT NULL REFERENCES rubric_versions (id),
    name                TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    description         TEXT,
    method              TEXT NOT NULL CHECK (method IN ('direct', 'deduction')),
    min_score           TEXT NOT NULL,
    max_score           TEXT NOT NULL,
    weight              TEXT NOT NULL,
    min_pass_normalized TEXT,
    sort_order          INTEGER NOT NULL,
    UNIQUE (rubric_version_id, sort_order)
) STRICT;

CREATE TABLE mistake_rules (
    id               TEXT PRIMARY KEY NOT NULL,
    criterion_id     TEXT NOT NULL REFERENCES criteria (id),
    name             TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    severity_label   TEXT CHECK (length(severity_label) <= 80),
    deduction_points TEXT NOT NULL,
    sort_order       INTEGER NOT NULL,
    UNIQUE (criterion_id, sort_order)
) STRICT;

CREATE TABLE grade_bands (
    id                TEXT PRIMARY KEY NOT NULL,
    rubric_version_id TEXT NOT NULL REFERENCES rubric_versions (id),
    label             TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 160),
    lower_bound       TEXT NOT NULL,
    upper_bound       TEXT NOT NULL,
    sort_order        INTEGER NOT NULL,
    UNIQUE (rubric_version_id, sort_order)
) STRICT;

-- Versi terbit immutable: tolak UPDATE/DELETE pada anak rubrik yang sudah terbit.
CREATE TRIGGER criteria_immutable_update BEFORE UPDATE ON criteria
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;
CREATE TRIGGER criteria_immutable_delete BEFORE DELETE ON criteria
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;
-- Codex: buat trigger setara untuk mistake_rules, grade_bands, dan program_ranges (via program_versions.status).

------------------------------------------------------------------------------
-- 6. Penilaian (sesi ujian hafalan) dan revisi
------------------------------------------------------------------------------

CREATE TABLE assessment_records (
    id               TEXT PRIMARY KEY NOT NULL,
    student_id       TEXT NOT NULL REFERENCES students (id),
    current_final_id TEXT REFERENCES assessments (id) DEFERRABLE INITIALLY DEFERRED,
    voided_at        TEXT,
    void_reason      TEXT,
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL,
    CHECK ((voided_at IS NULL) = (void_reason IS NULL))
) STRICT;
CREATE INDEX assessment_records_student ON assessment_records (student_id);

CREATE TABLE assessments (
    id                              TEXT PRIMARY KEY NOT NULL,
    record_id                       TEXT NOT NULL REFERENCES assessment_records (id),
    revision_number                 INTEGER NOT NULL CHECK (revision_number > 0),
    previous_assessment_id          TEXT REFERENCES assessments (id),
    enrollment_id                   TEXT REFERENCES enrollments (id),
    activity_type_id                TEXT NOT NULL REFERENCES activity_types (id),
    activity_name_snapshot          TEXT NOT NULL,
    counts_toward_progress_snapshot INTEGER NOT NULL CHECK (counts_toward_progress_snapshot IN (0, 1)),
    rubric_version_id               TEXT NOT NULL REFERENCES rubric_versions (id),
    edition_id                      TEXT NOT NULL REFERENCES mushaf_editions (id),
    status                          TEXT NOT NULL CHECK (status IN ('draft', 'final', 'superseded', 'cancelled')),
    assessed_at                     TEXT NOT NULL,
    lock_version                    INTEGER NOT NULL DEFAULT 0,  -- optimistic lock autosave
    last_ayah_id                    TEXT REFERENCES ayahs (id),
    notes                           TEXT,
    revision_reason                 TEXT,
    final_score                     TEXT,  -- desimal 8 digit, belum dibulatkan
    display_score                   TEXT,  -- "86.00"
    passed                          INTEGER CHECK (passed IN (0, 1)),
    grade_label_snapshot            TEXT,
    finalized_at                    TEXT,
    created_at                      TEXT NOT NULL,
    updated_at                      TEXT NOT NULL,
    UNIQUE (record_id, revision_number),
    CHECK ((status IN ('final', 'superseded')) = (finalized_at IS NOT NULL)),
    CHECK (revision_number = 1 OR (previous_assessment_id IS NOT NULL AND revision_reason IS NOT NULL))
) STRICT;
-- Paling banyak satu draf per record.
CREATE UNIQUE INDEX assessments_one_draft ON assessments (record_id) WHERE status = 'draft';
CREATE INDEX assessments_record_status ON assessments (record_id, status, assessed_at);

CREATE TABLE assessment_ranges (
    id            TEXT PRIMARY KEY NOT NULL,
    assessment_id TEXT NOT NULL REFERENCES assessments (id),
    kind          TEXT NOT NULL CHECK (kind IN ('planned', 'actual')),
    start_ayah_id TEXT NOT NULL REFERENCES ayahs (id),
    end_ayah_id   TEXT NOT NULL REFERENCES ayahs (id),
    sort_order    INTEGER NOT NULL,
    UNIQUE (assessment_id, kind, sort_order)
) STRICT;

CREATE TABLE criterion_scores (
    id               TEXT PRIMARY KEY NOT NULL,
    assessment_id    TEXT NOT NULL REFERENCES assessments (id),
    criterion_id     TEXT NOT NULL REFERENCES criteria (id),
    direct_input     TEXT,
    computed_raw     TEXT,
    override_raw     TEXT,
    override_reason  TEXT,
    normalized_score TEXT,
    weighted_score   TEXT,
    UNIQUE (assessment_id, criterion_id),
    CHECK ((override_raw IS NULL) = (override_reason IS NULL))
) STRICT;

CREATE TABLE annotations (
    id              TEXT PRIMARY KEY NOT NULL,
    assessment_id   TEXT NOT NULL REFERENCES assessments (id),
    client_event_id TEXT NOT NULL CHECK (length(client_event_id) BETWEEN 1 AND 64),
    ayah_id         TEXT NOT NULL REFERENCES ayahs (id),
    edition_word_id TEXT REFERENCES edition_words (id),
    kind            TEXT NOT NULL CHECK (kind IN ('note', 'penalty')),
    mistake_rule_id TEXT REFERENCES mistake_rules (id),
    note            TEXT CHECK (length(note) <= 4000),
    retracted_at    TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    UNIQUE (assessment_id, client_event_id),
    CHECK ((kind = 'penalty') = (mistake_rule_id IS NOT NULL))
) STRICT;
CREATE INDEX annotations_assessment ON annotations (assessment_id, retracted_at);
CREATE INDEX annotations_ayah_rule ON annotations (ayah_id, mistake_rule_id);

------------------------------------------------------------------------------
-- 7. Mutaba'ah harian (CAP-09, baru)
------------------------------------------------------------------------------

-- Satu baris = satu setoran satu santri pada satu tanggal untuk satu rentang ayat.
CREATE TABLE recitation_logs (
    id               TEXT PRIMARY KEY NOT NULL,
    student_id       TEXT NOT NULL REFERENCES students (id),
    enrollment_id    TEXT REFERENCES enrollments (id),
    kind             TEXT NOT NULL CHECK (kind IN ('ziyadah', 'murajaah', 'tasmi')),
    logged_on        TEXT NOT NULL,        -- tanggal lokal "YYYY-MM-DD"
    start_ayah_id    TEXT NOT NULL REFERENCES ayahs (id),
    end_ayah_id      TEXT NOT NULL REFERENCES ayahs (id),
    ayah_count       INTEGER NOT NULL CHECK (ayah_count > 0),   -- disimpan saat tulis dari global_order
    page_count       TEXT NOT NULL,        -- desimal; lihat DATABASE.md "Satuan halaman"
    fluency_level_id TEXT REFERENCES fluency_levels (id),
    fluency_name_snapshot TEXT,
    needs_repeat_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (needs_repeat_snapshot IN (0, 1)),
    mistake_count    INTEGER CHECK (mistake_count >= 0),        -- hitungan cepat opsional, bukan anotasi
    notes            TEXT CHECK (length(notes) <= 2000),
    assessment_record_id TEXT REFERENCES assessment_records (id), -- tautan opsional ke sesi penilaian
    voided_at        TEXT,
    void_reason      TEXT,
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL,
    CHECK ((voided_at IS NULL) = (void_reason IS NULL))
) STRICT;
CREATE INDEX recitation_logs_student_day ON recitation_logs (student_id, logged_on);
CREATE INDEX recitation_logs_day ON recitation_logs (logged_on, voided_at);

-- Target per santri. Target berlaku dari effective_from sampai effective_to (eksklusif) atau seterusnya.
CREATE TABLE recitation_targets (
    id             TEXT PRIMARY KEY NOT NULL,
    student_id     TEXT NOT NULL REFERENCES students (id),
    kind           TEXT NOT NULL CHECK (kind IN ('ziyadah', 'murajaah')),
    unit           TEXT NOT NULL CHECK (unit IN ('ayah', 'page')),
    amount         TEXT NOT NULL,          -- desimal > 0
    period         TEXT NOT NULL CHECK (period IN ('day', 'week')),
    effective_from TEXT NOT NULL,          -- "YYYY-MM-DD"
    effective_to   TEXT,
    created_at     TEXT NOT NULL,
    CHECK (effective_to IS NULL OR effective_to > effective_from)
) STRICT;
CREATE UNIQUE INDEX recitation_targets_one_open ON recitation_targets (student_id, kind) WHERE effective_to IS NULL;

-- Hari tanpa halaqah (libur) agar streak dan "belum setor" tidak salah hitung.
CREATE TABLE off_days (
    day        TEXT PRIMARY KEY NOT NULL,  -- "YYYY-MM-DD"
    label      TEXT,
    created_at TEXT NOT NULL
) STRICT;
CREATE TABLE weekly_off_days (
    weekday INTEGER PRIMARY KEY NOT NULL CHECK (weekday BETWEEN 1 AND 7) -- ISO: 1 Senin … 7 Ahad
) STRICT;

------------------------------------------------------------------------------
-- 8. Backup
------------------------------------------------------------------------------

CREATE TABLE backup_runs (
    id                    TEXT PRIMARY KEY NOT NULL,
    operation             TEXT NOT NULL CHECK (operation IN ('backup', 'restore', 'auto')),
    status                TEXT NOT NULL CHECK (status IN ('running', 'ready', 'staged', 'complete', 'failed', 'expired')),
    file_path             TEXT,            -- lokasi arsip di disk pengguna
    manifest              TEXT,            -- JSON
    checksum              TEXT,
    started_at            TEXT NOT NULL,
    completed_at          TEXT,
    error_code            TEXT,
    pre_restore_backup_id TEXT REFERENCES backup_runs (id)
) STRICT;
CREATE INDEX backup_runs_started ON backup_runs (operation, started_at);

-- Migrasi 0008: indeks untuk setiap kolom foreign key anak.
-- Index every foreign key child column. Without them SQLite scans the child
-- table on each parent change, which made restore quadratic (12k assessments: 5 s).
-- Guarded by tests/schema.rs::every_foreign_key_column_is_indexed.
CREATE INDEX IF NOT EXISTS juz_ranges_fk_end_ayah_id ON juz_ranges (end_ayah_id);
CREATE INDEX IF NOT EXISTS juz_ranges_fk_start_ayah_id ON juz_ranges (start_ayah_id);
CREATE INDEX IF NOT EXISTS mushaf_editions_fk_dataset_id ON mushaf_editions (dataset_id);
CREATE INDEX IF NOT EXISTS edition_words_fk_ayah_id ON edition_words (ayah_id);
CREATE INDEX IF NOT EXISTS program_versions_fk_dataset_id ON program_versions (dataset_id);
CREATE INDEX IF NOT EXISTS program_ranges_fk_end_ayah_id ON program_ranges (end_ayah_id);
CREATE INDEX IF NOT EXISTS program_ranges_fk_start_ayah_id ON program_ranges (start_ayah_id);
CREATE INDEX IF NOT EXISTS enrollments_fk_previous_enrollment_id ON enrollments (previous_enrollment_id);
CREATE INDEX IF NOT EXISTS enrollments_fk_program_version_id ON enrollments (program_version_id);
CREATE INDEX IF NOT EXISTS assessment_records_fk_current_final_id ON assessment_records (current_final_id);
CREATE INDEX IF NOT EXISTS assessments_fk_last_ayah_id ON assessments (last_ayah_id);
CREATE INDEX IF NOT EXISTS assessments_fk_edition_id ON assessments (edition_id);
CREATE INDEX IF NOT EXISTS assessments_fk_rubric_version_id ON assessments (rubric_version_id);
CREATE INDEX IF NOT EXISTS assessments_fk_activity_type_id ON assessments (activity_type_id);
CREATE INDEX IF NOT EXISTS assessments_fk_enrollment_id ON assessments (enrollment_id);
CREATE INDEX IF NOT EXISTS assessments_fk_previous_assessment_id ON assessments (previous_assessment_id);
CREATE INDEX IF NOT EXISTS assessment_ranges_fk_end_ayah_id ON assessment_ranges (end_ayah_id);
CREATE INDEX IF NOT EXISTS assessment_ranges_fk_start_ayah_id ON assessment_ranges (start_ayah_id);
CREATE INDEX IF NOT EXISTS criterion_scores_fk_criterion_id ON criterion_scores (criterion_id);
CREATE INDEX IF NOT EXISTS annotations_fk_mistake_rule_id ON annotations (mistake_rule_id);
CREATE INDEX IF NOT EXISTS annotations_fk_edition_word_id ON annotations (edition_word_id);
CREATE INDEX IF NOT EXISTS recitation_logs_fk_assessment_record_id ON recitation_logs (assessment_record_id);
CREATE INDEX IF NOT EXISTS recitation_logs_fk_fluency_level_id ON recitation_logs (fluency_level_id);
CREATE INDEX IF NOT EXISTS recitation_logs_fk_end_ayah_id ON recitation_logs (end_ayah_id);
CREATE INDEX IF NOT EXISTS recitation_logs_fk_start_ayah_id ON recitation_logs (start_ayah_id);
CREATE INDEX IF NOT EXISTS recitation_logs_fk_enrollment_id ON recitation_logs (enrollment_id);
CREATE INDEX IF NOT EXISTS backup_runs_fk_pre_restore_backup_id ON backup_runs (pre_restore_backup_id);
