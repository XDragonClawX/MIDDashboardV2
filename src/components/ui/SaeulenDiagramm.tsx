import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { achsenStriche, summe, type Serie, type Spalte } from '../../diagramme';

/**
 * Gestapeltes Säulendiagramm (SVG, ohne Bibliothek).
 * - dünne Säulen (≤ 24 px), 4 px abgerundetes Ende, eckig an der Grundlinie
 * - 2 px Flächenlücke zwischen Segmenten, Haarlinien-Raster
 * - Tooltip je Säule bei Hover und Tastaturfokus, Legende ab zwei Serien
 * - Tabellenansicht als gleichwertige Alternative (Werte nie nur im Tooltip)
 */
interface Props {
  titel: string;
  untertitel?: string;
  spalten: Spalte[];
  serien: Serie[];
  /** Einheit, Einzahl und Mehrzahl, z. B. ['Frist', 'Fristen'] */
  einheit: [string, string];
  hoehe?: number;
  /** senkrechte Markierung vor der aktuellen Spalte („heute“) */
  heuteMarke?: boolean;
  onSpalte?: (s: Spalte) => void;
  leerText?: string;
  fussnote?: string;
}

const T_PRIMAER = '#041422';
const T_SEKUNDAER = '#66666e';
const RASTER = '#e7e7ea';
const GRUNDLINIE = '#c2c2c8';

/** Rechteck mit abgerundeter Oberkante (Datenende) und eckiger Unterkante. */
function saeulePfad(x: number, y: number, b: number, h: number, r: number) {
  const rr = Math.min(r, b / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + b - rr}Q${x + b},${y} ${x + b},${y + rr}V${y + h}Z`;
}

const mit = (n: number, e: [string, string]) => `${n} ${n === 1 ? e[0] : e[1]}`;

export default function SaeulenDiagramm({ titel, untertitel, spalten, serien, einheit, hoehe = 200, heuteMarke, onSpalte, leerText, fussnote }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [breite, setBreite] = useState(640);
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [tabelle, setTabelle] = useState(false);
  const id = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBreite(Math.max(260, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const summen = useMemo(() => spalten.map(summe), [spalten]);
  const gesamt = summen.reduce((a, b) => a + b, 0);
  const striche = achsenStriche(Math.max(...summen, 0));
  const max = striche[striche.length - 1] || 1;

  const links = 28;
  const unten = 26;
  const oben = 18;
  const plotB = breite - links - 4;
  const plotH = hoehe - unten - oben;
  const band = plotB / Math.max(1, spalten.length);
  const sb = Math.min(24, Math.max(6, band * 0.56));
  const y = (v: number) => oben + plotH - (v / max) * plotH;
  const jedeN = band < 34 ? 2 : 1;
  const maxIndex = summen.indexOf(Math.max(...summen));
  const heuteIndex = spalten.findIndex((s) => s.aktuell);

  const tooltip = aktiv !== null ? spalten[aktiv] : null;
  const tipX = aktiv !== null ? Math.min(Math.max(links + band * aktiv + band / 2, 90), breite - 90) : 0;

  return (
    <figure className="m-0">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <figcaption className="text-sm font-semibold text-zs-blau-schwarz">{titel}</figcaption>
          {untertitel && <p className="text-xs text-zinc-500 mt-0.5">{untertitel}</p>}
        </div>
        <div className="flex items-center gap-3">
          {serien.length > 1 && !tabelle && (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600" aria-label="Legende">
              {serien.map((s) => (
                <li key={s.key} className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: s.farbe }} aria-hidden="true" />
                  {s.label}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setTabelle((t) => !t)}
            className="h-7 px-2 text-xs rounded-md border border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-800 inline-flex items-center gap-1 cursor-pointer"
            aria-pressed={tabelle}
          >
            {tabelle ? <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" /> : <Table2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {tabelle ? 'Diagramm' : 'Tabelle'}
          </button>
        </div>
      </div>

      {tabelle ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="text-left text-zinc-500 border-b border-zinc-200">
                <th className="py-1.5 pr-3 font-medium">Zeitraum</th>
                {serien.map((s) => (
                  <th key={s.key} className="py-1.5 px-2 font-medium text-right">
                    {s.label}
                  </th>
                ))}
                <th className="py-1.5 pl-2 font-medium text-right">Summe</th>
                {spalten.some((s) => s.zusatz) && <th className="py-1.5 pl-3 font-medium text-right">Betrag</th>}
              </tr>
            </thead>
            <tbody>
              {spalten.map((s, i) => (
                <tr key={s.key} className="border-b border-zinc-100">
                  <td className="py-1.5 pr-3 text-zinc-700">{s.langLabel}</td>
                  {serien.map((se) => (
                    <td key={se.key} className="py-1.5 px-2 text-right text-zinc-700">
                      {s.werte[se.key] || 0}
                    </td>
                  ))}
                  <td className="py-1.5 pl-2 text-right font-semibold text-zs-blau-schwarz">{summen[i]}</td>
                  {spalten.some((x) => x.zusatz) && <td className="py-1.5 pl-3 text-right text-zinc-600">{s.zusatz ?? '–'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative" onMouseLeave={() => setAktiv(null)}>
          {gesamt === 0 && leerText && (
            <p className="absolute inset-x-0 top-1/3 text-center text-xs text-zinc-500 pointer-events-none">{leerText}</p>
          )}
          <svg width={breite} height={hoehe} role="group" aria-labelledby={`${id}-desc`} className="block overflow-visible">
            <desc id={`${id}-desc`}>
              {titel}: {mit(gesamt, einheit)} insgesamt. Einzelwerte über die Tastatur oder in der Tabellenansicht.
            </desc>
            {striche.map((v) => (
              <g key={v}>
                <line x1={links} x2={breite - 4} y1={y(v)} y2={y(v)} stroke={v === 0 ? GRUNDLINIE : RASTER} strokeWidth={1} shapeRendering="crispEdges" />
                <text x={links - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={T_SEKUNDAER} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {v}
                </text>
              </g>
            ))}

            {heuteMarke && heuteIndex >= 0 && (
              <g aria-hidden="true">
                <line x1={links + band * heuteIndex} x2={links + band * heuteIndex} y1={oben - 6} y2={oben + plotH} stroke={T_SEKUNDAER} strokeWidth={1} shapeRendering="crispEdges" />
                <text x={links + band * heuteIndex + 4} y={oben - 8} fontSize={10} fill={T_SEKUNDAER}>
                  heute
                </text>
              </g>
            )}

            {spalten.map((s, i) => {
              const x = links + band * i + (band - sb) / 2;
              let basis = 0;
              const segmente = serien
                .map((se) => ({ se, v: s.werte[se.key] || 0 }))
                .filter((g) => g.v > 0);
              const fokus = aktiv === i;
              const label = `${s.langLabel}: ${mit(summen[i], einheit)}${segmente.length ? ' – ' + segmente.map((g) => `${g.se.label} ${g.v}`).join(', ') : ''}${s.zusatz ? `, ${s.zusatz}` : ''}`;
              return (
                <g
                  key={s.key}
                  tabIndex={0}
                  role="img"
                  aria-label={label}
                  onMouseEnter={() => setAktiv(i)}
                  onFocus={() => setAktiv(i)}
                  onBlur={() => setAktiv(null)}
                  onClick={onSpalte ? () => onSpalte(s) : undefined}
                  onKeyDown={onSpalte ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSpalte(s)) : undefined}
                  className={`outline-none ${onSpalte ? 'cursor-pointer' : ''}`}
                >
                  {/* Trefferfläche: ganzes Band, größer als die Säule */}
                  <rect x={links + band * i} y={oben - 6} width={band} height={plotH + 6} fill={fokus ? 'rgba(4,20,34,0.04)' : 'transparent'} rx={4} />
                  {segmente.map((g, k) => {
                    const y0 = y(basis);
                    basis += g.v;
                    const y1 = y(basis);
                    const istOben = k === segmente.length - 1;
                    const h = Math.max(0, y0 - y1 - (istOben ? 0 : 2));
                    return istOben ? (
                      <path key={g.se.key} d={saeulePfad(x, y1, sb, y0 - y1, 4)} fill={g.se.farbe} />
                    ) : (
                      <rect key={g.se.key} x={x} y={y1 + 2} width={sb} height={h} fill={g.se.farbe} />
                    );
                  })}
                  {/* Wert nur an der höchsten und der aktuellen Säule – die übrigen in Tooltip und Tabelle */}
                  {summen[i] > 0 && (i === maxIndex || s.aktuell) && (
                    <text x={x + sb / 2} y={y(summen[i]) - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill={T_PRIMAER}>
                      {summen[i]}
                    </text>
                  )}
                  {(i % jedeN === 0 || s.aktuell) && (
                    <text
                      x={links + band * i + band / 2}
                      y={hoehe - 8}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={s.aktuell ? 600 : 400}
                      fill={s.aktuell ? T_PRIMAER : T_SEKUNDAER}
                    >
                      {s.kurz && band < s.label.length * 6.5 + 8 ? s.kurz : s.label}
                    </text>
                  )}
                  {fokus && <rect x={x - 3} y={oben - 3} width={sb + 6} height={plotH + 6} fill="none" stroke="#0E5A63" strokeWidth={1.5} rx={5} />}
                </g>
              );
            })}
          </svg>

          {tooltip && (
            <div
              role="status"
              className="pointer-events-none absolute z-10 bg-white border border-zinc-200 shadow-lg rounded-lg px-3 py-2 text-xs min-w-[150px]"
              style={{ left: tipX, top: 0, transform: 'translate(-50%, -100%)' }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-zinc-500">{tooltip.langLabel}</span>
                <span className="font-semibold text-zs-blau-schwarz tabular-nums">{summen[aktiv!]}</span>
              </div>
              {serien.map((se) =>
                tooltip.werte[se.key] ? (
                  <div key={se.key} className="flex items-center justify-between gap-3 mt-1">
                    <span className="inline-flex items-center gap-1.5 text-zinc-600">
                      <span className="w-3 h-0.5 rounded" style={{ background: se.farbe }} aria-hidden="true" />
                      {se.label}
                    </span>
                    <span className="font-semibold text-zs-blau-schwarz tabular-nums">{tooltip.werte[se.key]}</span>
                  </div>
                ) : null
              )}
              {tooltip.zusatz && <div className="mt-1 pt-1 border-t border-zinc-100 text-zinc-600">{tooltip.zusatz}</div>}
              {onSpalte && summen[aktiv!] > 0 && <div className="mt-1 text-[11px] text-petrol">Klicken: Liste öffnen</div>}
            </div>
          )}
        </div>
      )}
      {fussnote && <p className="text-[11px] text-zinc-500 mt-2">{fussnote}</p>}
    </figure>
  );
}

