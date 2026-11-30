import { useEffect, useState } from 'react';
import { formatEuro } from '../lib/helpers';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

/**
 * Füllung eines Fortschrittsbalkens. Wächst per Transform (scaleX) statt über
 * die Breite, damit der Browser kein Layout neu berechnen muss; beim ersten
 * Anzeigen läuft der Balken von 0 auf den Zielwert. Der Rahmen mit `role="progressbar"`
 * bleibt beim Aufrufer.
 */
export function BarFill({ pct, className = '' }: { pct: number; className?: string }) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={`h-full w-full origin-left ${className}`}
      style={{
        transform: `scaleX(${ready ? clamped / 100 : 0})`,
        transition: 'transform var(--motion-slow) var(--motion-ease-out)',
      }}
    />
  );
}

/**
 * Euro-Betrag, der zum Zielwert hochzählt. Screenreader lesen nur den
 * Endwert, nicht die Zwischenschritte.
 */
export function AnimatedEuro({ value, digits = 2 }: { value: number; digits?: number }) {
  const shown = useAnimatedNumber(value);
  return (
    <>
      <span aria-hidden="true">{formatEuro(shown, digits)}</span>
      <span className="sr-only">{formatEuro(value, digits)}</span>
    </>
  );
}
