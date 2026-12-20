import { useId, useState } from 'react';
import { Languages } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { LANGUAGES, t, type Language } from '../../i18n';

/** Pilihan bahasa aplikasi. Disimpan di pengaturan karena rekap dan ekspor juga memakainya. */
export function LanguageSwitch() {
    const { settings, saveSettings } = useApp();
    const id = useId();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    const change = async (language: Language) => {
        setBusy(true);
        setFailed(false);
        try {
            await saveSettings({ language });
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="row-inline" style={{ gap: 8 }}>
            {failed && (
                <span role="alert" style={{ fontSize: 12, color: 'var(--destructive)' }}>
                    {t('Bahasa gagal disimpan. Coba lagi.')}
                </span>
            )}
            <div className="topbar-group-select">
                <Languages size={16} strokeWidth={1.75} style={{ color: 'var(--muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
                <label htmlFor={id} className="sr-only">{t('Pilih bahasa')}</label>
                <select
                    id={id}
                    value={settings?.language ?? 'id'}
                    disabled={busy || !settings}
                    onChange={(e) => void change(e.target.value as Language)}
                >
                    {LANGUAGES.map((l) => (
                        <option key={l.value} value={l.value} lang={l.value}>{l.label}</option>
                    ))}
                </select>
            </div>
        </div>
    );
}
