import { useCallback, useEffect, useMemo, useState } from 'react';
import { splitOpening } from '../../lib/quranText';
import { ChevronLeft, ChevronRight, Minus, Plus, Search } from 'lucide-react';
import { quran_attribution, quran_ayahs, quran_juz, quran_page } from '../../api/client';
import type { JuzInfo, QuranPage as QuranPageData } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Card,
    ErrorState,
    IconButton,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { describeApiError } from '../../lib/errors';

export function QuranPage() {
    const { surahs, settings, saveSettings } = useApp();
    const [browseMode, setBrowseMode] = useState<'surah' | 'juz' | 'page'>('surah');
    const [query, setQuery] = useState('');
    const [juzList, setJuzList] = useState<JuzInfo[]>([]);
    const [pageNum, setPageNum] = useState(1);
    const [focusSurah, setFocusSurah] = useState<number | null>(null);
    const [pageData, setPageData] = useState<QuranPageData | null>(null);
    const [attribution, setAttribution] = useState<{ text: string; url: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        quran_juz().then(setJuzList).catch(() => {});
        quran_attribution().then(setAttribution).catch(() => {});
    }, []);

    const loadPage = useCallback(async (num: number) => {
        const clamped = Math.min(604, Math.max(1, num));
        setLoading(true);
        setError(null);
        try {
            const res = await quran_page({ page: clamped });
            setPageData(res);
            setPageNum(res.page);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        quran_page({ page: pageNum })
            .then((res) => {
                if (!active) return;
                setPageData(res);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(describeApiError(err).message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [pageNum]);

    const filteredSurahs = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return surahs;
        return surahs.filter(
            (s) =>
                s.nameLocal.toLowerCase().includes(q) ||
                s.nameLatin.toLowerCase().includes(q) ||
                String(s.number).includes(q),
        );
    }, [surahs, query]);

    // Judul: surah yang dipilih (bila ada di halaman ini), lalu surah yang dimulai di halaman ini, lalu ayat pertama.
    const surahsOnPage = new Set(pageData?.ayahs.map((a) => a.surah) ?? []);
    const currentSurahNum = (focusSurah !== null && surahsOnPage.has(focusSurah) ? focusSurah : null)
        ?? pageData?.surahsStarting[0]
        ?? pageData?.ayahs[0]?.surah
        ?? 1;
    const currentSurah = surahs.find((s) => s.number === currentSurahNum);
    const currentJuz = pageData?.ayahs[0]?.juz ?? 1;
    const quranSize = settings?.quranFontSize ?? 28;

    const jumpToSurah = async (surahNumber: number) => {
        try {
            const list = await quran_ayahs({ range: { start: `${surahNumber}:1`, end: `${surahNumber}:1` } });
            if (list[0]) {
                setFocusSurah(surahNumber);
                setPageNum(list[0].page);
            }
        } catch (err) {
            setError(describeApiError(err).message);
        }
    };

    const jumpToJuz = async (startKey: string) => {
        try {
            const list = await quran_ayahs({ range: { start: startKey, end: startKey } });
            if (list[0]) setPageNum(list[0].page);
        } catch (err) {
            setError(describeApiError(err).message);
        }
    };

    const changeFontSize = (delta: number) => {
        const next = Math.min(40, Math.max(22, quranSize + delta));
        void saveSettings({ quranFontSize: next });
    };

    return (
        <AppShell
            crumbs={[
                { label: 'Halaqah' },
                { label: 'Al-Qur’an' },
                ...(currentSurah ? [{ label: currentSurah.nameLocal }] : []),
            ]}
            showGroupPicker={false}
        >
            <div className="split-master" style={{ flex: 1 }}>
                <Card compact className="stack-sm">
                    <SegmentedControl
                        ariaLabel="Navigasi Al-Qur’an"
                        fullWidth
                        value={browseMode}
                        onChange={setBrowseMode}
                        options={[
                            { value: 'surah', label: 'Surah' },
                            { value: 'juz', label: 'Juz' },
                            { value: 'page', label: 'Halaman' },
                        ]}
                    />

                    {browseMode === 'surah' && (
                        <>
                            <TextInput
                                size="sm"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Cari surah"
                                icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                                aria-label="Cari surah"
                            />
                            <div style={{ maxHeight: 520, overflowY: 'auto' }}>
                                {filteredSurahs.map((s) => (
                                    <button
                                        key={s.number}
                                        type="button"
                                        className={s.number === currentSurahNum ? 'side-list-item is-active' : 'side-list-item'}
                                        style={{ padding: '7px 8px' }}
                                        onClick={() => void jumpToSurah(s.number)}
                                    >
                                        <span className="row-inline" style={{ gap: 8, minWidth: 0 }}>
                                            <span className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)', width: 22, textAlign: 'right' }}>
                                                {s.number}
                                            </span>
                                            <span style={{ fontSize: 13, fontWeight: s.number === currentSurahNum ? 600 : 500 }}>
                                                {s.nameLocal}
                                            </span>
                                        </span>
                                        <span className="tnum" style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                                            {s.ayahCount} ayat
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </>
                    )}

                    {browseMode === 'juz' && (
                        <div style={{ maxHeight: 560, overflowY: 'auto' }}>
                            {juzList.map((j) => (
                                <button
                                    key={j.number}
                                    type="button"
                                    className={j.number === currentJuz ? 'side-list-item is-active' : 'side-list-item'}
                                    style={{ padding: '7px 8px' }}
                                    onClick={() => void jumpToJuz(j.start)}
                                >
                                    <span style={{ fontSize: 13, fontWeight: j.number === currentJuz ? 600 : 500 }}>
                                        Juz {j.number}
                                    </span>
                                    <span className="tnum" style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                                        {j.ayahCount} ayat
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}

                    {browseMode === 'page' && (
                        <div className="stack-sm">
                            <TextInput
                                type="number"
                                min={1}
                                max={604}
                                value={String(pageNum)}
                                onChange={(e) => {
                                    const n = Number(e.target.value);
                                    if (n >= 1 && n <= 604) setPageNum(n);
                                }}
                                aria-label="Nomor halaman mushaf (1–604)"
                            />
                            <p className="helper-footer">Masukkan nomor halaman 1 sampai 604.</p>
                        </div>
                    )}
                </Card>

                <Card>
                    <div className="toolbar" style={{ paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                        <div>
                            <h1 style={{ fontSize: 16, fontWeight: 600 }}>
                                {currentSurah ? currentSurah.nameLocal : `Halaman ${pageNum}`}
                            </h1>
                            {currentSurah && (
                                <p className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    Surah ke-{currentSurah.number} · {currentSurah.ayahCount} ayat ·{' '}
                                    {currentSurah.revelation === 'meccan' ? 'Makkiyah' : 'Madaniyah'} · juz {currentJuz}
                                </p>
                            )}
                        </div>
                        <div className="row-inline" style={{ gap: 12 }}>
                            <div className="row-inline" style={{ gap: 6 }}>
                                <IconButton label="Halaman sebelumnya" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>
                                    <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                                <span className="tnum" style={{ fontSize: 13, fontWeight: 600, minWidth: 88, textAlign: 'center' }}>
                                    Halaman {pageNum}
                                </span>
                                <IconButton label="Halaman berikutnya" disabled={pageNum >= 604} onClick={() => setPageNum((p) => p + 1)}>
                                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                            </div>
                            <div className="row-inline" style={{ gap: 6 }}>
                                <IconButton label="Perkecil huruf Arab" disabled={quranSize <= 22} onClick={() => changeFontSize(-2)}>
                                    <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                                <span className="tnum" style={{ fontSize: 13, color: 'var(--muted-foreground)', minWidth: 24, textAlign: 'center' }}>
                                    {quranSize}
                                </span>
                                <IconButton label="Perbesar huruf Arab" disabled={quranSize >= 40} onClick={() => changeFontSize(2)}>
                                    <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                            </div>
                        </div>
                    </div>

                    {loading && <SkeletonRows count={8} label="Memuat halaman mushaf…" />}
                    {error && !loading && (
                        <ErrorState title="Halaman Al-Qur’an gagal dimuat" message={error} onRetry={() => void loadPage(pageNum)} />
                    )}
                    {!loading && !error && pageData && (
                        <div className="stack-md" lang="ar" dir="rtl">
                            {pageData.ayahs.map((ayah) => {
                                const startsHere = pageData.surahsStarting.includes(ayah.surah) && ayah.number === 1;
                                const sMeta = startsHere ? surahs.find((s) => s.number === ayah.surah) : undefined;
                                const { opening, body } = splitOpening(ayah.words);
                                return (
                                    <div key={ayah.key} className="ayah-block">
                                        {sMeta && (
                                            <div className="surah-heading">
                                                <span className="surah-heading-arabic">{sMeta.nameArabic}</span>
                                                <span className="surah-heading-local" dir="ltr">{sMeta.number}. {sMeta.nameLocal}</span>
                                            </div>
                                        )}
                                        {opening && <div className="surah-opening">{opening}</div>}
                                        <p className="quran-text">
                                            {body.map((w) => w.text).join(' ')}{' '}
                                            <span className="ayah-marker" style={{ verticalAlign: 'middle' }}>
                                                {ayah.number}
                                            </span>
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <p style={{ fontSize: 11, color: 'var(--muted-foreground)', textAlign: 'center', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        {attribution ? `${attribution.text} · ${attribution.url}` : 'Teks Al-Qur’an dari dataset lokal aplikasi'}
                    </p>
                </Card>
            </div>
        </AppShell>
    );
}
