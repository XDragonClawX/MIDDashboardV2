import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { formatEuro } from '../../utils';
import { DURATION, EASE_EMPHASIZED } from '../../motion';

interface AnimatedEuroProps {
  value: number;
  digits?: number;
}

/**
 * Euro-Betrag, der bei Wertänderungen (z. B. Wechsel des Förderjahrs) kurz
 * zum neuen Wert zählt, statt umzuspringen.
 *
 * - Beim ersten Erscheinen steht der Wert sofort da, ohne Zählen.
 * - Wird eine laufende Animation unterbrochen, geht es vom aktuell
 *   angezeigten Wert aus weiter.
 * - Bei "Bewegung reduzieren" wird der neue Wert direkt gesetzt.
 * - tabular-nums hält die Ziffernbreite konstant, damit nichts wackelt.
 */
export function AnimatedEuro({ value, digits = 0 }: AnimatedEuroProps) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);

  useEffect(() => {
    const from = displayRef.current;
    if (reduceMotion || from === value || !Number.isFinite(from) || !Number.isFinite(value)) {
      displayRef.current = value;
      setDisplay(value);
      return;
    }
    const controls = animate(from, value, {
      duration: DURATION.slow,
      ease: EASE_EMPHASIZED,
      onUpdate: (latest) => {
        displayRef.current = latest;
        setDisplay(latest);
      },
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return <span className="tabular-nums">{formatEuro(display, digits)}</span>;
}
