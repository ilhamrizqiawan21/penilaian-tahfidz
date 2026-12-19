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
