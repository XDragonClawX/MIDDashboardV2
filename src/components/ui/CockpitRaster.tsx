import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, GripVertical, Maximize2, Minimize2 } from 'lucide-react';
import { rasterLayout, verschiebe, verschiebeAuf, zielVon, type Breite, type Richtung } from '../../cockpitLayout';

export interface Fenster {
  id: string;
  titel: string;
  /** Standardbreite; `fest` = Breite lässt sich nicht umschalten (z. B. Kennzahlen, Karte) */
  breite: Breite;
  fest?: boolean;
  inhalt: ReactNode;
}

/** true ab der xl-Breite (zweispaltiges Raster). */
function useZweispaltig() {
  const abfrage = '(min-width: 1280px)';
  const [zwei, setZwei] = useState(() => typeof window !== 'undefined' && window.matchMedia(abfrage).matches);
  useEffect(() => {
    const m = window.matchMedia(abfrage);
    const f = () => setZwei(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return zwei;
}

const PFEILE: { r: Richtung; icon: typeof ArrowUp; text: string }[] = [
  { r: 'links', icon: ArrowLeft, text: 'eine Position nach vorn' },
  { r: 'hoch', icon: ArrowUp, text: 'eine Zeile nach oben' },
  { r: 'runter', icon: ArrowDown, text: 'eine Zeile nach unten' },
  { r: 'rechts', icon: ArrowRight, text: 'eine Position nach hinten' },
];

/**
 * Raster der Cockpit-Fenster. Im Bearbeitungsmodus lassen sich Fenster ziehen
 * oder mit den Pfeilen verschieben; das Raster füllt sich Zeile für Zeile von links nach rechts.
 */
export default function CockpitRaster({
  fenster,
  reihenfolge,
  breit,
  bearbeiten,
  onReihenfolge,
  onBreit,
}: {
  fenster: Fenster[];
  /** Reihenfolge der sichtbaren Fenster */
  reihenfolge: string[];
  /** Fenster, die abweichend vom Standard auf voller Breite stehen */
  breit: string[];
  bearbeiten: boolean;
  onReihenfolge: (neu: string[]) => void;
  onBreit: (id: string, voll: boolean) => void;
}) {
  const zwei = useZweispaltig();
  const nachId = useMemo(() => new Map(fenster.map((f) => [f.id, f])), [fenster]);
  const breite = (id: string): Breite => (nachId.get(id)?.breite === 'voll' || breit.includes(id) ? 'voll' : 'halb');
  const layout = rasterLayout(reihenfolge, breite, zwei ? 2 : 1);
  const platz = new Map(layout.map((p) => [p.id, p]));

  const [gezogen, setGezogen] = useState<string | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [meldung, setMeldung] = useState('');
  const fokus = useRef<{ id: string; aktion: string } | null>(null);
  const wurzel = useRef<HTMLDivElement>(null);

  // Nach dem Verschieben bleibt der Tastaturfokus beim verschobenen Fenster.
  useLayoutEffect(() => {
    const f = fokus.current;
    if (!f || !wurzel.current) return;
    fokus.current = null;
    const box = wurzel.current.querySelector<HTMLElement>(`[data-fenster="${f.id}"]`);
    const knopf = box?.querySelector<HTMLButtonElement>(`[data-aktion="${f.aktion}"]:not(:disabled)`) ?? box?.querySelector<HTMLButtonElement>('[data-aktion]:not(:disabled)');
    knopf?.focus();
  });

  const melde = (neu: string[], id: string) => {
    const p = rasterLayout(neu, breite, zwei ? 2 : 1).find((x) => x.id === id);
    if (!p) return;
    const lage = !zwei || p.span === 2 ? 'volle Breite' : p.spalte === 0 ? 'links' : 'rechts';
    setMeldung(`${nachId.get(id)?.titel}: Zeile ${p.zeile + 1}, ${lage}`);
  };
  const schiebe = (id: string, r: Richtung) => {
    const neu = verschiebe(reihenfolge, layout, id, r);
    if (neu === reihenfolge) return;
    fokus.current = { id, aktion: r };
    onReihenfolge(neu);
    melde(neu, id);
  };
  const ablegen = (zielId: string) => {
    if (gezogen && gezogen !== zielId) {
      const neu = verschiebeAuf(reihenfolge, gezogen, zielId);
      onReihenfolge(neu);
      melde(neu, gezogen);
    }
    setGezogen(null);
    setUeber(null);
  };

  return (
    <div ref={wurzel} className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {reihenfolge.map((id, index) => {
        const f = nachId.get(id);
        const p = platz.get(id);
        if (!f || !p) return null;
        const voll = breite(id) === 'voll';
        const istZiel = bearbeiten && ueber === id && gezogen !== id;
        return (
          <div
            key={id}
            data-fenster={id}
            style={{ ['--i' as string]: index }}
            className={`relative min-w-0 flex flex-col ${p.span === 2 ? 'xl:col-span-2' : ''} ${
              bearbeiten ? `rounded-2xl p-2 -m-2 outline-2 outline-offset-0 transition-colors ${istZiel ? 'outline-petrol bg-petrol/10' : 'outline-dashed outline-petrol/40 bg-petrol/[0.03]'} ${gezogen === id ? 'opacity-40' : ''}` : ''
            }`}
            draggable={bearbeiten}
            onDragStart={(e) => {
              if (!bearbeiten) return;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', id);
              setGezogen(id);
            }}
            onDragEnd={() => {
              setGezogen(null);
              setUeber(null);
            }}
            onDragOver={(e) => {
              if (!bearbeiten || !gezogen) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (ueber !== id) setUeber(id);
            }}
            onDrop={(e) => {
              if (!bearbeiten) return;
              e.preventDefault();
              ablegen(id);
            }}
          >
            {bearbeiten && (
              <div className="flex items-center gap-2 mb-2 px-1 min-w-0">
                <GripVertical className="w-4 h-4 shrink-0 text-petrol cursor-grab" aria-hidden="true" />
                <span className="text-sm font-semibold text-zs-blau-schwarz truncate min-w-0" title={f.titel}>
                  {f.titel}
                </span>
                <span className="text-xs text-zinc-600 tabular-nums whitespace-nowrap shrink-0">
                  Zeile {p.zeile + 1}
                  {zwei && p.span === 1 ? (p.spalte === 0 ? ' · links' : ' · rechts') : ''}
                </span>
                {istZiel && <span className="text-xs font-medium text-petrol-dark whitespace-nowrap shrink-0">hier ablegen</span>}
                <span className="ml-auto shrink-0 inline-flex items-center gap-1">
                  {zwei && !f.fest && (
                    <button
                      type="button"
                      data-aktion="breite"
                      onClick={() => {
                        fokus.current = { id, aktion: 'breite' };
                        onBreit(id, !voll);
                        setMeldung(`${f.titel}: ${voll ? 'halbe' : 'volle'} Breite`);
                      }}
                      aria-pressed={voll}
                      title={voll ? 'Auf halbe Breite setzen' : 'Auf volle Breite setzen'}
                      aria-label={`${f.titel}: ${voll ? 'halbe' : 'volle'} Breite`}
                      className={`w-8 h-8 mr-1 rounded-lg border inline-flex items-center justify-center cursor-pointer hover:border-petrol hover:text-petrol-dark ${voll ? 'border-petrol/50 bg-petrol/10 text-petrol-dark' : 'border-zinc-200 bg-white text-zinc-700'}`}
                    >
                      {voll ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  )}
                  {PFEILE.filter((x) => zwei || x.r === 'hoch' || x.r === 'runter').map(({ r, icon: Icon, text }) => {
                    const moeglich = zielVon(reihenfolge, layout, id, r) !== null;
                    return (
                      <button
                        key={r}
                        type="button"
                        data-aktion={r}
                        disabled={!moeglich}
                        onClick={() => schiebe(id, r)}
                        title={text}
                        aria-label={`${f.titel} ${text}`}
                        className="w-8 h-8 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-petrol hover:text-petrol-dark inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:border-zinc-200 disabled:hover:text-zinc-700"
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </button>
                    );
                  })}
                </span>
              </div>
            )}
            <div inert={bearbeiten} className={`flex-1 min-w-0 flex flex-col [&>*]:flex-1 ${bearbeiten ? 'select-none pointer-events-none' : ''}`}>
              {f.inhalt}
            </div>
          </div>
        );
      })}
      <div role="status" aria-live="polite" className="sr-only">
        {meldung}
      </div>
    </div>
  );
}
