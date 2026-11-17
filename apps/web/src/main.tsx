import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './i18n';
import './chess-i18n';
import './styles.css';
import './luxury.css';
import './chess.css';
import App from './App';
import { AppearanceProvider } from './Appearance';
import { SessionProvider } from './session';
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <AppearanceProvider>
          <App />
        </AppearanceProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);

import './product-i18n';
import './product.css';

import './polish-i18n';
import './polish.css';
import './learning2-i18n';
import './learning2.css';
import './home-i18n';
import './home.css';
import './refinement-i18n';
import './refinement.css';

import './personal-i18n';
import './personal.css';
import './shop/documents.css';
