import './lib/browserCompat';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const originalConsoleError = console.error;
console.error = (...args) => {
  if (typeof args[0] === 'string' && (args[0].includes('quota') || args[0].includes('Quota') || args[0].includes('@firebase/firestore'))) {
    return;
  }
  if (args[0] && typeof args[0] === 'object' && (args[0] as any).code === 'resource-exhausted') {
    return;
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
