import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-700.css';
import '@fontsource/stix-two-text/latin-400-italic.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-600.css';
import '@fontsource/ibm-plex-sans-condensed/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import * as z from 'zod/mini';
import { App } from './App';
import './index.css';
import { FeedbackProvider } from './state/Feedback';
import { HubProvider } from './state/HubProvider';

z.config(z.locales.es());

// Rutas con #: GitHub Pages no necesita reglas de reescritura.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <FeedbackProvider>
        <HubProvider>
          <App />
        </HubProvider>
      </FeedbackProvider>
    </HashRouter>
  </StrictMode>,
);
