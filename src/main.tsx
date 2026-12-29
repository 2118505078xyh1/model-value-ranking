import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/noto-serif-sc';
import './styles/base.css';
import './styles/header-hero.css';
import './styles/board.css';
import './styles/rank-rail.css';
import './styles/signals.css';
import './styles/landscape.css';
import './styles/method-footer.css';
import './styles/drawer.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
