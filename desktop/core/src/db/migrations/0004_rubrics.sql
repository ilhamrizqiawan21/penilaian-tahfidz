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


CREATE TRIGGER program_versions_immutable_update BEFORE UPDATE ON program_versions
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'program_version_published'); END;

CREATE TRIGGER program_versions_immutable_delete BEFORE DELETE ON program_versions
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'program_version_published'); END;

CREATE TRIGGER program_ranges_immutable_insert BEFORE INSERT ON program_ranges
WHEN (SELECT status FROM program_versions WHERE id = NEW.program_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'program_version_published'); END;

CREATE TRIGGER program_ranges_immutable_update BEFORE UPDATE ON program_ranges
WHEN (SELECT status FROM program_versions WHERE id = OLD.program_version_id) <> 'draft'
  OR (SELECT status FROM program_versions WHERE id = NEW.program_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'program_version_published'); END;

CREATE TRIGGER program_ranges_immutable_delete BEFORE DELETE ON program_ranges
WHEN (SELECT status FROM program_versions WHERE id = OLD.program_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'program_version_published'); END;

CREATE TRIGGER rubric_versions_immutable_update BEFORE UPDATE ON rubric_versions
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER rubric_versions_immutable_delete BEFORE DELETE ON rubric_versions
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER criteria_immutable_insert BEFORE INSERT ON criteria
WHEN (SELECT status FROM rubric_versions WHERE id = NEW.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER criteria_immutable_update BEFORE UPDATE ON criteria
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
  OR (SELECT status FROM rubric_versions WHERE id = NEW.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER criteria_immutable_delete BEFORE DELETE ON criteria
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER grade_bands_immutable_insert BEFORE INSERT ON grade_bands
WHEN (SELECT status FROM rubric_versions WHERE id = NEW.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER grade_bands_immutable_update BEFORE UPDATE ON grade_bands
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
  OR (SELECT status FROM rubric_versions WHERE id = NEW.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER grade_bands_immutable_delete BEFORE DELETE ON grade_bands
WHEN (SELECT status FROM rubric_versions WHERE id = OLD.rubric_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER mistake_rules_immutable_insert BEFORE INSERT ON mistake_rules
WHEN (SELECT status FROM rubric_versions WHERE id = (SELECT rubric_version_id FROM criteria WHERE id = NEW.criterion_id)) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER mistake_rules_immutable_update BEFORE UPDATE ON mistake_rules
WHEN (SELECT status FROM rubric_versions WHERE id = (SELECT rubric_version_id FROM criteria WHERE id = OLD.criterion_id)) <> 'draft'
  OR (SELECT status FROM rubric_versions WHERE id = (SELECT rubric_version_id FROM criteria WHERE id = NEW.criterion_id)) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;

CREATE TRIGGER mistake_rules_immutable_delete BEFORE DELETE ON mistake_rules
WHEN (SELECT status FROM rubric_versions WHERE id = (SELECT rubric_version_id FROM criteria WHERE id = OLD.criterion_id)) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'rubric_version_published'); END;
