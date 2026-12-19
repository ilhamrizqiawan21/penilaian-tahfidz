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
