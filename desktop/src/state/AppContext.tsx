import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
    backups_list,
    fluency_levels_list,
    groups_list,
    quran_surahs,
    settings_get,
    settings_update,
    setup_status,
} from '../api/client';
import type { BackupRun, FluencyLevel, Group, Settings, SetupStatus, SurahInfo } from '../api/types';
import { localTodayISO, setTimeZone } from '../lib/format';
import { setLanguage } from '../i18n';
import { describeApiError } from '../lib/errors';

type AppContextValue = {
    booting: boolean;
    bootError: string | null;
    setup: SetupStatus | null;
    settings: Settings | null;
    groups: Group[];
    activeGroupId: string;
    setActiveGroupId: (id: string) => void;
    activeDate: string;
    setActiveDate: (date: string) => void;
    surahs: SurahInfo[];
    fluencyLevels: FluencyLevel[];
    lastBackup: BackupRun | null;
    effectiveTheme: 'light' | 'dark';
    sidebarCollapsed: boolean;
    setSidebarCollapsed: (collapsed: boolean) => void;
    toggleSidebar: () => void;
    setTheme: (theme: Settings['theme']) => Promise<void>;
    updateSettingsLocal: (next: Settings) => void;
    saveSettings: (patch: Partial<Settings>) => Promise<Settings>;
    refreshSetup: () => Promise<SetupStatus>;
    refreshGroups: () => Promise<Group[]>;
    refreshFluency: () => Promise<FluencyLevel[]>;
    refreshBackups: () => Promise<BackupRun[]>;
    refreshSurahs: () => Promise<SurahInfo[]>;
    refreshAll: () => Promise<void>;
    dataVersion: number;
};

const AppContext = createContext<AppContextValue | null>(null);

const SIDEBAR_KEY = 'mutabaah-sidebar-collapsed';

function resolveTheme(theme: Settings['theme'] | undefined): 'light' | 'dark' {
    if (theme === 'dark') return 'dark';
    if (theme === 'light') return 'light';
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
    }
    return 'light';
}

export function AppProvider({ children }: { children: ReactNode }) {
    const [booting, setBooting] = useState(true);
    const [bootError, setBootError] = useState<string | null>(null);
    const [setup, setSetup] = useState<SetupStatus | null>(null);
    const [settings, setSettings] = useState<Settings | null>(null);
    const [groups, setGroups] = useState<Group[]>([]);
    const [activeGroupId, setActiveGroupId] = useState<string>('');
    const [activeDate, setActiveDate] = useState<string>(() => localTodayISO());
    const [surahs, setSurahs] = useState<SurahInfo[]>([]);
    const [fluencyLevels, setFluencyLevels] = useState<FluencyLevel[]>([]);
    const [lastBackup, setLastBackup] = useState<BackupRun | null>(null);
    const [dataVersion, setDataVersion] = useState(0);

    const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(() => {
        try {
            return localStorage.getItem(SIDEBAR_KEY) === '1';
        } catch {
            return false;
        }
    });

    const [systemDark, setSystemDark] = useState<boolean>(() =>
        typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches),
    );

    const effectiveTheme: 'light' | 'dark' = settings?.theme === 'dark'
        ? 'dark'
        : settings?.theme === 'light'
            ? 'light'
            : systemDark ? 'dark' : 'light';

    useEffect(() => {
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
        if (!mq) return;
        const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
        document.documentElement.dataset.theme = effectiveTheme;
    }, [effectiveTheme]);

    useEffect(() => {
        document.documentElement.lang = settings?.language ?? 'id';
    }, [settings?.language]);

    useEffect(() => {
        const size = settings?.quranFontSize ?? 28;
        document.documentElement.style.setProperty('--quran-size', `${Math.min(40, Math.max(22, size))}px`);
    }, [settings?.quranFontSize]);

    const setSidebarCollapsed = useCallback((collapsed: boolean) => {
        setSidebarCollapsedState(collapsed);
        try {
            localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
        } catch {
            /* preferensi tampilan saja */
        }
    }, []);

    const toggleSidebar = useCallback(() => {
        setSidebarCollapsedState((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
            } catch {
                /* preferensi tampilan saja */
            }
            return next;
        });
    }, []);

    const refreshSetup = useCallback(async () => {
        const st = await setup_status();
        setSetup(st);
        return st;
    }, []);

    const refreshGroups = useCallback(async () => {
        const list = await groups_list({ includeArchived: false });
        setGroups(list);
        setActiveGroupId((curr) => {
            if (curr && list.some((g) => g.id === curr)) return curr;
            return '';
        });
        return list;
    }, []);

    const refreshFluency = useCallback(async () => {
        const list = await fluency_levels_list();
        setFluencyLevels(list);
        return list;
    }, []);

    const refreshBackups = useCallback(async () => {
        const list = await backups_list();
        const latestOk = list.find((r) => r.status === 'completed' || r.status === 'success' || r.completedAt !== null) ?? list[0] ?? null;
        setLastBackup(latestOk);
        return list;
    }, []);

    const refreshSurahs = useCallback(async () => {
        const list = await quran_surahs();
        setSurahs(list);
        return list;
    }, []);

    const refreshAll = useCallback(async () => {
        setBootError(null);
        try {
            const st = await setup_status();
            setSetup(st);
            const [s, g, f, b] = await Promise.all([
                settings_get(),
                groups_list({ includeArchived: false }),
                fluency_levels_list(),
                backups_list().catch(() => [] as BackupRun[]),
            ]);
            const todayBefore = localTodayISO();
            setTimeZone(s.timezone);
            setLanguage(s.language);
            setActiveDate((curr) => (curr === todayBefore ? localTodayISO() : curr));
            setSettings(s);
            setGroups(g);
            setActiveGroupId((curr) => (curr && g.some((item) => item.id === curr) ? curr : ''));
            setFluencyLevels(f);
            const latestOk = b.find((r) => r.completedAt !== null && !r.errorCode) ?? b[0] ?? null;
            setLastBackup(latestOk);
            document.documentElement.dataset.theme = resolveTheme(s.theme);
            if (st.quran === 'ready') {
                const surahList = await quran_surahs();
                setSurahs(surahList);
            }
            setDataVersion((v) => v + 1);
        } catch (err) {
            setBootError(describeApiError(err).message);
        } finally {
            setBooting(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void refreshAll();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [refreshAll]);

    const saveSettings = useCallback(async (patch: Partial<Settings>) => {
        const next = await settings_update(patch);
        const todayBefore = localTodayISO();
        setTimeZone(next.timezone);
        setActiveDate((curr) => (curr === todayBefore ? localTodayISO() : curr));
        setLanguage(next.language);
        setSettings(next);
        return next;
    }, []);

    const setTheme = useCallback(async (theme: Settings['theme']) => {
        setSettings((prev) => (prev ? { ...prev, theme } : prev));
        try {
            const next = await settings_update({ theme });
            setSettings(next);
        } catch {
            // abaikan kegagalan penyimpanan preferensi sementara agar switch tetap responsif
        }
    }, []);

    return (
        <AppContext.Provider
            value={{
                booting,
                bootError,
                setup,
                settings,
                groups,
                activeGroupId,
                setActiveGroupId,
                activeDate,
                setActiveDate,
                surahs,
                fluencyLevels,
                lastBackup,
                effectiveTheme,
                sidebarCollapsed,
                setSidebarCollapsed,
                toggleSidebar,
                setTheme,
                updateSettingsLocal: setSettings,
                saveSettings,
                refreshSetup,
                refreshGroups,
                refreshFluency,
                refreshBackups,
                refreshSurahs,
                refreshAll,
                dataVersion,
            }}
        >
            {children}
        </AppContext.Provider>
    );
}

export function useApp(): AppContextValue {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider.');
    return ctx;
}
