import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CalendarDays, ChartColumn, ChevronRight, HardDriveDownload, Layers, ListChecks, Moon, Route as RouteIcon, Settings } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { LanguageSwitch } from '../../components/layout/LanguageSwitch';
import { PageHeader, Select } from '../../components/ui';
import { useApp } from '../../state/AppContext';
import type { Settings as AppSettings } from '../../api/types';
import { formatDateTimeShort } from '../../lib/format';
import { t } from '../../i18n';

function MoreLink({ to, icon, label, note }: { to: string; icon: ReactNode; label: string; note?: string }) {
    return (
        <Link to={to} className="more-row">
            {icon}
            <span className="more-row-text">
                <span>{label}</span>
                {note && <span className="more-row-note tnum">{note}</span>}
            </span>
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
    );
}

/** Menu "Lainnya" pada navigasi bawah ponsel. */
export function MorePage() {
    const { settings, setTheme, lastBackup } = useApp();
    const icon = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const;

    return (
        <AppShell crumbs={[{ label: t('Lainnya') }]} showGroupPicker={false}>
            <PageHeader title={t('Lainnya')} subtitle="Mutaba’ah Tahfidz" />
            <div className="stack-sm">
                <MoreLink to="/reports/recap" icon={<ChartColumn {...icon} />} label={t('Rekap hafalan')} />
                <h2 className="more-heading">{t('Persiapan')}</h2>
                <MoreLink to="/groups" icon={<Layers {...icon} />} label={t('Kelompok halaqah')} />
                <MoreLink to="/programs" icon={<RouteIcon {...icon} />} label={t('Kurikulum hafalan')} />
                <MoreLink to="/rubrics" icon={<ListChecks {...icon} />} label={t('Kriteria nilai')} />
                <MoreLink to="/calendar" icon={<CalendarDays {...icon} />} label={t('Kalender libur')} />
                <h2 className="more-heading">{t('Aplikasi')}</h2>
                <MoreLink to="/settings/general" icon={<Settings {...icon} />} label={t('Pengaturan')} />
                <MoreLink
                    to="/backups"
                    icon={<HardDriveDownload {...icon} />}
                    label={t('Cadangan data')}
                    note={lastBackup?.completedAt ? t('Dicadangkan {0}', formatDateTimeShort(lastBackup.completedAt)) : t('Belum pernah dicadangkan')}
                />
                <div className="more-row">
                    <span className="more-row-text">{t('Bahasa')}</span>
                    <LanguageSwitch />
                </div>
                <label className="more-row">
                    <Moon {...icon} />
                    <span className="more-row-text">{t('Tema')}</span>
                    <span className="more-row-select">
                        <Select
                            value={settings?.theme ?? 'system'}
                            onChange={(e) => void setTheme(e.target.value as AppSettings['theme'])}
                        >
                            <option value="system">{t('Sistem')}</option>
                            <option value="light">{t('Terang')}</option>
                            <option value="dark">{t('Gelap')}</option>
                        </Select>
                    </span>
                </label>
            </div>
        </AppShell>
    );
}
