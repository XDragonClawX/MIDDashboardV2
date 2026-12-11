import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {MotionConfig} from 'motion/react';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import {RueckgaengigBereich} from './components/ui/Rueckgaengig.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {/* "user": bei "Bewegung reduzieren" entfallen Verschiebungen und Skalierungen, Überblendungen bleiben */}
      <MotionConfig reducedMotion="user">
        <RueckgaengigBereich>
          <App />
        </RueckgaengigBereich>
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>,
);
