import type { Annotation, Ayah } from '../../api/types';
import { splitOpening } from '../../lib/quranText';
import { t } from '../../i18n';

export type MarkTarget = { anchor: HTMLElement; ayahKey: string; wordId: string | null; title: string };

/** Teks ayat penilaian; kata dan nomor ayat dapat diketuk untuk menandai kesalahan. */
export function AyahList({
    ayahs,
    markedMap,
    canMark,
    target,
    ruleNames,
    onMark,
}: {
    ayahs: Ayah[];
    /** Kunci `ayat|idKata`; idKata kosong berarti kesalahan satu ayat. */
    markedMap: ReadonlyMap<string, Annotation[]>;
    canMark: boolean;
    target: MarkTarget | null;
    ruleNames: (marks: Annotation[]) => string;
    onMark: (target: MarkTarget) => void;
}) {
    return (
        <div>
            {ayahs.map((ayah) => {
                const ayahMarks = markedMap.get(`${ayah.key}|`) ?? [];
                const { opening, body } = splitOpening(ayah.words);
                return (
                    <div key={ayah.key} className="ayah-block" lang="ar" dir="rtl">
                        {opening && <div className="surah-opening">{opening}</div>}
                        <div className="ayah-flow">
                            {body.map((w) => {
                                const wMarks = markedMap.get(`${ayah.key}|${w.id}`) ?? [];
                                return (
                                    <button
                                        key={w.id}
                                        type="button"
                                        disabled={!canMark}
                                        className={wMarks.length > 0 ? 'word-token is-marked' : 'word-token'}
                                        onClick={(e) => onMark({
                                            anchor: e.currentTarget, ayahKey: ayah.key, wordId: w.id, title: w.text,
                                        })}
                                        aria-haspopup="menu"
                                        aria-expanded={target?.ayahKey === ayah.key && target.wordId === w.id}
                                        title={wMarks.length > 0 ? ruleNames(wMarks) : undefined}
                                    >
                                        {w.text}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                disabled={!canMark}
                                className={ayahMarks.length > 0 ? 'ayah-marker is-marked' : 'ayah-marker'}
                                onClick={(e) => onMark({
                                    anchor: e.currentTarget, ayahKey: ayah.key, wordId: null, title: t('Ayat {0}', ayah.number),
                                })}
                                aria-haspopup="menu"
                                aria-expanded={target?.ayahKey === ayah.key && target.wordId === null}
                                aria-label={t('Ayat {0}', ayah.number)}
                                title={ayahMarks.length > 0 ? ruleNames(ayahMarks) : undefined}
                            >
                                {ayah.number}
                            </button>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
