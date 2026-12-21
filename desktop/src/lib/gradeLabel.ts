import type { ScoreResultDto } from '../api/types';
import { t } from '../i18n';

/** Predikat bila ada; selain itu status kelulusan. */
export function gradeLabel(preview: ScoreResultDto): string {
    return preview.grade ?? (preview.complete ? (preview.passed ? t('Lulus') : t('Belum lulus')) : t('Belum lengkap'));
}
