import { useEffect, useRef, useState } from 'react';

/** Weiches Abbremsen: schnell starten, am Ende ausrollen. */
export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}

/** Zwischenwert einer Zahl auf dem Weg von `from` nach `to`. */
export function interpolate(from: number, to: number, t: number): number {
  return from + (to - from) * easeOutCubic(t);
}

/** Fragt die Systemeinstellung „Bewegung reduzieren“ ab (ohne Browser: false). */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Lässt eine Kennzahl vom aktuell angezeigten Wert zum Zielwert laufen,
 * damit Änderungen nicht hart umspringen. Bei „Bewegung reduzieren“ erscheint
 * der Zielwert sofort.
 */
export function useAnimatedNumber(target: number, durationMs = 700): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  const fromRef = useRef(value);

  useEffect(() => {
    if (prefersReducedMotion() || !Number.isFinite(target)) {
      fromRef.current = target;
      setValue(target);
      return;
    }
    const from = fromRef.current;
    if (from === target) return;

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const next = t >= 1 ? target : interpolate(from, target, t);
      fromRef.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}
