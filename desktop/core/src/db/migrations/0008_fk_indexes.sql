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
