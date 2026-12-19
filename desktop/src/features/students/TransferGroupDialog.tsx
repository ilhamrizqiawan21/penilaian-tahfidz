import { useEffect, useState } from 'react';
import { student_update } from '../../api/client';
import type { Group, Student } from '../../api/types';
import { describeApiError } from '../../lib/errors';
import { Button, Dialog, Field, InfoBanner, Select } from '../../components/ui';

export function TransferGroupDialog({
    open,
    onClose,
    students,
    groups,
    onDone,
}: {
    open: boolean;
    onClose: () => void;
    students: Student[];
    groups: Group[];
    onDone: () => void;
}) {
    const [targetGroupId, setTargetGroupId] = useState(groups[0]?.id ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setError(null);
            setTargetGroupId(groups[0]?.id ?? '');
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open, groups]);

    const handleMove = async () => {
        if (students.length === 0) return;
        setBusy(true);
        setError(null);
        try {
            for (const s of students) {
                await student_update({
                    id: s.id,
                    code: s.code,
                    name: s.name,
                    gender: s.gender,
                    guardianName: s.guardianName,
                    guardianPhone: s.guardianPhone,
                    notes: s.notes,
                    groupIds: targetGroupId ? [targetGroupId] : [],
                });
            }
            onDone();
            onClose();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={busy}
            title={`Pindahkan ${students.length} santri`}
            maxWidth={400}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>Batal</Button>
                    <Button variant="primary" onClick={() => void handleMove()} disabled={busy || groups.length === 0}>
                        {busy ? 'Memindahkan…' : 'Pindahkan'}
                    </Button>
                </>
            }
        >
            {error && <InfoBanner tone="error">{error}</InfoBanner>}
            <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                Pilih kelompok halaqah tujuan. Riwayat setoran dan penilaian santri tetap utuh.
            </p>
            <Field label="Halaqah tujuan" htmlFor="transfer-group">
                <Select
                    id="transfer-group"
                    value={targetGroupId}
                    onChange={(e) => setTargetGroupId(e.target.value)}
                >
                    <option value="">Tanpa halaqah</option>
                    {groups.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                </Select>
            </Field>
        </Dialog>
    );
}
