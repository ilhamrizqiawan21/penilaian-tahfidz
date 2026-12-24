import { invoke } from '@tauri-apps/api/core';
import { documentDir, homeDir, join } from '@tauri-apps/api/path';
import { open, save } from '@tauri-apps/plugin-dialog';
import type * as T from './types';
import { translateMessage } from '../i18n/index.ts';

export type { AppInfo } from './types';

export class ApiError extends Error {
    readonly code: T.ApiErrorBody['code'];
    readonly fields?: T.ApiErrorBody['fields'];
    readonly current?: unknown;
    readonly command: string;

    constructor(command: string, body: T.ApiErrorBody) {
        super(translateMessage(body.message));
        this.name = 'ApiError';
        this.command = command;
        this.code = body.code;
        this.fields = body.fields && Object.fromEntries(
            Object.entries(body.fields).map(([field, message]) => [field, translateMessage(message)]),
        );
        this.current = body.current;
    }
}

function isApiError(error: unknown): error is T.ApiErrorBody {
    return typeof error === 'object' && error !== null &&
        'message' in error && typeof error.message === 'string' &&
        'code' in error && typeof error.code === 'string' &&
        ['validation', 'not_found', 'conflict', 'invalid_state', 'quran_not_ready', 'io', 'internal'].includes(error.code);
}

async function call<Result>(command: string, input?: object): Promise<Result> {
    try {
        return await invoke<Result>(command, input === undefined ? undefined : { input });
    } catch (error) {
        throw new ApiError(command, isApiError(error) ? error : {
            code: 'internal',
            message: 'Terjadi kesalahan yang tidak diketahui.',
        });
    }
}

export const app_info = () => call<T.AppInfo>('app_info');
export const setup_status = () => call<T.SetupStatus>('setup_status');
export const settings_get = () => call<T.Settings>('settings_get');
export const settings_update = (input: Partial<T.Settings>) => call<T.Settings>('settings_update', input);
export const calendar_get = (input: { month: string }) => call<T.Calendar>('calendar_get', input);
export const off_day_set = (input: { day: T.DateString, label?: string | null }) =>
    call<void>('off_day_set', input);
export const off_day_remove = (input: { day: T.DateString }) => call<void>('off_day_remove', input);
export const weekly_off_days_set = (input: { weekdays: number[] }) => call<void>('weekly_off_days_set', input);
export const audit_events_list = (input: T.AuditFilter = {}) =>
    call<T.Page<T.AuditEvent>>('audit_events_list', input);

export const quran_surahs = () => call<T.SurahInfo[]>('quran_surahs');
export const quran_juz = () => call<T.JuzInfo[]>('quran_juz');
export const quran_page = (input: { page: number }) => call<T.QuranPage>('quran_page', input);
export const quran_ayahs = (input: { range: T.AyahRange }) => call<T.Ayah[]>('quran_ayahs', input);
export const quran_range_summary = (input: { ranges: T.AyahRange[] }) =>
    call<T.RangeSummary & { union: T.AyahRange[] }>('quran_range_summary', input);
export const quran_attribution = () => call<{ text: string, url: string }>('quran_attribution');

export const students_list = (input: T.StudentFilter = {}) => call<T.Page<T.StudentListItem>>('students_list', input);
export const student_get = (input: T.Id) => call<T.StudentDetail>('student_get', input);
export const student_create = (input: T.StudentInput) => call<T.Student>('student_create', input);
export const student_update = (input: T.Id & T.StudentInput) => call<T.Student>('student_update', input);
export const student_archive = (input: T.Id) => call<T.Student>('student_archive', input);
export const student_restore = (input: T.Id) => call<T.Student>('student_restore', input);
export const groups_list = (input: T.ArchiveFilter = {}) => call<T.Group[]>('groups_list', input);
export const group_create = (input: { name: string }) => call<T.Group>('group_create', input);
export const group_update = (input: T.Id & { name: string }) => call<T.Group>('group_update', input);
export const group_restore = (input: T.Id) => call<T.Group>('group_restore', input);
export const group_archive = (input: T.Id) => call<T.Group>('group_archive', input);
export const activity_types_list = (input: T.ArchiveFilter = {}) =>
    call<T.ActivityType[]>('activity_types_list', input);
export const activity_type_create = (input: T.ActivityInput) =>
    call<T.ActivityType>('activity_type_create', input);
export const activity_type_update = (input: T.Id & T.ActivityInput) =>
    call<T.ActivityType>('activity_type_update', input);
export const activity_type_archive = (input: T.Id) => call<T.ActivityType>('activity_type_archive', input);
export const fluency_levels_list = () => call<T.FluencyLevel[]>('fluency_levels_list');
export const fluency_level_create = (input: T.FluencyInput) => call<T.FluencyLevel>('fluency_level_create', input);
export const fluency_level_update = (input: T.Id & T.FluencyInput) =>
    call<T.FluencyLevel>('fluency_level_update', input);
export const fluency_level_archive = (input: T.Id) => call<T.FluencyLevel>('fluency_level_archive', input);
export const fluency_levels_reorder = (input: { ids: string[] }) =>
    call<T.FluencyLevel[]>('fluency_levels_reorder', input);

export const today_board = (input: { date?: T.DateString, groupId?: string } = {}) =>
    call<T.TodayBoard>('today_board', input);
export const recitation_next_start = (input: { studentId: string, kind: T.RecitationKind }) =>
    call<{ start: T.AyahKey | null, reason: string }>('recitation_next_start', input);
export const recitation_log_create = (input: T.RecitationLogInput) =>
    call<T.RecitationLog>('recitation_log_create', input);
export const recitation_log_update = (input: T.RecitationUpdate) =>
    call<T.RecitationLog>('recitation_log_update', input);
export const recitation_log_void = (input: T.Id & { reason: string }) =>
    call<T.RecitationLog>('recitation_log_void', input);
export const recitation_logs_list = (input: T.RecitationFilter = {}) =>
    call<T.Page<T.RecitationLog>>('recitation_logs_list', input);
export const recitation_target_set = (input: T.TargetInput) =>
    call<T.RecitationTarget>('recitation_target_set', input);
export const recitation_target_end = (input: T.Id & { effectiveTo: T.DateString }) =>
    call<T.RecitationTarget>('recitation_target_end', input);
export const student_progress = (input: { studentId: string, weeks?: number }) =>
    call<T.StudentProgress>('student_progress', input);
export const guardian_report = (input: T.GuardianInput) => call<T.GuardianReport>('guardian_report', input);
export const guardian_report_text = (input: T.GuardianInput) =>
    call<{ text: string, phone: string | null }>('guardian_report_text', input);
export const halaqah_recap = (input: T.Period & { groupId: string }) =>
    call<T.HalaqahRecap>('halaqah_recap', input);

export const programs_list = (input: T.ArchiveFilter = {}) => call<T.Program[]>('programs_list', input);
export const program_get = (input: T.Id) => call<T.ProgramDetail>('program_get', input);
export const program_create = (input: T.ProgramInput) => call<T.Program>('program_create', input);
export const program_version_update = (input: T.ProgramKey & T.ProgramInput) =>
    call<T.ProgramVersion>('program_version_update', input);
export const program_version_publish = (input: T.ProgramKey) =>
    call<T.ProgramVersion>('program_version_publish', input);
export const program_version_clone = (input: { programId: string, fromVersionId: string }) =>
    call<T.ProgramVersion>('program_version_clone', input);
export const program_archive = (input: T.Id) => call<T.Program>('program_archive', input);
export const program_enroll = (input: T.ProgramKey & { studentIds: string[] }) =>
    call<T.Enrollment[]>('program_enroll', input);
export const enrollment_transfer = (input: { enrollmentId: string, toVersionId: string }) =>
    call<T.Enrollment>('enrollment_transfer', input);
export const enrollment_end = (input: { enrollmentId: string }) => call<T.Enrollment>('enrollment_end', input);

export const rubrics_list = (input: T.ArchiveFilter = {}) => call<T.RubricSummary[]>('rubrics_list', input);
export const rubric_get = (input: T.Id) => call<T.Rubric>('rubric_get', input);
export const rubric_create = (input: { name: string, preset?: 'blank' | 'tahfidz_basic' }) =>
    call<T.Rubric>('rubric_create', input);
export const rubric_version_update = (input: T.RubricKey & { draft: T.RubricDraftInput }) =>
    call<T.RubricVersion>('rubric_version_update', input);
export const rubric_version_publish = (input: T.RubricKey) =>
    call<T.RubricVersion>('rubric_version_publish', input);
export const rubric_version_clone = (input: { rubricId: string, fromVersionId: string }) =>
    call<T.RubricVersion>('rubric_version_clone', input);
export const rubric_archive = (input: T.Id) => call<T.Rubric>('rubric_archive', input);
export const rubric_preview = (input: { draft: T.RubricDraftInput, input: T.ScoreInputDto }) =>
    call<T.ScoreResultDto>('rubric_preview', input);

export const assessments_list = (input: T.AssessmentFilter = {}) =>
    call<T.Page<T.AssessmentListItem>>('assessments_list', input);
export const assessment_create_draft = (input: T.CreateDraft) =>
    call<T.Id & { recordId: string }>('assessment_create_draft', input);
export const assessment_work = (input: T.Id) => call<T.AssessmentWork>('assessment_work', input);
export const assessment_save_draft = (input: T.SaveDraft) =>
    call<Pick<T.AssessmentWork, 'lockVersion' | 'preview'>>('assessment_save_draft', input);
export const assessment_finalize = (input: T.Revision) => call<T.AssessmentResult>('assessment_finalize', input);
export const assessment_cancel = (input: T.Id) => call<void>('assessment_cancel', input);
export const assessment_get = (input: T.Id) => call<T.AssessmentResult>('assessment_get', input);
export const record_revise = (input: T.RecordChange) => call<T.Id>('record_revise', input);
export const record_void = (input: T.RecordChange) => call<T.AssessmentListItem>('record_void', input);

export const reports_overview = (input: T.ReportFilter = {}) => call<T.ReportsOverview>('reports_overview', input);
export const reports_student = (input: T.ReportFilter & { studentId: string }) =>
    call<T.StudentReport>('reports_student', input);
export const reports_export_csv = (input: T.ReportFilter & { path: string }) =>
    call<{ path: string, rows: number }>('reports_export_csv', input);
/** Jalur berakhiran .xlsx menghasilkan Excel, .pdf menghasilkan PDF. Dokumen Android memakai `format`. */
export const halaqah_recap_export = (input: { groupId: string, from: T.DateString, to: T.DateString, path: string, format?: 'xlsx' | 'pdf' }) =>
    call<{ path: string, rows: number }>('halaqah_recap_export', input);

export const backups_list = () => call<T.BackupRun[]>('backups_list');
export const backup_create = (input: T.BackupInput) => call<T.BackupRun>('backup_create', input);
export const restore_preview = (input: T.BackupInput) => call<T.RestorePreview>('restore_preview', input);
export const restore_confirm = (input: T.RestoreConfirm) => call<T.BackupRun>('restore_confirm', input);

export const getAppInfo = app_info;

/** Jenis berkas yang dipilih guru lewat dialog bawaan sistem. */
export type FileKind = 'backup' | 'csv' | 'xlsx' | 'pdf';

const FILE_FILTERS: Record<FileKind, { name: string, extensions: string[] }> = {
    backup: { name: 'Cadangan Mutaba’ah Tahfidz', extensions: ['mtbackup'] },
    csv: { name: 'Lembar CSV', extensions: ['csv'] },
    xlsx: { name: 'Lembar Excel', extensions: ['xlsx'] },
    pdf: { name: 'Dokumen PDF', extensions: ['pdf'] },
};

async function dialog<Result>(command: string, run: () => Promise<Result>): Promise<Result> {
    try {
        return await run();
    } catch {
        throw new ApiError(command, { code: 'io', message: 'Jendela pemilih berkas tidak dapat dibuka.' });
    }
}

/** Dialog dibuka di folder Dokumen, atau folder rumah bila Dokumen tidak diatur di komputer itu. */
async function suggestedPath(name: string): Promise<string> {
    try {
        return await join(await documentDir().catch(homeDir), name);
    } catch {
        return name;
    }
}

/** Pemilih berkas Android memberi alamat dokumen, bukan jalur berkas. */
export const isDocumentUri = (path: string) => path.startsWith('content://');

/** Dialog simpan. Mengembalikan jalur absolut berakhiran ekstensi jenisnya (atau alamat dokumen Android), atau null bila dibatalkan. */
export async function pick_save_path(kind: FileKind, defaultName: string): Promise<string | null> {
    const filter = FILE_FILTERS[kind];
    const defaultPath = await suggestedPath(defaultName);
    const path = await dialog('pick_save_path', () => save({ defaultPath, filters: [filter] }));
    if (path === null) return null;
    // Alamat dokumen harus dipakai apa adanya; namanya sudah ditentukan sistem.
    if (isDocumentUri(path)) return path;
    const extension = `.${filter.extensions[0]}`;
    return path.toLowerCase().endsWith(extension) ? path : `${path}${extension}`;
}

/** Dialog buka untuk satu berkas. Mengembalikan jalur absolut, atau null bila dibatalkan. */
export async function pick_open_path(kind: FileKind): Promise<string | null> {
    const path = await dialog('pick_open_path', () => open({ multiple: false, directory: false, filters: [FILE_FILTERS[kind]] }));
    return typeof path === 'string' ? path : null;
}
