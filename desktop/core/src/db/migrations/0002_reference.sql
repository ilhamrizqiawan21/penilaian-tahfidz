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

CREATE TRIGGER audit_events_no_update BEFORE UPDATE ON audit_events
BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;

CREATE TRIGGER audit_events_no_delete BEFORE DELETE ON audit_events
BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
