import { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';
import { DURATION, EASE_EMPHASIZED } from '../../motion';

/** Dauer des einmaligen Hochzählens beim ersten Laden, in Sekunden. */
const HOCHZAEHLEN_S = 0.6;
/** Dauer, in der das Aufleuchten nach einer Änderung verblasst, in Sekunden. */
const AUFLEUCHTEN_S = 0.9;

/**
 * Letzter angezeigter Wert je Kennung, für die ganze Sitzung. So zählt eine
 * Zahl nur beim allerersten Erscheinen hoch, und eine Änderung, die passiert
 * ist, während die Seite nicht offen war, wird beim Zurückkehren sichtbar.
 */
const letzterWert = new Map<string, number>();

/** Nur für Tests: vergisst die gemerkten Werte. */
export function vergissAnimierteZahlen() {
  letzterWert.clear();
}

interface Props {
  wert: number;
  /** Eindeutiger Schlüssel der Kennzahl, z. B. "cockpit-offen". */
  kennung: string;
  /** Farbe des Aufleuchtens: hell für weiße Flächen, dunkel für das Lagebild. */
  flaeche?: 'hell' | 'dunkel';
}

/**
 * Ganze Zahl, die ihre Änderungen zeigt.
 *
 * - Allererstes Erscheinen in der Sitzung: zählt einmal von 0 hoch.
 * - Wert ändert sich (auch zwischen zwei Besuchen der Seite): zählt vom alten
 *   zum neuen Wert und leuchtet kurz auf.
 * - Sonst steht der Wert sofort da.
 * - Bei „Bewegung reduzieren“ immer sofort der Endwert, ohne Aufleuchten.
 */
export function AnimierteZahl({ wert, kennung, flaeche = 'hell' }: Props) {
  const reduceMotion = useReducedMotion();
  const vorher = letzterWert.get(kennung);
  const [anzeige, setAnzeige] = useState(() => (reduceMotion ? wert : vorher === undefined ? 0 : vorher));
  const anzeigeRef = useRef(anzeige);
  const [leuchten, setLeuchten] = useState(0);
  // Beim Mount festhalten, ob die Kennzahl in dieser Sitzung neu ist (robust gegen doppelte Effekte im StrictMode).
  const ersterAuftritt = useRef(vorher === undefined);

  useEffect(() => {
    const von = anzeigeRef.current;
    const erstesMal = ersterAuftritt.current;
    letzterWert.set(kennung, wert);
    if (reduceMotion || von === wert || !Number.isFinite(von) || !Number.isFinite(wert)) {
      anzeigeRef.current = wert;
      setAnzeige(wert);
      ersterAuftritt.current = false;
      return;
    }
    if (!erstesMal) setLeuchten((n) => n + 1);
    const steuerung = animate(von, wert, {
      duration: erstesMal ? HOCHZAEHLEN_S : DURATION.slow,
      ease: EASE_EMPHASIZED,
      onUpdate: (aktuell) => {
        anzeigeRef.current = aktuell;
        setAnzeige(aktuell);
      },
      onComplete: () => {
        ersterAuftritt.current = false;
      },
    });
    return () => steuerung.stop();
  }, [wert, kennung, reduceMotion]);

  return (
    <span className="relative inline-block isolate tabular-nums" data-kennzahl={kennung}>
      {leuchten > 0 && (
        <motion.span
          key={leuchten}
          aria-hidden="true"
          className={`absolute -inset-x-1.5 inset-y-0 -z-10 rounded-md ${flaeche === 'dunkel' ? 'bg-zs-signal-gelb/30' : 'bg-petrol/15'}`}
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: AUFLEUCHTEN_S, ease: EASE_EMPHASIZED }}
        />
      )}
      {Math.round(anzeige)}
    </span>
  );
}
