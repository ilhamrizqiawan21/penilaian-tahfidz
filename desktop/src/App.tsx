import { Navigate, Route, Routes } from 'react-router';
import { LoaderCircle } from 'lucide-react';
import { useApp } from './state/AppContext';
import { BrandMark, ErrorState } from './components/ui';
import { OnboardingPage } from './features/onboarding/OnboardingPage';
import { TodayPage } from './features/today/TodayPage';
import { StudentsPage } from './features/students/StudentsPage';
import { StudentProfilePage } from './features/students/StudentProfilePage';
import { AssessmentsListPage } from './features/assessments/AssessmentsListPage';
import { AssessmentSheetPage } from './features/assessments/AssessmentSheetPage';
import { BackupsPage } from './features/backups/BackupsPage';
import { RecapPage } from './features/recap/RecapPage';
import { GuardianReportPage } from './features/guardian/GuardianReportPage';
import { QuranPage } from './features/quran/QuranPage';
import { GroupsPage } from './features/groups/GroupsPage';
import { ProgramsPage } from './features/programs/ProgramsPage';
import { RubricsPage } from './features/rubrics/RubricsPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { GeneralSettingsTab } from './features/settings/GeneralTab';
import { KindsSettingsTab } from './features/settings/KindsTab';
import { AuditSettingsTab } from './features/settings/AuditTab';
import { AboutSettingsTab } from './features/settings/AboutTab';
import { MorePage } from './features/more/MorePage';
import { t } from './i18n';

export function App() {
    const { booting, bootError, setup, refreshAll } = useApp();

    if (booting) {
        return (
            <div
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    background: 'var(--background)',
                }}
            >
                <div className="row-inline" style={{ gap: 10 }}>
                    <BrandMark />
                    <span style={{ fontSize: 16, fontWeight: 700 }}>Mutaba’ah Tahfidz</span>
                </div>
                <div className="row-inline" role="status" style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                    <span>{t('Membuka data aplikasi…')}</span>
                </div>
            </div>
        );
    }

    if (bootError) {
        return (
            <div
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 24,
                    background: 'var(--background)',
                }}
            >
                <div style={{ maxWidth: 460, width: '100%' }}>
                    <ErrorState
                        title={t('Aplikasi gagal dibuka')}
                        message={bootError}
                        onRetry={() => void refreshAll()}
                    />
                </div>
            </div>
        );
    }

    const needsOnboarding = !setup || setup.quran !== 'ready' || !setup.onboardingCompleted;

    if (needsOnboarding) {
        return (
            <Routes>
                <Route path="/onboarding" element={<OnboardingPage />} />
                <Route path="*" element={<Navigate to="/onboarding" replace />} />
            </Routes>
        );
    }

    return (
        <Routes>
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/students" element={<StudentsPage />} />
            <Route path="/students/:studentId" element={<StudentProfilePage />} />
            <Route path="/assessments" element={<AssessmentsListPage />} />
            <Route path="/assessments/:assessmentId" element={<AssessmentSheetPage />} />
            <Route path="/quran" element={<QuranPage />} />
            <Route path="/reports/recap" element={<RecapPage />} />
            <Route path="/reports/guardian" element={<GuardianReportPage />} />
            <Route path="/reports/guardian/:studentId" element={<GuardianReportPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/programs" element={<ProgramsPage />} />
            <Route path="/rubrics" element={<RubricsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/more" element={<MorePage />} />
            <Route path="/backups" element={<BackupsPage />} />
            <Route path="/settings/general" element={<GeneralSettingsTab />} />
            <Route path="/settings/kinds" element={<KindsSettingsTab />} />
            <Route path="/settings/audit" element={<AuditSettingsTab />} />
            <Route path="/settings/about" element={<AboutSettingsTab />} />
            <Route path="/settings" element={<Navigate to="/settings/general" replace />} />
            <Route path="/reports" element={<Navigate to="/reports/recap" replace />} />
            <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
    );
}
