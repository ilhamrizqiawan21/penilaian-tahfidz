import { Button, Dialog } from '../../components/ui';
import { t } from '../../i18n';

/** Draf di penyimpanan berbeda dengan isian di layar: guru memilih yang dipakai. */
export function ConflictDialog({
    open,
    mine,
    saved,
    onClose,
    onUseSaved,
}: {
    open: boolean;
    /** Jumlah tanda kesalahan pada isian di layar. */
    mine: number;
    /** Jumlah tanda pada draf tersimpan, bila salinannya sudah diterima. */
    saved: number | undefined;
    onClose: () => void;
    onUseSaved: () => void;
}) {
    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={t('Draf tersimpan berbeda dengan isian Anda')}
            maxWidth={500}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        {t('Pertahankan isian saya')}
                    </Button>
                    <Button variant="primary" onClick={onUseSaved}>
                        {t('Pakai draf tersimpan')}
                    </Button>
                </>
            }
        >
            <div className="stack-sm" style={{ fontSize: 13 }}>
                <p style={{ color: 'var(--muted-foreground)' }}>
                    {t('Isian Anda memiliki')} {mine} {t('tanda kesalahan.')} {saved !== undefined && t('Draf tersimpan memiliki {0} tanda.', saved)}
                </p>
                <p>
                    {t('Bila memakai draf tersimpan, isian Anda di sini akan hilang.')}
                </p>
            </div>
        </Dialog>
    );
}
