import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Undo2, X } from 'lucide-react';
import { transitionBase } from '../../motion';

/** So lange bleibt der Hinweis stehen, in Millisekunden. */
export const RUECKGAENGIG_MS = 5000;

type Melde = (text: string, wiederherstellen: () => void) => void;

const Kontext = createContext<Melde>(() => {});

/**
 * Meldet eine Löschung: Unten erscheint „<text> – Rückgängig“ mit einem
 * Balken, der in 5 Sekunden abläuft. Eine neue Meldung ersetzt die alte.
 */
export function useRueckgaengig(): Melde {
  return useContext(Kontext);
}

/** Fügt ein gelöschtes Element an seiner alten Stelle wieder ein, falls es nicht schon da ist. */
export function wiederEinfuegen<T extends { id: number | string }>(liste: T[], element: T, index: number): T[] {
  if (liste.some((x) => x.id === element.id)) return liste;
  const i = Math.max(0, Math.min(index, liste.length));
  return [...liste.slice(0, i), element, ...liste.slice(i)];
}

interface Eintrag {
  nr: number;
  text: string;
  wiederherstellen: () => void;
}

export function RueckgaengigBereich({ children }: { children: ReactNode }) {
  const [eintrag, setEintrag] = useState<Eintrag | null>(null);
  const [pausiert, setPausiert] = useState(false);
  const zaehler = useRef(0);
  const rest = useRef(RUECKGAENGIG_MS);
  const start = useRef(0);
  const laufendeNr = useRef(0);

  const melde = useCallback<Melde>((text, wiederherstellen) => {
    zaehler.current += 1;
    setPausiert(false);
    setEintrag({ nr: zaehler.current, text, wiederherstellen });
  }, []);

  // Ablauf: läuft nur, solange Maus oder Fokus nicht auf dem Hinweis liegen.
  useEffect(() => {
    if (!eintrag) return;
    if (laufendeNr.current !== eintrag.nr) {
      laufendeNr.current = eintrag.nr;
      rest.current = RUECKGAENGIG_MS;
    }
    if (pausiert) return;
    start.current = Date.now();
    const t = window.setTimeout(() => setEintrag(null), rest.current);
    return () => {
      window.clearTimeout(t);
      rest.current = Math.max(0, rest.current - (Date.now() - start.current));
    };
  }, [eintrag, pausiert]);

  const zuruecknehmen = () => {
    eintrag?.wiederherstellen();
    setEintrag(null);
  };

  return (
    <Kontext.Provider value={melde}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex justify-center px-4 print:hidden">
        <AnimatePresence>
          {eintrag && (
            <motion.div
              key={eintrag.nr}
              role="status"
              aria-live="polite"
              data-rueckgaengig
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={transitionBase}
              onMouseEnter={() => setPausiert(true)}
              onMouseLeave={() => setPausiert(false)}
              onFocus={() => setPausiert(true)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPausiert(false);
              }}
              className="pointer-events-auto relative overflow-hidden rounded-xl bg-zs-blau-schwarz text-white shadow-lg ring-1 ring-white/10 min-w-[18rem] max-w-[min(32rem,calc(100vw-2rem))]"
            >
              <div className="flex items-center gap-3 pl-4 pr-2 py-2.5 text-sm">
                <span className="flex-1 min-w-0 truncate">{eintrag.text}</span>
                <button
                  type="button"
                  onClick={zuruecknehmen}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg font-semibold text-zs-signal-gelb hover:bg-white/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-zs-signal-gelb"
                >
                  <Undo2 className="w-4 h-4" aria-hidden="true" />
                  Rückgängig
                </button>
                <button
                  type="button"
                  onClick={() => setEintrag(null)}
                  className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Hinweis schließen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {/* Ablaufender Balken: 5 s, hält an, solange der Hinweis bedient wird */}
              <span
                aria-hidden="true"
                className="absolute left-0 bottom-0 h-[3px] w-full origin-left bg-zs-signal-gelb/80 motion-reduce:hidden"
                style={{
                  animation: `ablaufen ${RUECKGAENGIG_MS}ms linear both`,
                  animationPlayState: pausiert ? 'paused' : 'running',
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Kontext.Provider>
  );
}
