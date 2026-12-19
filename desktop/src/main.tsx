import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/amiri-quran/400.css';
import './styles/tokens.css';
import './styles/app.css';
import { AppProvider } from './state/AppContext';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan.');

createRoot(root).render(
    <StrictMode>
        <HashRouter>
            <AppProvider>
                <App />
            </AppProvider>
        </HashRouter>
    </StrictMode>,
);
