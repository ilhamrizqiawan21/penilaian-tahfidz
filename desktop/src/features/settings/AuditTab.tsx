import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { audit_events_list } from '../../api/client';
import type { AuditCategory, AuditEvent } from '../../api/types';
import { SettingsLayout } from './SettingsLayout';
import {
    Button,
    EmptyState,
    ErrorState,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { formatDateTimeShort } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { useApp } from '../../state/AppContext';
import { t } from '../../i18n';

type FilterCat = 'all' | AuditCategory;

export function AuditSettingsTab() {
    const { settings } = useApp();
    const [category, setCategory] = useState<FilterCat>('all');
    const [query, setQuery] = useState('');
    const [items, setItems] = useState<AuditEvent[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadEvents = useCallback(async (cursor?: string) => {
        if (cursor) setLoadingMore(true);
        else {
            setLoading(true);
            setError(null);
        }
        try {
            const res = await audit_events_list({
                category: category === 'all' ? undefined : category,
                query: query.trim() || undefined,
                cursor,
                limit: 50,
            });
            setItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
            setNextCursor(res.nextCursor);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [category, query]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadEvents();
        }, query ? 200 : 0);
        return () => window.clearTimeout(timer);
    }, [loadEvents, query, settings?.language]);

    return (
        <SettingsLayout active="audit">
            <div className="toolbar">
                <SegmentedControl
                    ariaLabel={t('Filter riwayat perubahan')}
                    value={category}
                    onChange={setCategory}
                    options={[
                        { value: 'all', label: t('Semua') },
                        { value: 'recitation', label: t('Setoran') },
                        { value: 'assessment', label: t('Penilaian') },
                        { value: 'student', label: t('Santri') },
                        { value: 'backup', label: t('Cadangan') },
                    ]}
                />
                <div style={{ width: 240, maxWidth: '100%' }}>
                    <TextInput
                        size="sm"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('Cari santri atau perubahan')}
                        icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                        aria-label={t('Cari riwayat')}
                    />
                </div>
            </div>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label={t('Memuat riwayat perubahan…')} />
                </section>
            )}
            {error && !loading && (
                <ErrorState title={t('Riwayat perubahan gagal dimuat')} message={error} onRetry={() => void loadEvents()} />
            )}
            {!loading && !error && items.length === 0 && (
                <EmptyState
                    icon={<History size={20} strokeWidth={1.75} />}
                    title={t('Belum ada riwayat perubahan')}
                    description={t('Perubahan setoran, penilaian, data santri, dan pencadangan akan tercatat otomatis di sini.')}
                />
            )}
            {!loading && !error && items.length > 0 && (
                <section className="card card-flush">
                    <div className="table-wrap">
                        <table className="data-table is-cards is-audit">
                            <thead>
                                <tr>
                                    <th style={{ width: 148 }}>{t('Waktu')}</th>
                                    <th>{t('Perubahan')}</th>
                                    <th style={{ width: 240 }}>{t('Alasan')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((ev) => (
                                    <tr key={ev.id}>
                                        <td className="col-muted tnum">{formatDateTimeShort(ev.at)}</td>
                                        <td style={ev.subject ? { paddingBlock: 8 } : undefined}>
                                            {ev.subject && <div style={{ fontWeight: 500 }}>{ev.subject}</div>}
                                            <div className={ev.subject ? 'col-muted' : undefined}>{ev.summary}</div>
                                        </td>
                                        <td className={ev.reason ? 'col-muted' : 'col-muted phone-hide'}>{ev.reason || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {nextCursor && (
                        <div style={{ padding: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center' }}>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={loadingMore}
                                onClick={() => void loadEvents(nextCursor)}
                            >
                                {loadingMore ? t('Memuat…') : t('Muat lebih banyak')}
                            </Button>
                        </div>
                    )}
                </section>
            )}
            <p className="helper-footer">
                {t('Riwayat tidak bisa diubah atau dihapus. Setoran yang dibatalkan tetap tercatat di sini beserta alasannya.')}
            </p>
        </SettingsLayout>
    );
}
