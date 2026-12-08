import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ModalPanel, OverlayBackdrop } from '../ui/Overlay';

const FOKUSSIERBAR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modaler Dialog mit Fokusfalle: Esc bricht ab, Tab bleibt im Dialog,
 * beim Schließen geht der Fokus an den Auslöser zurück.
 * Muss direkt in <AnimatePresence> stehen (Ausblenden). Portal nach body:
 * die Kopfleiste (backdrop-filter) wäre sonst Bezugsrahmen für position: fixed.
 */
export default function ObsidianDialog({
  titel,
  onAbbrechen,
  rueckfokus,
  breit = false,
  children,
  fuss,
}: {
  titel: React.ReactNode;
  onAbbrechen: () => void;
  rueckfokus?: React.RefObject<HTMLElement | null>;
  breit?: boolean;
  children: React.ReactNode;
  fuss: React.ReactNode;
}) {
  const titelId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    const start = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOKUSSIERBAR);
    (start ?? panel)?.focus();
    return () => {
      // Folgedialog schon offen (z. B. Rückfrage nach der Vorschau): Fokus dort lassen
      const anderer = [...document.querySelectorAll('[aria-modal="true"]')].some((d) => d !== panel && d.contains(document.activeElement));
      if (anderer) return;
      const ziel = rueckfokus?.current ?? vorher;
      if (ziel && document.contains(ziel)) ziel.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tasten = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onAbbrechen();
      return;
    }
    if (e.key !== 'Tab' || !ref.current) return;
    const liste = [...ref.current.querySelectorAll<HTMLElement>(FOKUSSIERBAR)].filter((x) => x.offsetParent !== null || x === document.activeElement);
    if (!liste.length) return;
    const erstes = liste[0];
    const letztes = liste[liste.length - 1];
    if (e.shiftKey && (document.activeElement === erstes || document.activeElement === ref.current)) {
      e.preventDefault();
      letztes.focus();
    } else if (!e.shiftKey && document.activeElement === letztes) {
      e.preventDefault();
      erstes.focus();
    }
  };

  return createPortal(
    <OverlayBackdrop
      className="fixed inset-0 bg-[#041422]/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onAbbrechen()}
    >
      <ModalPanel
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titelId}
        tabIndex={-1}
        onKeyDown={tasten}
        className={`bg-white rounded-2xl shadow-2xl w-full ${breit ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col outline-none`}
      >
        <h2 id={titelId} className="font-display text-lg font-semibold text-zs-blau-schwarz px-6 pt-5 pb-3 border-b border-zinc-100">
          {titel}
        </h2>
        <div className="px-6 py-4 overflow-y-auto text-sm text-zinc-700">{children}</div>
        <div className="px-6 py-4 border-t border-zinc-100 flex flex-wrap justify-end gap-2">{fuss}</div>
      </ModalPanel>
    </OverlayBackdrop>,
    document.body
  );
}

export const knopfPrimaer =
  'h-9 px-4 text-sm font-semibold bg-petrol text-white rounded-lg hover:bg-petrol-dark transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol';
export const knopfSekundaer =
  'h-9 px-4 text-sm font-medium bg-white text-zinc-700 border border-zinc-200 rounded-lg hover:border-zinc-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol';
