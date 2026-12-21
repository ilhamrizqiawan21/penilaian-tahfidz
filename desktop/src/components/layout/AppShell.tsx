import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import {
    BookMarked,
    CalendarCheck,
    CalendarDays,
    ChartColumn,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Ellipsis,
    HardDriveDownload,
    Layers,
    ListChecks,
    Moon,
    PanelLeft,
    Route as RouteIcon,
    Settings,
    ShieldAlert,
    ShieldCheck,
    Sun,
    Users,
} from 'lucide-react';
import { BrandMark, IconButton } from '../ui';
import { LanguageSwitch } from './LanguageSwitch';
import { useApp } from '../../state/AppContext';
import { usePhone } from '../../lib/usePhone';
import { addDays, diffDays, formatDateShortDay, formatDateTimeShort, localDatePart, localTodayISO } from '../../lib/format';
import { msg, t } from '../../i18n';

export type Crumb = { label: string; to?: string };

type NavItem = { to: string; label: string; icon: ReactNode; matchPrefix?: string };
type NavGroup = { label: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
    {
        label: msg('Halaqah'),
        items: [
            { to: '/today', label: msg('Hari ini'), icon: <CalendarCheck size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/students', label: msg('Santri'), icon: <Users size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/assessments', label: msg('Penilaian'), icon: <ClipboardCheck size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/quran', label: msg('Al-Qur’an'), icon: <BookMarked size={16} strokeWidth={1.75} aria-hidden="true" /> },
        ],
    },
    {
        label: msg('Laporan'),
        items: [
            { to: '/reports/recap', label: msg('Rekap hafalan'), icon: <ChartColumn size={16} strokeWidth={1.75} aria-hidden="true" />, matchPrefix: '/reports' },
        ],
    },
    {
        label: msg('Persiapan'),
        items: [
            { to: '/groups', label: msg('Kelompok halaqah'), icon: <Layers size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/programs', label: msg('Kurikulum hafalan'), icon: <RouteIcon size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/rubrics', label: msg('Kriteria nilai'), icon: <ListChecks size={16} strokeWidth={1.75} aria-hidden="true" /> },
            { to: '/calendar', label: msg('Kalender libur'), icon: <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" /> },
        ],
    },
    {
        label: msg('Lainnya'),
        items: [
            { to: '/settings/general', label: msg('Pengaturan'), icon: <Settings size={16} strokeWidth={1.75} aria-hidden="true" />, matchPrefix: '/settings' },
            { to: '/backups', label: msg('Cadangan data'), icon: <HardDriveDownload size={16} strokeWidth={1.75} aria-hidden="true" /> },
        ],
    },
];

const PHONE_TABS: NavItem[] = [
    { to: '/today', label: msg('Hari ini'), icon: <CalendarCheck size={20} strokeWidth={1.75} aria-hidden="true" /> },
    { to: '/students', label: msg('Santri'), icon: <Users size={20} strokeWidth={1.75} aria-hidden="true" /> },
    { to: '/assessments', label: msg('Penilaian'), icon: <ClipboardCheck size={20} strokeWidth={1.75} aria-hidden="true" /> },
    { to: '/quran', label: msg('Al-Qur’an'), icon: <BookMarked size={20} strokeWidth={1.75} aria-hidden="true" /> },
    { to: '/more', label: msg('Lainnya'), icon: <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" /> },
];

function isNavActive(pathname: string, item: NavItem): boolean {
    const prefix = item.matchPrefix ?? item.to;
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function AppShell({
    crumbs,
    showDatePicker = false,
    showGroupPicker = true,
    onShiftDate,
    children,
}: {
    crumbs: Crumb[];
    showDatePicker?: boolean;
    showGroupPicker?: boolean;
    onShiftDate?: (delta: number) => void;
    children: ReactNode;
}) {
    const { pathname } = useLocation();
    const phone = usePhone();
    const {
        groups,
        activeGroupId,
        setActiveGroupId,
        activeDate,
        setActiveDate,
        effectiveTheme,
        setTheme,
        settings,
        lastBackup,
        sidebarCollapsed,
        toggleSidebar,
    } = useApp();

    // Ctrl+B di seluruh aplikasi untuk sembunyikan/tampilkan menu samping
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                toggleSidebar();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [toggleSidebar]);

    useEffect(() => {
        const current = crumbs[crumbs.length - 1]?.label ?? 'Mutaba’ah Tahfidz';
        document.title = `${current} · Mutaba’ah Tahfidz`;
    }, [crumbs]);

    const reminderDays = settings?.backupReminderDays ?? null;
    const backupDateStr = lastBackup?.completedAt ? localDatePart(lastBackup.completedAt) : null;
    const backupOverdue = reminderDays !== null && (!backupDateStr || diffDays(backupDateStr, localTodayISO()) >= reminderDays);
    const backupLabel = lastBackup?.completedAt
        ? t('Dicadangkan {0}', formatDateTimeShort(lastBackup.completedAt))
        : t('Belum pernah dicadangkan');

    const totalStudents = groups.reduce((acc, g) => acc + g.memberCount, 0);

    const groupPicker = showGroupPicker && groups.length > 0 && (
                <div className="topbar-group-select">
                    <Users size={16} strokeWidth={1.75} style={{ color: 'var(--muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
                    <label htmlFor="topbar-group" className="sr-only">{t('Pilih kelompok halaqah')}</label>
                    <select
                        id="topbar-group"
                        value={activeGroupId}
                        onChange={(e) => setActiveGroupId(e.target.value)}
                    >
                        <option value="">{t('Semua halaqah (')}{totalStudents})</option>
                        {groups.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name} ({g.memberCount})
                            </option>
                        ))}
                    </select>
                </div>
    );

    const datePicker = showDatePicker && (
                <div className="topbar-date-nav">
                    <IconButton
                        label={t('Hari sebelumnya')}
                        onClick={() => {
                            if (onShiftDate) onShiftDate(-1);
                            else {
                                setActiveDate(addDays(activeDate, -1));
                            }
                        }}
                    >
                        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                    </IconButton>
                    <span className="topbar-date-label tnum">{formatDateShortDay(activeDate)}</span>
                    <IconButton
                        label={t('Hari berikutnya')}
                        disabled={activeDate >= localTodayISO()}
                        onClick={() => {
                            if (onShiftDate) onShiftDate(1);
                            else {
                                setActiveDate(addDays(activeDate, 1));
                            }
                        }}
                    >
                        <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
                    </IconButton>
                </div>
    );

    if (phone) {
        const tabPaths = PHONE_TABS.slice(0, -1);
        const inTabs = tabPaths.some((item) => isNavActive(pathname, item));
        return (
            <div className="phone-shell">
                <main id="workspace-content" className="workspace-body" tabIndex={-1}>
                    {(groupPicker || datePicker) && (
                        <div className="phone-context">
                            {groupPicker}
                            {datePicker}
                        </div>
                    )}
                    {children}
                </main>
                <nav className="bottom-nav" aria-label={t('Navigasi utama')}>
                    {PHONE_TABS.map((item) => {
                        const active = item.to === '/more' ? !inTabs : isNavActive(pathname, item);
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={active ? 'bottom-nav-item is-active' : 'bottom-nav-item'}
                                aria-current={active ? 'page' : undefined}
                            >
                                <span className="bottom-nav-icon">{item.icon}</span>
                                <span>{t(item.label)}</span>
                            </Link>
                        );
                    })}
                </nav>
            </div>
        );
    }

    return (
        <div className={sidebarCollapsed ? 'app-shell is-collapsed' : 'app-shell'}>
            <aside className="sidebar" aria-label={t('Menu samping')}>
                <Link
                    to="/today"
                    className="sidebar-brand"
                    aria-label="Mutaba’ah Tahfidz"
                    title={sidebarCollapsed ? 'Mutaba’ah Tahfidz' : undefined}
                >
                    <BrandMark />
                    {!sidebarCollapsed && <span>Mutaba’ah Tahfidz</span>}
                </Link>

                <nav id="main-nav" className="sidebar-nav" aria-label={t('Navigasi utama')}>
                    {NAV_GROUPS.map((group, idx) => (
                        <div key={group.label} className="nav-group">
                            {sidebarCollapsed ? (
                                idx > 0 ? <div className="nav-group-divider" aria-hidden="true" /> : <div style={{ height: 8 }} />
                            ) : (
                                <p className="nav-group-label">{t(group.label)}</p>
                            )}
                            {group.items.map((item) => {
                                const active = isNavActive(pathname, item);
                                return (
                                    <Link
                                        key={item.to}
                                        to={item.to}
                                        className={active ? 'nav-item is-active' : 'nav-item'}
                                        aria-current={active ? 'page' : undefined}
                                        aria-label={t(item.label)}
                                        title={sidebarCollapsed ? t(item.label) : undefined}
                                    >
                                        <span className="nav-item-indicator" aria-hidden="true" />
                                        <span className="nav-item-icon">{item.icon}</span>
                                        {!sidebarCollapsed && <span>{t(item.label)}</span>}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {!sidebarCollapsed && (
                    <Link
                        to="/backups"
                        className={backupOverdue ? 'sidebar-backup-status is-overdue' : 'sidebar-backup-status'}
                        title={t('Buka Cadangan data')}
                    >
                        {backupOverdue ? (
                            <ShieldAlert size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
                        ) : (
                            <ShieldCheck size={16} strokeWidth={1.75} style={{ color: 'var(--success)', flexShrink: 0 }} aria-hidden="true" />
                        )}
                        <span className="tnum">{backupLabel}</span>
                    </Link>
                )}

                <button
                    type="button"
                    className="sidebar-collapse-btn"
                    onClick={toggleSidebar}
                    aria-expanded={!sidebarCollapsed}
                    aria-controls="main-nav"
                    aria-label={sidebarCollapsed ? t('Tampilkan menu') : t('Sembunyikan menu')}
                    title={sidebarCollapsed ? t('Tampilkan menu') : t('Sembunyikan menu')}
                >
                    <PanelLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                    {!sidebarCollapsed && <span>{t('Sembunyikan menu')}</span>}
                </button>
            </aside>

            <div className="app-main">
                <header className="topbar">
                    <nav className="breadcrumbs" aria-label="Breadcrumb">
                        {crumbs.map((c, i) => {
                            const last = i === crumbs.length - 1;
                            return (
                                <span key={`${c.label}-${i}`} className="row-inline" style={{ gap: 6, minWidth: 0 }}>
                                    {i > 0 && (
                                        <span className="breadcrumb-sep" aria-hidden="true">
                                            <ChevronRight size={14} strokeWidth={1.75} />
                                        </span>
                                    )}
                                    {c.to && !last ? (
                                        <Link to={c.to} className="breadcrumb-link">{c.label}</Link>
                                    ) : (
                                        <span className="breadcrumb-current">{c.label}</span>
                                    )}
                                </span>
                            );
                        })}
                    </nav>

                    <div className="topbar-spacer" />

                    {groupPicker}
                    {datePicker}

                    <LanguageSwitch />

                    <IconButton
                        label={effectiveTheme === 'dark' ? t('Ganti ke tema terang') : t('Ganti ke tema gelap')}
                        onClick={() => void setTheme(effectiveTheme === 'dark' ? 'light' : 'dark')}
                    >
                        {effectiveTheme === 'dark' ? (
                            <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                            <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
                        )}
                    </IconButton>
                </header>

                <main id="workspace-content" className="workspace-body" tabIndex={-1}>
                    {children}
                </main>
            </div>
        </div>
    );
}
