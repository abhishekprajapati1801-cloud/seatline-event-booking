import '@fontsource-variable/manrope';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const { App } = import.meta.env.MODE === 'demo' ? await import('./demo/DemoApp') : await import('./App');
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
