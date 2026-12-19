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
