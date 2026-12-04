import { useEffect, useState } from 'react';
import type { Transition } from 'motion/react';

/**
 * Motion-Tokens. Gleiche Werte wie in index.css (@theme), damit CSS,
 * motion und Recharts dieselbe Kurve und dieselben Dauern verwenden.
 */
export const EASE_EMPHASIZED: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DURATION = {
  fast: 0.15,
  base: 0.2,
  slow: 0.3,
} as const;

export const transitionBase: Transition = { duration: DURATION.base, ease: EASE_EMPHASIZED };
export const transitionFast: Transition = { duration: DURATION.fast, ease: EASE_EMPHASIZED };
export const transitionSlow: Transition = { duration: DURATION.slow, ease: EASE_EMPHASIZED };

/** Dauer der Diagramm-Animation in ms, für alle Serien gleich. */
const CHART_ANIMATION_MS = 400;

/**
 * Animationsparameter für Recharts-Serien (Bar, Pie, Area, Line).
 *
 * Animiert nur beim ersten Erscheinen der Seite. Danach werden Filterwechsel
 * ohne erneuten Aufbau gezeigt, damit die Werte sofort ablesbar sind.
 * "auto" lässt Recharts die Systemeinstellung "Bewegung reduzieren" beachten.
 *
 * Verwendung: `const chartAnimation = useChartAnimation();` und
 * `<Bar {...chartAnimation} />`.
 */
export function useChartAnimation() {
  const [initial, setInitial] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setInitial(false), CHART_ANIMATION_MS + 100);
    return () => window.clearTimeout(timer);
  }, []);

  return {
    isAnimationActive: initial ? ('auto' as const) : false,
    animationDuration: CHART_ANIMATION_MS,
    animationEasing: 'ease-out' as const,
  };
}
