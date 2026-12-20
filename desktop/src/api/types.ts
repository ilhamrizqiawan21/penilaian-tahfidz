export type ApiErrorBody = {
  code: 'validation' | 'not_found' | 'conflict' | 'invalid_state' | 'quran_not_ready' | 'io' | 'internal';
  message: string;                    // ringkasan untuk toast/banner
  fields?: Record<string, string>;    // hanya untuk 'validation'; kunci jalur field, mis. "direct.<criterionId>", "ranges.0.end"
  current?: unknown;                  // hanya untuk 'conflict': salinan terbaru dari server (lihat SaveDraft)
};

export type AyahKey = string;               // "2:255"
export type DateString = string;            // "2025-12-19"
export type Timestamp = string;             // ISO-8601 UTC
export type Decimal = string;
export type Page<T> = { items: T[]; nextCursor: string | null };

export type AyahRange = { start: AyahKey; end: AyahKey };      // inklusif, boleh lintas surah
export type RangeSummary = {
  label: string;               // "Al-Baqarah 1–5" atau "Al-Baqarah 250 – Ali 'Imran 10"
  ayahCount: number;
  pageCount: Decimal;          // perkiraan, tampilkan dengan "≈"
  pages: { from: number; to: number };
  juz: number[];
};

export type SurahInfo = { number: number; nameArabic: string; nameLatin: string; nameLocal: string; ayahCount: number; revelation: 'meccan' | 'medinan' };
export type JuzInfo = { number: number; start: AyahKey; end: AyahKey; ayahCount: number };
/** `decoration` = basmalah pembuka surah: ditampilkan terpisah, tidak dinilai. */
export type Word = { id: string; position: number; text: string; kind: 'word' | 'decoration' };
export type Ayah = { key: AyahKey; surah: number; number: number; juz: number; page: number; text: string; words: Word[] };

export type Settings = {
  language: 'id' | 'ms';                        // bahasa layar, rekap, dan ekspor; default "id"
  teacherName: string; institutionName: string; timezone: string;   // default "Asia/Jakarta"
  weekStartsOn: 'monday' | 'saturday' | 'sunday';
  defaultActivityTypeId: string | null; defaultRubricId: string | null;
  reportFooter: string; onboardingCompleted: boolean;
  theme: 'light' | 'dark' | 'system';          // tambahan mockup v1
  quranFontSize: number;                        // 22–40, default 28
  backupReminderDays: 3 | 7 | null;             // null = tidak mengingatkan
};

export type Student = {
  id: string; code: string; name: string; gender: 'male' | 'female' | null;
  guardianName: string | null; guardianPhone: string | null; notes: string | null;
  archived: boolean; groups: { id: string; name: string }[];
};
export type StudentListItem = Student & { juzMap: JuzStatus[] };   // [] bila Al-Qur'an belum siap
export type StudentInput = Omit<Student, 'id' | 'archived' | 'groups'> & { groupIds: string[] };

export type RecitationKind = 'ziyadah' | 'murajaah' | 'tasmi';
export type RecitationLog = {
  id: string; studentId: string; kind: RecitationKind; loggedOn: DateString;
  range: AyahRange; summary: RangeSummary;
  fluency: { id: string; name: string; needsRepeat: boolean } | null;
  mistakeCount: number | null; notes: string | null;
  assessmentRecordId: string | null; voided: boolean; voidReason: string | null;
  createdAt: Timestamp;
};
export type RecitationLogInput = {
  clientRequestId: string; studentId: string; kind: RecitationKind; loggedOn: DateString;
  range: AyahRange; fluencyLevelId: string | null; mistakeCount: number | null; notes: string | null;
  enrollmentId?: string | null; assessmentRecordId?: string | null;
};
export type RecitationTarget = {
  id: string; kind: 'ziyadah' | 'murajaah'; unit: 'ayah' | 'page'; amount: Decimal;
  period: 'day' | 'week'; effectiveFrom: DateString; effectiveTo: DateString | null;
};
/** `expected` = jumlah target pada periode yang dinilai (pekan/hari berjalan, atau seluruh periode rekap wali). */
export type TargetProgress = { target: RecitationTarget; achieved: Decimal; expected: Decimal; percent: number; met: boolean };

export type TodayBoard = {
  date: DateString; isOffDay: boolean; offDayLabel: string | null;
  totals: { students: number; done: number; pending: number; ziyadahAyahs: number; murajaahPages: Decimal };
  rows: {
    student: Pick<Student, 'id' | 'code' | 'name'>;
    status: 'done' | 'pending' | 'repeat';     // repeat: ada setoran hari ini berlabel needsRepeat
    todayLogs: RecitationLog[];
    lastZiyadah: { range: AyahRange; label: string; loggedOn: DateString } | null;
    nextStart: AyahKey | null;
    targets: TargetProgress[];
    streak: number;
    juzMap: JuzStatus[];             // 30 elemen per tanggal board; [] bila Al-Qur'an belum siap
  }[];
};
export type JuzStatus = { juz: number; percent: number; status: 'memorized' | 'partial' | 'none' };
export type StudentProgress = {
  student: Student;
  uniqueAyahs: number; uniquePages: Decimal; juzMap: JuzStatus[];   // 30 elemen
  weekly: { weekStart: DateString; ziyadahAyahs: number; murajaahPages: Decimal; activeDays: number; offDays: number }[];
  streak: number; lastZiyadah: RecitationLog | null; lastMurajaah: RecitationLog | null;
  targets: TargetProgress[];
  assessments: { latest: AssessmentListItem[]; passedCount: number; total: number };
  repeatedMistakes: { ayah: AyahKey; label: string; events: number; sessions: number }[];  // dari penilaian
};
export type GuardianReport = {
  student: Student; period: { from: DateString; to: DateString };
  teacherName: string; institutionName: string; footer: string;
  totals: { ziyadahAyahs: number; ziyadahPages: Decimal; murajaahPages: Decimal; activeDays: number; logDays: number };
  logs: RecitationLog[]; juzMap: JuzStatus[]; targets: TargetProgress[];
  assessments: AssessmentListItem[]; teacherNote: string | null;
};

export type ProgramVersion = {
  id: string; version: number; status: 'draft' | 'published' | 'retired';
  name: string; description: string | null; startDate: DateString | null; targetDate: DateString | null;
  ranges: AyahRange[];
  rangeAyahCounts: number[];     // jumlah ayat tiap baris ranges, urutan sama; [] bila ranges dikosongkan
  summary: RangeSummary; publishedAt: Timestamp | null;
};
export type Program = { id: string; name: string; archived: boolean; versions: ProgramVersion[]; activeEnrollments: number };
export type Enrollment = { id: string; programId: string; programName: string; version: number; studentId: string; startedAt: Timestamp; endedAt: Timestamp | null };

export type MistakeRule = { id: string; name: string; severityLabel: string | null; deductionPoints: Decimal };
export type Criterion = {
  id: string; name: string; description: string | null; method: 'direct' | 'deduction';
  minScore: Decimal; maxScore: Decimal; weight: Decimal /* data lama, tidak dihitung */; minPassNormalized: Decimal | null;
  rules: MistakeRule[];
};
export type GradeBand = { id: string; label: string; lowerBound: Decimal; upperBound: Decimal };
export type RubricVersion = {
  id: string; version: number; status: 'draft' | 'published' | 'retired'; name: string;
  passThreshold: Decimal; criteria: Criterion[]; bands: GradeBand[]; publishedAt: Timestamp | null;
};
export type Rubric = { id: string; name: string; archived: boolean; versions: RubricVersion[] };
export type RubricDraftInput = Omit<RubricVersion, 'id' | 'version' | 'status' | 'publishedAt'>;  // id anak boleh "new:<x>" untuk baris baru

export type ScoringEventDto = { id: string; kind: 'penalty'; criterionId: string; ruleId: string; active: boolean }
                     | { id: string; kind: 'note'; active: boolean };
export type ScoreInputDto = { direct: Record<string, string>; overrides: Record<string, { raw: string; reason: string }>; events: ScoringEventDto[] };
export type ScoreResultDto = {
  complete: boolean; unroundedScore: Decimal | null; displayScore: Decimal | null; passed: boolean | null; grade: string | null;
  criteria: { id: string; name: string; method: 'direct' | 'deduction'; computedRaw: Decimal | null; effectiveRaw: Decimal | null;
              normalized: Decimal | null; deductions: { eventId: string; ruleId: string; name: string; points: Decimal }[] }[];
};
export type Annotation = {
  clientEventId: string; ayah: AyahKey; wordId: string | null; kind: 'note' | 'penalty';
  ruleId: string | null; note: string | null; active: boolean;
};
export type AssessmentListItem = {
  recordId: string; assessmentId: string; student: Pick<Student, 'id' | 'name' | 'code'>;
  activityName: string; status: 'draft' | 'final' | 'superseded' | 'cancelled'; voided: boolean;
  assessedAt: Timestamp; actualLabel: string | null; displayScore: Decimal | null; passed: boolean | null; grade: string | null;
  currentFinalId: string | null; hasDraftRevision: boolean;
};
export type AssessmentWork = {
  id: string; recordId: string; revision: number; lockVersion: number; status: 'draft';
  student: Student; activity: { id: string; name: string; countsTowardProgress: boolean };
  rubric: RubricVersion; edition: { id: string; name: string; attribution: string };
  planned: AyahRange[]; actual: AyahRange[]; lastAyah: AyahKey | null; notes: string | null;
  direct: Record<string, string>; overrides: Record<string, { raw: string; reason: string }>;
  annotations: Annotation[]; preview: ScoreResultDto;
  previousFinal: { assessmentId: string; displayScore: Decimal | null; passed: boolean | null } | null;
};

export type AssessmentResult = Omit<AssessmentWork, 'lockVersion' | 'status' | 'preview'> & {
  status: 'final' | 'superseded'; result: ScoreResultDto; finalizedAt: Timestamp;
  voided: boolean; voidReason: string | null; revisionReason: string | null;
};

export type ReportFilter = { from?: DateString; to?: DateString; studentId?: string; programId?: string; activityTypeId?: string; rubricId?: string };
export type ReportPosition = { surah: string; surahNumber: number; ayahNumber: number };
export type StudentReport = {
  student: Student;
  summary: { sessions: number; murajaah: number; lastAyah: ReportPosition | null };
  progress: { id: string; programName: string; version: number; versionName: string; active: boolean;
    uniqueAyahs: number; targetAyahs: number; percent: Decimal; sessions: number }[];
  mistakes: (ReportPosition & { ruleName: string; eventCount: number; sessionCount: number })[];
  history: AssessmentListItem[];
};

export type BackupRun = { id: string; operation: 'backup' | 'restore' | 'auto'; status: string; filePath: string | null; startedAt: Timestamp; completedAt: Timestamp | null; errorCode: string | null };
export type BackupManifest = { schemaVersion: number; appVersion: string; checksum: string; counts: Record<string, number>; sources: string[] };
export type RestorePreview = { stagingId: string; manifest: BackupManifest; counts: Record<string, { current: number; incoming: number }> };

export type AppInfo = { appName: string; version: string; schemaVersion: number; dataPath: string };
export type SetupStatus = { quran: 'ready' | 'importing' | 'failed'; quranError: string | null; onboardingCompleted: boolean };
export type Calendar = { offDays: { day: DateString; label: string | null }[]; weeklyOffDays: number[] };
export type AuditCategory = 'recitation' | 'assessment' | 'student' | 'backup' | 'settings';
export type AuditEvent = { id: string; at: Timestamp; category: AuditCategory; summary: string; subject: string | null; reason: string | null };
export type QuranPage = { page: number; ayahs: Ayah[]; surahsStarting: number[] };
export type Group = { id: string; name: string; memberCount: number; archived: boolean };
export type ActivityType = { id: string; name: string; countsTowardProgress: boolean; archived: boolean };
export type FluencyLevel = { id: string; name: string; needsRepeat: boolean; sortOrder: number; archived: boolean };
export type StudentDetail = Student & { enrollments: Enrollment[]; targets: RecitationTarget[] };
export type ProgramDetail = Program & { enrollments: (Enrollment & { studentName: string })[] };
export type RubricSummary = Pick<Rubric, 'id' | 'name' | 'archived'> & {
  latestVersion: number; latestStatus: RubricVersion['status']; hasPublished: boolean;
};
export type HalaqahRecap = {
  workingDays: number;
  rows: {
    studentId: string; name: string; ziyadahAyahs: number; targetAyahs: number | null;
    murajaahPages: Decimal; daysLogged: number; needsRepeat: number;
  }[];
};
export type ReportsOverview = {
  summary: { sessions: number; passed: number; murajaah: number; students: number };
  rows: AssessmentListItem[];
};

export type Id = { id: string };
export type Cursor = { cursor?: string; limit?: number };
export type ArchiveFilter = { includeArchived?: boolean };
export type Period = { from: DateString; to: DateString };
export type AuditFilter = Cursor & { category?: AuditCategory; query?: string };
export type StudentFilter = Cursor & ArchiveFilter & { query?: string; groupId?: string };
export type ActivityInput = Pick<ActivityType, 'name' | 'countsTowardProgress'>;
export type FluencyInput = Pick<FluencyLevel, 'name' | 'needsRepeat'> & { sortOrder?: number };
export type RecitationFilter = Cursor & Partial<Period> & {
  studentId?: string; kind?: RecitationKind; includeVoided?: boolean;
};
export type RecitationUpdate = Id & Omit<RecitationLogInput, 'clientRequestId' | 'studentId'>;
export type TargetInput = { studentId: string } & Omit<RecitationTarget, 'id' | 'effectiveTo'>;
export type GuardianInput = Period & { studentId: string };
export type ProgramInput = Pick<ProgramVersion, 'name' | 'ranges'> &
  Partial<Pick<ProgramVersion, 'description' | 'startDate' | 'targetDate'>>;
export type ProgramKey = { programId: string; versionId: string };
export type RubricKey = { rubricId: string; versionId: string };
export type AssessmentFilter = Cursor & Partial<Period> & { studentId?: string; query?: string; status?: AssessmentListItem['status'] };
export type CreateDraft = { studentId: string; activityTypeId: string; rubricVersionId: string; enrollmentId?: string | null; planned: AyahRange[] };
export type Revision = Id & { expectedRevision: number };
export type SaveDraft = Revision & Pick<AssessmentWork, 'actual' | 'lastAyah' | 'notes' | 'direct' | 'overrides' | 'annotations'>;
export type RecordChange = { recordId: string; reason: string };
export type BackupInput = { password: string; path: string };
export type RestoreConfirm = { stagingId: string; password: string; confirmation: 'GANTI DATA' };
