import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import './styles/tahfidz.css';
import Workspace from './layouts/Workspace';
import Dashboard from './pages/Dashboard';
import Pending from './pages/Pending';

const pending: [string, string, string][] = [
    ['/assessments/*', 'Sesi penilaian', 'D4'],
    ['/quran/*', 'Al-Qur’an', 'D1'],
    ['/students/*', 'Santri dan kegiatan', 'D3'],
    ['/reports/*', 'Progres dan laporan', 'D6'],
    ['/programs/*', 'Program hafalan', 'D3'],
    ['/rubrics/*', 'Rubrik penilaian', 'D3'],
    ['/backups/*', 'Backup dan pemulihan', 'D6'],
];

const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan.');

createRoot(root).render(<StrictMode>
    <HashRouter>
        <Workspace>
            <Routes>
                <Route path="/dashboard" element={<Dashboard />} />
                {pending.map(([path, title, phase]) => <Route key={path} path={path} element={<Pending title={title} phase={phase} />} />)}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
        </Workspace>
    </HashRouter>
</StrictMode>);
