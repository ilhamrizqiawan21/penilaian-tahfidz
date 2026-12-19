import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

type LeaveGuardOptions = {
    hasUnsaved: () => boolean;
    /** Simpan perubahan tersisa; `true` bila semuanya sudah tersimpan. */
    flush: () => Promise<boolean>;
};

/**
 * Tahan perpindahan halaman sampai perubahan tersimpan. Bila simpan gagal,
 * perpindahan tetap tertahan sampai pemanggil memilih `stay` atau `leave`.
 */
export function useLeaveGuard(options: LeaveGuardOptions) {
    const latest = useRef(options);
    useEffect(() => {
        latest.current = options;
    });

    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            currentLocation.pathname !== nextLocation.pathname && latest.current.hasUnsaved(),
    );

    useEffect(() => {
        if (blocker.state !== 'blocked') return;
        let replaced = false;
        void latest.current.flush().then((saved) => {
            if (saved && !replaced) blocker.proceed();
        });
        return () => {
            replaced = true;
        };
    }, [blocker]);

    return {
        blocked: blocker.state === 'blocked',
        stay: () => blocker.reset?.(),
        leave: () => blocker.proceed?.(),
    };
}
