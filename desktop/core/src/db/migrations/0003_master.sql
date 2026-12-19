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
