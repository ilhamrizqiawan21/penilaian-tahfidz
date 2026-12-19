import { useEffect, useState } from 'react';
import { student_create, student_update } from '../../api/client';
import type { Group, Student } from '../../api/types';
import { describeApiError } from '../../lib/errors';
import { Button, Dialog, Field, InfoBanner, Select, Textarea, TextInput } from '../../components/ui';

export function StudentDialog({
    open,
    onClose,
    groups,
    defaultGroupId,
    suggestedCode,
    editing,
    onSaved,
}: {
    open: boolean;
    onClose: () => void;
    groups: Group[];
    defaultGroupId: string;
    suggestedCode: string;
    editing?: Student | null;
    onSaved: (student: Student) => void;
}) {
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [gender, setGender] = useState<string>('');
    const [groupId, setGroupId] = useState('');
    const [guardianName, setGuardianName] = useState('');
    const [guardianPhone, setGuardianPhone] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fields, setFields] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setError(null);
            setFields({});
            if (editing) {
                setName(editing.name);
                setCode(editing.code);
                setGender(editing.gender ?? '');
                setGroupId(editing.groups[0]?.id ?? '');
                setGuardianName(editing.guardianName ?? '');
                setGuardianPhone(editing.guardianPhone ?? '');
                setNotes(editing.notes ?? '');
            } else {
                setName('');
                setCode(suggestedCode);
                setGender('');
                setGroupId(defaultGroupId || groups[0]?.id || '');
                setGuardianName('');
                setGuardianPhone('');
                setNotes('');
            }
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open, editing, defaultGroupId, groups, suggestedCode]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setFields({});
        if (!name.trim()) {
            setFields({ name: 'Nama santri wajib diisi.' });
            return;
        }
        if (!code.trim()) {
            setFields({ code: 'Kode santri wajib diisi.' });
            return;
        }

        const payload = {
            name: name.trim(),
            code: code.trim(),
            gender: gender === 'male' ? 'male' as const : gender === 'female' ? 'female' as const : null,
            guardianName: guardianName.trim() || null,
            guardianPhone: guardianPhone.trim() || null,
            notes: notes.trim() || null,
            groupIds: groupId ? [groupId] : [],
        };

        setSaving(true);
        try {
            const saved = editing
                ? await student_update({ id: editing.id, ...payload })
                : await student_create(payload);
            onSaved(saved);
            onClose();
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.fields) setFields(adv.fields);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={saving}
            title={editing ? 'Ubah data santri' : 'Tambah santri'}
            maxWidth={460}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={saving}>Batal</Button>
                    <Button type="submit" form="student-dialog-form" variant="primary" disabled={saving}>
                        {saving ? 'Menyimpan…' : 'Simpan santri'}
                    </Button>
                </>
            }
        >
            <form id="student-dialog-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                <Field label="Nama lengkap" htmlFor="st-name" error={fields.name}>
                    <TextInput
                        id="st-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Sesuai buku induk"
                        hasError={Boolean(fields.name)}
                    />
                </Field>
                <div className="form-grid-2">
                    <Field
                        label="Kode santri"
                        htmlFor="st-code"
                        helper={editing ? undefined : 'Terisi otomatis, boleh diganti'}
                        error={fields.code}
                    >
                        <TextInput
                            id="st-code"
                            className="tnum"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            hasError={Boolean(fields.code)}
                        />
                    </Field>
                    <Field label="Halaqah" htmlFor="st-group">
                        <Select id="st-group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                            <option value="">Belum masuk halaqah</option>
                            {groups.map((g) => (
                                <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                        </Select>
                    </Field>
                </div>
                <div className="form-grid-2">
                    <Field label="Nama wali" htmlFor="st-guardian">
                        <TextInput
                            id="st-guardian"
                            value={guardianName}
                            onChange={(e) => setGuardianName(e.target.value)}
                            placeholder="Ayah atau ibu"
                        />
                    </Field>
                    <Field label="No. HP wali" htmlFor="st-phone" helper="Untuk teks WhatsApp" error={fields.guardianPhone}>
                        <TextInput
                            id="st-phone"
                            className="tnum"
                            inputMode="tel"
                            hasError={Boolean(fields.guardianPhone)}
                            value={guardianPhone}
                            onChange={(e) => setGuardianPhone(e.target.value)}
                            placeholder="08…"
                        />
                    </Field>
                </div>
                <Field label="Jenis kelamin" htmlFor="st-gender">
                    <Select id="st-gender" value={gender} onChange={(e) => setGender(e.target.value)}>
                        <option value="">Tidak disebutkan</option>
                        <option value="male">Laki-laki</option>
                        <option value="female">Perempuan</option>
                    </Select>
                </Field>
                <Field label="Catatan" htmlFor="st-notes">
                    <Textarea
                        id="st-notes"
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Catatan khusus santri (boleh kosong)"
                    />
                </Field>
            </form>
        </Dialog>
    );
}
