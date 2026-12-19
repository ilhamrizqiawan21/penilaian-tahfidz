import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AppShell } from '../../components/layout/AppShell';
import { PageHeader } from '../../components/ui';

export type SettingsTabKey = 'general' | 'kinds' | 'audit' | 'about';

const TABS: { key: SettingsTabKey; to: string; label: string }[] = [
    { key: 'general', to: '/settings/general', label: 'Umum' },
    { key: 'kinds', to: '/settings/kinds', label: 'Setoran dan kelancaran' },
    { key: 'audit', to: '/settings/audit', label: 'Riwayat perubahan' },
    { key: 'about', to: '/settings/about', label: 'Tentang aplikasi' },
];

export function SettingsLayout({
    active,
    children,
}: {
    active: SettingsTabKey;
    children: ReactNode;
}) {
    const activeLabel = TABS.find((t) => t.key === active)?.label ?? 'Pengaturan';
    return (
        <AppShell
            crumbs={[
                { label: 'Lainnya' },
                { label: 'Pengaturan', to: '/settings/general' },
                { label: activeLabel },
            ]}
            showGroupPicker={false}
        >
            <PageHeader title="Pengaturan" subtitle="Berlaku untuk seluruh aplikasi di komputer ini." />
            <nav className="tabs-bar" aria-label="Tab pengaturan">
                {TABS.map((t) => (
                    <Link
                        key={t.key}
                        to={t.to}
                        className={t.key === active ? 'tab-link is-active' : 'tab-link'}
                        aria-current={t.key === active ? 'page' : undefined}
                    >
                        {t.label}
                    </Link>
                ))}
            </nav>
            {children}
        </AppShell>
    );
}
