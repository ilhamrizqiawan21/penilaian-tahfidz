import { useEffect, useState } from 'react';
import { getAppInfo, type AppInfo } from '../api/client';

type State = { status: 'loading' } | { status: 'ready'; info: AppInfo } | { status: 'error'; message: string };

export default function Dashboard() {
    const [state, setState] = useState<State>({ status: 'loading' });

    useEffect(() => {
        let active = true;
        getAppInfo()
            .then((info) => { if (active) setState({ status: 'ready', info }); })
            .catch((error: Error) => { if (active) setState({ status: 'error', message: error.message }); });
        return () => { active = false; };
    }, []);

    return <main className="page">
        <h1>Hari ini</h1>
        {state.status === 'loading' && <p role="status">Membuka data…</p>}
        {state.status === 'error' && <p role="alert" className="error">Data tidak dapat dibuka: {state.message}</p>}
        {state.status === 'ready' && <dl className="app-info">
            <dt>Versi aplikasi</dt><dd>{state.info.version}</dd>
            <dt>Versi skema data</dt><dd>{state.info.schemaVersion}</dd>
            <dt>Lokasi data</dt><dd><code>{state.info.dataPath}</code></dd>
        </dl>}
    </main>;
}
