import { useId } from 'react';

interface SparklineProps {
  values: number[];
  /** CSS-Farbe der Linie, z. B. var(--color-petrol) */
  color?: string;
  width?: number;
  height?: number;
  /** Beschreibung für Screenreader */
  label: string;
}

/**
 * Kleiner Verlauf ohne Achsen für KPI-Karten. Reines SVG, keine Chart-Bibliothek:
 * rendert sofort und kostet in Kartenrastern praktisch nichts.
 */
export function Sparkline({ values, color = 'var(--color-petrol)', width = 112, height = 40, label }: SparklineProps) {
  const gradId = useId();
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 3;
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * width,
    pad + (1 - (v - min) / span) * (height - pad * 2),
  ]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="overflow-visible shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2.75" fill="white" stroke={color} strokeWidth="1.75" />
    </svg>
  );
}

/** Änderung zum Vormonat als kurze Zeile, z. B. "+12.345 € ggü. Vormonat". */
export function deltaToPrevious(values: number[]): number | null {
  if (values.length < 2) return null;
  return values[values.length - 1] - values[values.length - 2];
}
