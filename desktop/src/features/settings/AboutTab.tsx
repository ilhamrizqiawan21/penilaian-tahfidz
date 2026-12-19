import { useEffect, useState } from 'react';
import { app_info, quran_attribution } from '../../api/client';
import type { AppInfo } from '../../api/types';
import { QURAN_SOURCE, readableNotice } from '../../lib/quranSource';
import { SettingsLayout } from './SettingsLayout';
import { BrandMark, Card, Field, TextInput } from '../../components/ui';

export function AboutSettingsTab() {
    const [info, setInfo] = useState<AppInfo | null>(null);
    const [attribution, setAttribution] = useState<{ text: string; url: string } | null>(null);

    useEffect(() => {
        app_info().then(setInfo).catch(() => {});
        quran_attribution().then(setAttribution).catch(() => {});
    }, []);

    return (
        <SettingsLayout active="about">
            <div style={{ display: 'grid', gridTemplateColumns: '400px minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
                <Card title="Aplikasi">
                    <div className="row-inline" style={{ gap: 12 }}>
                        <BrandMark />
                        <div>
                            <div style={{ fontSize: 16, fontWeight: 700 }}>{info?.appName ?? 'Mutaba’ah Tahfidz'}</div>
                            <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                {info ? `Versi ${info.version} · data versi ${info.schemaVersion}` : 'Memuat info aplikasi…'}
                            </div>
                        </div>
                    </div>
                    <Field label="Folder data" htmlFor="about-path">
                        <TextInput
                            id="about-path"
                            value={info?.dataPath ?? '—'}
                            readOnly
                            disabled
                        />
                    </Field>
                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                        Aplikasi bekerja tanpa internet dan tidak mengirim data ke mana pun.
                    </p>
                </Card>

                <Card title="Sumber dan lisensi">
                    <div>
                        <div className="row-between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', gap: 12, alignItems: 'flex-start' }}>
                            <div>
                                <div style={{ fontSize: 14, fontWeight: 500 }}>Teks Al-Qur’an</div>
                                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    {QURAN_SOURCE}
                                </div>
                                {attribution && (
                                    <details style={{ marginTop: 6, fontSize: 12, color: 'var(--muted-foreground)' }}>
                                        <summary style={{ cursor: 'pointer' }}>Naskah lisensi lengkap</summary>
                                        <p lang="en" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                                            {readableNotice(attribution.text)}
                                        </p>
                                    </details>
                                )}
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>CC BY 3.0</span>
                        </div>
                        {[
                            ['Plus Jakarta Sans', 'Huruf antarmuka · dibundel offline', 'OFL 1.1'],
                            ['Amiri Quran', 'Huruf ayat · dibundel offline', 'OFL 1.1'],
                            ['Lucide', 'Ikon antarmuka', 'ISC'],
                            ['Tauri, SQLite, React', 'Kerangka aplikasi', 'MIT / Apache 2.0'],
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
