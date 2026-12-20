import { useEffect, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { ExternalLink } from 'lucide-react';
import { app_info, quran_attribution } from '../../api/client';
import type { AppInfo } from '../../api/types';
import { readableNotice } from '../../lib/quranSource';
import { SettingsLayout } from './SettingsLayout';
import { BrandMark, Button, Card, Field, InfoBanner, TextInput } from '../../components/ui';
import { msg, t } from '../../i18n';

/** Harus sama dengan daftar izin di src-tauri/capabilities/default.json. */
const RELEASES_URL = 'https://github.com/ilhamrizqiawan21/penilaian-tahfidz/releases';
const TANZIL_URL = 'https://tanzil.net/';
const AUTHOR = 'Ilham Rizqiawan, S.Pd.';
const AUTHOR_CONTACTS = [
    { label: msg('WhatsApp'), text: '0895802329062', url: 'https://wa.me/62895802329062' },
    { label: msg('Situs'), text: 'ilham.didzacorp.com', url: 'https://ilham.didzacorp.com/' },
];

export function AboutSettingsTab() {
    const [info, setInfo] = useState<AppInfo | null>(null);
    const [attribution, setAttribution] = useState<{ text: string; url: string } | null>(null);

    const [linkError, setLinkError] = useState<string | null>(null);

    const openLink = (url: string) => {
        setLinkError(null);
        openUrl(url).catch(() => setLinkError(t('Peramban tidak dapat dibuka. Buka alamat ini secara manual: {0}', url)));
    };

    useEffect(() => {
        app_info().then(setInfo).catch(() => {});
        quran_attribution().then(setAttribution).catch(() => {});
    }, []);

    return (
        <SettingsLayout active="about">
            <div style={{ display: 'grid', gridTemplateColumns: '400px minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
                <Card title={t('Aplikasi')}>
                    <div className="row-inline" style={{ gap: 12 }}>
                        <BrandMark />
                        <div>
                            <div style={{ fontSize: 16, fontWeight: 700 }}>{info?.appName ?? 'Mutaba’ah Tahfidz'}</div>
                            <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                {info ? t('Versi {0}', info.version) : t('Memuat info aplikasi…')}
                            </div>
                        </div>
                    </div>
                    <Field label={t('Folder data')} htmlFor="about-path">
                        <TextInput
                            id="about-path"
                            value={info?.dataPath ?? '—'}
                            readOnly
                            disabled
                        />
                    </Field>
                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                        {t('Aplikasi bekerja tanpa internet dan tidak mengirim data ke mana pun.')}
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                        {t('Versi terbaru diunduh dari GitHub. Cadangkan data sebelum memperbarui.')}
                    </p>
                    <Button variant="secondary" icon={<ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />} onClick={() => openLink(RELEASES_URL)}>
                        {t('Buka halaman unduhan')}
                    </Button>
                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, fontSize: 13 }}>
                        <div style={{ fontWeight: 600 }}>© 2026 {AUTHOR}</div>
                        <div style={{ color: 'var(--muted-foreground)' }}>{t('Pembuat aplikasi')}</div>
                        {AUTHOR_CONTACTS.map((contact) => (
                            <div key={contact.url} style={{ marginTop: 4 }}>
                                {t(contact.label)}:{' '}
                                <a
                                    href={contact.url}
                                    style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                                    onClick={(e) => {
                                        e.preventDefault();
                                        openLink(contact.url);
                                    }}
                                >
                                    {contact.text}
                                </a>
                            </div>
                        ))}
                    </div>
                    {linkError && <InfoBanner tone="error">{linkError}</InfoBanner>}
                </Card>

                <Card title={t('Lisensi')}>
                    <div>
                        <div className="row-between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', gap: 12, alignItems: 'flex-start' }}>
                            <div>
                                <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Teks Al-Qur’an')}</div>
                                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    Tanzil Project ·{' '}
                                    <a
                                        href={TANZIL_URL}
                                        style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                                        onClick={(e) => {
                                            e.preventDefault();
                                            openLink(TANZIL_URL);
                                        }}
                                    >
                                        tanzil.net
                                    </a>
                                </div>
                                {attribution && (
                                    <details style={{ marginTop: 6, fontSize: 12, color: 'var(--muted-foreground)' }}>
                                        <summary style={{ cursor: 'pointer' }}>{t('Isi lisensi')}</summary>
                                        <p lang="en" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                                            {readableNotice(attribution.text)}
                                        </p>
                                    </details>
                                )}
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>CC BY 3.0</span>
                        </div>
                        {[
                            ['Plus Jakarta Sans', t('Huruf antarmuka'), 'OFL 1.1'],
                            ['Amiri Quran', t('Huruf ayat'), 'OFL 1.1'],
                            ['Lucide', t('Ikon antarmuka'), 'ISC'],
                            ['Tauri, SQLite, React', t('Kerangka aplikasi'), 'MIT / Apache 2.0'],
                        ].map(([title, desc, lic], i, arr) => (
                            <div
                                key={title}
                                className="row-between"
                                style={{
                                    padding: '10px 0',
                                    borderBottom: i === arr.length - 1 ? 0 : '1px solid var(--border)',
                                    gap: 12,
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: 14, fontWeight: 500 }}>{title}</div>
                                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{desc}</div>
                                </div>
                                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
                                    {lic}
                                </span>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
        </SettingsLayout>
    );
}
