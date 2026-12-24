import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppShell } from '../../components/layout/AppShell';
import { PageHeader } from '../../components/ui';
import { msg, t } from '../../i18n';

export type SettingsTabKey = 'general' | 'kinds' | 'audit' | 'about';

const TABS: { key: SettingsTabKey; to: string; label: string }[] = [
    { key: 'general', to: '/settings/general', label: msg('Umum') },
    { key: 'kinds', to: '/settings/kinds', label: msg('Setoran dan kelancaran') },
    { key: 'audit', to: '/settings/audit', label: msg('Riwayat perubahan') },
    { key: 'about', to: '/settings/about', label: msg('Tentang aplikasi') },
];

export function SettingsLayout({
    active,
    children,
}: {
    active: SettingsTabKey;
    children: ReactNode;
}) {
    // Di ponsel tab digulung ke samping; tab yang aktif harus tetap terlihat.
    const tabsRef = useRef<HTMLElement>(null);
    useEffect(() => {
        tabsRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [active]);

    const activeLabel = t(TABS.find((tab) => tab.key === active)?.label ?? msg('Pengaturan'));
    return (
        <AppShell
            crumbs={[
                { label: t('Lainnya') },
                { label: t('Pengaturan'), to: '/settings/general' },
                { label: activeLabel },
            ]}
            showGroupPicker={false}
        >
            <PageHeader title={t('Pengaturan')} subtitle={t('Berlaku untuk seluruh aplikasi di komputer ini.')} />
            <nav ref={tabsRef} className="tabs-bar" aria-label={t('Tab pengaturan')}>
                {TABS.map((tab) => (
                    <Link
                        key={tab.key}
                        to={tab.to}
                        className={tab.key === active ? 'tab-link is-active' : 'tab-link'}
                        aria-current={tab.key === active ? 'page' : undefined}
                    >
                        {t(tab.label)}
                    </Link>
                ))}
            </nav>
            {children}
        </AppShell>
    );
}
