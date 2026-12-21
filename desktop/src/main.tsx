import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/amiri-quran/400.css';
import './styles/tokens.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/features/data.css';
import './styles/features/screens.css';
import './styles/features/phone.css';
import { AppProvider } from './state/AppContext';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan.');

// Data router dibutuhkan agar lembar penilaian dapat menahan perpindahan halaman (useBlocker)
const router = createHashRouter([
    {
        path: '*',
        element: (
            <AppProvider>
                <App />
            </AppProvider>
        ),
    },
]);

createRoot(root).render(
    <StrictMode>
        <RouterProvider router={router} />
    </StrictMode>,
);
