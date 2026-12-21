import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ChevronDown, ChevronRight, CircleCheck, CircleX, Ellipsis, Undo2 } from 'lucide-react';
import type { AssessmentResult, ScoreResultDto } from '../../api/types';
import { Button, Dialog, IconButton } from '../../components/ui';
import { formatDate, formatDecimal } from '../../lib/format';
import { gradeLabel } from '../../lib/gradeLabel';
import { t } from '../../i18n';

type Sheet = 'menu' | 'detail' | 'confirm' | null;

const BackButton = () => {
    const navigate = useNavigate();
    return (
        <IconButton label={t('Kembali')} onClick={() => navigate('/assessments')}>
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
    );
};

/** Lembar penilaian yang masih draf, tata letak ponsel. */
export function PhoneDraftSheet({
    studentName,
    info,
    hint,
    status,
    banners,
    ayahList,
    preview,
    passThreshold,
    scorePanel,
    notesField,
    fontControls,
    canUndo,
    busy,
    blocked,
    onUndo,
    onPrepareFinalize,
    onFinalize,
    onCancelDraft,
}: {
    studentName: string;
    info: string;
    hint: string;
    status: ReactNode;
    banners: ReactNode;
    ayahList: ReactNode;
    preview: ScoreResultDto | null;
    passThreshold: string;
    scorePanel: ReactNode;
    notesField: ReactNode;
    fontControls: ReactNode;
    canUndo: boolean;
    busy: boolean;
    blocked: boolean;
    onUndo: () => void;
    /** Simpan draf lebih dulu supaya nilai di konfirmasi sudah mutakhir. */
    onPrepareFinalize: () => void;
    onFinalize: () => Promise<void>;
    onCancelDraft: () => void;
}) {
    const [sheet, setSheet] = useState<Sheet>(null);
    const close = () => setSheet(null);
    const score = preview ? formatDecimal(preview.displayScore, { trimZeros: true }) : '';

    const askFinalize = () => {
        onPrepareFinalize();
        setSheet('confirm');
    };

    const menuItem = (icon: ReactNode, label: string, run: () => void, disabled = false) => (
        <button type="button" className="sheet-option" disabled={disabled} onClick={run}>
            {icon}
            <span>{label}</span>
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
    );

    return (
        <div className="phone-shell phone-sheet">
            <header className="phone-bar">
                <BackButton />
                <div>
                    <h1>{t('Penilaian · {0}', studentName)}</h1>
                    {status}
                </div>
                <IconButton label={t('Pilihan penilaian')} onClick={() => setSheet('menu')}>
                    <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
            </header>

            <main className="workspace-body">
                {banners}
                <div className="row-between">
                    <strong className="phone-sheet-info">{info}</strong>
                    {fontControls}
                </div>
                <p className="phone-sheet-hint">{hint}</p>
                <section className="card" aria-label={t('Lembar ayat')}>{ayahList}</section>
            </main>

            <footer className="phone-score-bar">
                <button type="button" className="phone-score" onClick={() => setSheet('detail')}>
                    <span className="tnum">{preview ? `${score} · ${gradeLabel(preview)}` : '—'}</span>
                    <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <IconButton label={t('Urungkan')} disabled={!canUndo} onClick={onUndo}>
                    <Undo2 size={20} strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
                <Button variant="primary" disabled={busy || blocked} onClick={askFinalize}>
                    {t('Selesai')}
                </Button>
            </footer>

            <Dialog open={sheet === 'menu'} closable onClose={close} title={t('Pilihan penilaian')}>
                {menuItem(<Undo2 size={20} strokeWidth={1.75} aria-hidden="true" />, t('Urungkan'), () => { close(); onUndo(); }, !canUndo)}
                {menuItem(<CircleX size={20} strokeWidth={1.75} aria-hidden="true" />, t('Batalkan penilaian'), () => { close(); onCancelDraft(); }, busy)}
                {menuItem(<CircleCheck size={20} strokeWidth={1.75} aria-hidden="true" />, t('Selesai dan simpan nilai'), askFinalize, busy || blocked)}
            </Dialog>

            <Dialog
                open={sheet === 'detail'}
                closable
                onClose={close}
                title={t('Rincian nilai')}
                actions={<Button variant="primary" onClick={close}>{t('Simpan catatan')}</Button>}
            >
                {scorePanel}
                {notesField}
            </Dialog>

            <Dialog
                open={sheet === 'confirm'}
                closable
                closeDisabled={busy}
                onClose={close}
                title={t('Selesaikan penilaian?')}
                actions={
                    <>
                        <Button variant="secondary" disabled={busy} onClick={close}>{t('Kembali')}</Button>
                        <Button
                            variant="primary"
                            disabled={busy || blocked}
                            // Galat tampil di halaman, jadi lembar ditutup apa pun hasilnya
                            onClick={() => void onFinalize().finally(close)}
                        >
                            {busy ? t('Menyimpan…') : t('Simpan nilai')}
                        </Button>
                    </>
                }
            >
                <p className="phone-sheet-hint">{t('Nilai akhir · {0}', studentName)}</p>
                {preview && (
                    <div className="row-inline" style={{ gap: 12 }}>
                        <span className="tnum phone-final-score">{score}</span>
                        <span>{gradeLabel(preview)} · {t('batas lulus')} {formatDecimal(passThreshold, { trimZeros: true })}</span>
                    </div>
                )}
                <p className="phone-sheet-hint">{info}</p>
            </Dialog>
        </div>
    );
}

/** Nilai yang sudah final, tata letak ponsel. */
export function PhoneFinalSheet({
    result,
    banners,
    scorePanel,
    onRevise,
    onVoid,
}: {
    result: AssessmentResult;
    banners: ReactNode;
    scorePanel: ReactNode;
    onRevise: () => void;
    onVoid: () => void;
}) {
    return (
        <div className="phone-shell phone-sheet">
            <header className="phone-bar">
                <BackButton />
                <div>
                    <h1>{result.student.name}</h1>
                    <p className="tnum">{gradeLabel(result.result)} · {formatDate(result.finalizedAt)}</p>
                </div>
            </header>
            <main className="workspace-body">
                {banners}
                <p className="phone-sheet-hint">{result.activity.name} · {result.rubric.name}</p>
                {scorePanel}
                {result.notes && (
                    <section className="card card-compact">
                        <h2 className="card-title">{t('Catatan penilaian')}</h2>
                        <p>{result.notes}</p>
                    </section>
                )}
                {!result.voided && <Button variant="secondary" onClick={onVoid}>{t('Batalkan nilai')}</Button>}
            </main>
            {!result.voided && (
                <footer className="phone-score-bar">
                    <Button variant="primary" onClick={onRevise}>{t('Ubah nilai (revisi)')}</Button>
                </footer>
            )}
        </div>
    );
}
