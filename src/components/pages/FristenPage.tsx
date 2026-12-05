import { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  List,
  Mail,
  Printer,
  Newspaper,
  X,
} from 'lucide-react';
import {
  Frist,
  FristKategorie,
  FristLage,
  FRIST_KATEGORIEN,
  buildDigest,
  buildIcs,
  fristLage,
  heuteLokalISO,
  tageBis,
} from '../../fristen';
import { ModalPanel, OverlayBackdrop } from '../ui/Overlay';
import SaeulenDiagramm from '../ui/SaeulenDiagramm';
import { FRIST_FARBEN, FRIST_SERIEN, fristenJeMonat } from '../../diagramme';

interface FristenPageProps {
  fristen: Frist[];
  onNavigate: (page: string) => void;
}

const KAT_STYLE: Record<FristKategorie, { dot: string; pill: string }> = {
  'ZA-Verwendung': { dot: 'bg-red-500', pill: 'bg-red-50 text-red-800' },
  Kassenschluss: { dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-900' },
  Vergabe: { dot: 'bg-petrol', pill: 'bg-petrol/10 text-petrol-dark' },
  Ökoprofit: { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-800' },
  Aufgabe: { dot: 'bg-zinc-500', pill: 'bg-zinc-100 text-zinc-700' },
  'Use Case': { dot: 'bg-sky-500', pill: 'bg-sky-50 text-sky-800' },
  Kontakt: { dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-800' },
};

const GRUPPEN: { lage: FristLage; titel: string }[] = [
  { lage: 'ueberfaellig', titel: 'Überfällig' },
  { lage: 'heute', titel: 'Heute' },
  { lage: 'woche', titel: 'Nächste 7 Tage' },
  { lage: 'monat', titel: 'Nächste 30 Tage' },
  { lage: 'spaeter', titel: 'Später' },
  { lage: 'erledigt', titel: 'Erledigt' },
];

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONATE_KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function relativ(datum: string, heute: string): string {
  const d = tageBis(datum, heute);
  if (d === 0) return 'heute';
  if (d === 1) return 'morgen';
  if (d === -1) return 'gestern';
  return d < 0 ? `vor ${-d} Tagen` : `in ${d} Tagen`;
}

function downloadText(dateiname: string, inhalt: string, mime: string) {
  const blob = new Blob([inhalt], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FristenPage({ fristen, onNavigate }: FristenPageProps) {
  const heute = heuteLokalISO();
  const [ansicht, setAnsicht] = useState<'liste' | 'monat'>('liste');
  const [aktiveKat, setAktiveKat] = useState<FristKategorie[]>(FRIST_KATEGORIEN);
  const [erledigteZeigen, setErledigteZeigen] = useState(false);
  const [monat, setMonat] = useState(() => ({ y: +heute.slice(0, 4), m: +heute.slice(5, 7) - 1 }));
  const [digestOpen, setDigestOpen] = useState(false);
  const [kopiert, setKopiert] = useState(false);

  const gefiltert = useMemo(
    () => fristen.filter((f) => aktiveKat.includes(f.kategorie) && (erledigteZeigen || !f.erledigt)),
    [fristen, aktiveKat, erledigteZeigen]
  );

  const zaehler = useMemo(() => {
    const z = { ueberfaellig: 0, woche: 0, monat: 0 };
    fristen.forEach((f) => {
      const l = fristLage(f, heute);
      if (l === 'ueberfaellig') z.ueberfaellig++;
      else if (l === 'heute' || l === 'woche') z.woche++;
      else if (l === 'monat') z.monat++;
    });
    return z;
  }, [fristen, heute]);

  const gruppen = useMemo(() => {
    const map = new Map<FristLage, Frist[]>();
    gefiltert.forEach((f) => {
      const l = fristLage(f, heute);
      map.set(l, [...(map.get(l) || []), f]);
    });
    // Überfälliges: neueste zuerst; Erledigtes: zuletzt fällig zuerst
    map.get('ueberfaellig')?.reverse();
    map.get('erledigt')?.reverse();
    return GRUPPEN.map((g) => ({ ...g, items: map.get(g.lage) || [] })).filter((g) => g.items.length > 0);
  }, [gefiltert, heute]);

  const digest = useMemo(() => buildDigest(fristen, heute, 14), [fristen, heute]);

  const toggleKat = (k: FristKategorie) =>
    setAktiveKat((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const exportIcs = () => {
    downloadText(`MiD-PCT_Fristen_${heute}.ics`, buildIcs(fristen), 'text/calendar;charset=utf-8');
  };

  const copyDigest = async () => {
    try {
      await navigator.clipboard.writeText(digest);
      setKopiert(true);
      setTimeout(() => setKopiert(false), 2000);
    } catch {
      setKopiert(false);
    }
  };

  const printDigest = () => {
    const w = window.open('', '_blank', 'width=720,height=900');
    if (!w) return;
    const pre = w.document.createElement('pre');
    pre.textContent = digest;
    pre.style.cssText = 'font: 13px/1.5 system-ui, sans-serif; white-space: pre-wrap; margin: 32px;';
    w.document.title = 'MiD-PCT Fristen-Digest';
    w.document.body.appendChild(pre);
    w.focus();
    w.print();
  };

  // ── Monatsraster ──
  const tageImMonat = useMemo(() => {
    const first = new Date(monat.y, monat.m, 1);
    const offset = (first.getDay() + 6) % 7; // Montag = 0
    const anzahl = new Date(monat.y, monat.m + 1, 0).getDate();
    const zellen: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= anzahl; d++) {
      zellen.push(`${monat.y}-${String(monat.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (zellen.length % 7) zellen.push(null);
    return zellen;
  }, [monat]);

  const proTag = useMemo(() => {
    const map = new Map<string, Frist[]>();
    gefiltert.forEach((f) => map.set(f.datum, [...(map.get(f.datum) || []), f]));
    return map;
  }, [gefiltert]);

  const monatWechseln = (delta: number) =>
    setMonat(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-zs-blau-schwarz tracking-tight">Fristen &amp; Termine</h1>
          <p className="text-xs text-zinc-500 mt-1">
            Vergaben, Ökoprofit-Termine, Aufgaben, Use-Case-Deadlines und Kontakt-Wiedervorlagen an einem Ort
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDigestOpen(true)}
            className="h-9 px-3 text-sm font-medium rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 inline-flex items-center gap-2 cursor-pointer"
          >
            <Newspaper className="w-4 h-4" /> Wochen-Digest
          </button>
          <button
            type="button"
            onClick={exportIcs}
            className="h-9 px-3 text-sm font-semibold rounded-lg bg-petrol text-white hover:bg-petrol-dark inline-flex items-center gap-2 cursor-pointer"
            title="Alle offenen Fristen als Kalenderdatei für Outlook, Apple oder Google Kalender"
          >
            <CalendarPlus className="w-4 h-4" /> In Kalender übernehmen (.ics)
          </button>
        </div>
      </div>

      {/* Kennzahlen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Überfällig', wert: zaehler.ueberfaellig, ton: zaehler.ueberfaellig ? 'text-red-700' : 'text-zs-blau-schwarz' },
          { label: 'Fällig in 7 Tagen', wert: zaehler.woche, ton: zaehler.woche ? 'text-amber-800' : 'text-zs-blau-schwarz' },
          { label: 'Fällig in 30 Tagen', wert: zaehler.monat, ton: 'text-zs-blau-schwarz' },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-zinc-200 p-5">
            <div className="text-xs font-medium text-zinc-500">{k.label}</div>
            <div className={`text-4xl font-medium tracking-tight tabular-nums mt-2 ${k.ton}`}>{k.wert}</div>
          </div>
        ))}
      </div>

      {/* Filter und Ansicht */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kategorien filtern">
          {FRIST_KATEGORIEN.map((k) => {
            const on = aktiveKat.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => toggleKat(k)}
                className={`h-8 px-3 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  on ? 'bg-white border-zinc-300 text-zs-blau-schwarz' : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: on ? FRIST_FARBEN[k as keyof typeof FRIST_FARBEN] ?? '#a1a1aa' : '#d4d4d8' }} aria-hidden="true" />
                {k}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-600 cursor-pointer">
            <input
              type="checkbox"
              checked={erledigteZeigen}
              onChange={(e) => setErledigteZeigen(e.target.checked)}
              className="accent-[var(--color-petrol)]"
            />
            Erledigte anzeigen
          </label>
          <div className="flex bg-zinc-100 rounded-lg p-0.5" role="group" aria-label="Ansicht">
            {[
              { key: 'liste' as const, label: 'Liste', icon: List },
              { key: 'monat' as const, label: 'Monat', icon: CalendarDays },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.key}
                  type="button"
                  aria-pressed={ansicht === v.key}
                  onClick={() => setAnsicht(v.key)}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    ansicht === v.key ? 'bg-white text-zs-blau-schwarz shadow-xs' : 'text-zinc-600 hover:text-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <section className="bg-white rounded-xl border border-zinc-200 p-5">
        <SaeulenDiagramm
          titel="Offene Fristen je Monat"
          untertitel="Links vom Strich: fällig und noch offen (Rückstand). Rechts: was in den nächsten sechs Monaten kommt. Folgt dem Kategorienfilter."
          spalten={fristenJeMonat(fristen.filter((f) => aktiveKat.includes(f.kategorie)), heute)}
          serien={FRIST_SERIEN.filter((se) => aktiveKat.includes(se.key as never))}
          einheit={['Frist', 'Fristen']}
          heuteMarke
          hoehe={180}
          leerText="Keine offenen Fristen für die gewählten Kategorien."
        />
      </section>

      {ansicht === 'liste' ? (
        <div className="space-y-6">
          {gruppen.length === 0 && (
            <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-sm text-zinc-500">
              Keine Fristen für die gewählten Kategorien.
            </div>
          )}
          {gruppen.map((g) => (
            <section key={g.lage} aria-label={g.titel}>
              <h2 className={`text-sm font-semibold mb-2 flex items-center gap-2 ${g.lage === 'ueberfaellig' ? 'text-red-700' : 'text-zs-blau-schwarz'}`}>
                {g.lage === 'ueberfaellig' && <AlertTriangle className="w-4 h-4" />}
                {g.titel}
                <span className="text-zinc-500 font-normal tabular-nums">{g.items.length}</span>
              </h2>
              <ul className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100 overflow-hidden">
                {g.items.map((f) => (
                  <li key={f.id} className={`flex items-center gap-4 px-4 py-3 ${f.erledigt ? 'opacity-60' : ''}`}>
                    <div className="w-12 shrink-0 text-center leading-none">
                      <div className="text-xl font-medium tabular-nums text-zs-blau-schwarz">{f.datum.slice(8, 10)}</div>
                      <div className="text-[11px] text-zinc-500 mt-1">
                        {MONATE_KURZ[+f.datum.slice(5, 7) - 1]} {f.datum.slice(2, 4)}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-sm font-semibold text-zs-blau-schwarz ${f.erledigt ? 'line-through' : ''}`}>{f.titel}</span>
                        <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${KAT_STYLE[f.kategorie].pill}`}>{f.kategorie}</span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1" title={f.detail}>
                        {f.detail}
                      </p>
                    </div>
                    <div
                      className={`hidden sm:block text-xs tabular-nums shrink-0 ${
                        g.lage === 'ueberfaellig' ? 'text-red-700 font-medium' : g.lage === 'heute' || g.lage === 'woche' ? 'text-amber-800 font-medium' : 'text-zinc-500'
                      }`}
                    >
                      {f.erledigt ? 'erledigt' : relativ(f.datum, heute)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(f.targetPage)}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-petrol hover:bg-petrol/5 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Öffnen <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
            <button
              type="button"
              onClick={() => monatWechseln(-1)}
              className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-600 cursor-pointer"
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-zs-blau-schwarz">
                {MONATE[monat.m]} {monat.y}
              </h2>
              <button
                type="button"
                onClick={() => setMonat({ y: +heute.slice(0, 4), m: +heute.slice(5, 7) - 1 })}
                className="text-xs font-medium text-petrol hover:underline cursor-pointer"
              >
                Heute
              </button>
            </div>
            <button
              type="button"
              onClick={() => monatWechseln(1)}
              className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-600 cursor-pointer"
              aria-label="Nächster Monat"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-xs font-medium text-zinc-500 border-b border-zinc-100">
            {WOCHENTAGE.map((w) => (
              <div key={w} className="px-2 py-2">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {tageImMonat.map((tag, i) => {
              const items = tag ? proTag.get(tag) || [] : [];
              const istHeute = tag === heute;
              return (
                <div
                  key={tag ?? `leer-${i}`}
                  className={`min-h-28 p-1.5 border-b border-r border-zinc-100 ${i % 7 === 6 ? 'border-r-0' : ''} ${tag ? '' : 'bg-zinc-50/60'}`}
                >
                  {tag && (
                    <>
                      <div
                        className={`text-xs tabular-nums w-6 h-6 flex items-center justify-center rounded-full mb-1 ${
                          istHeute ? 'bg-petrol text-white font-semibold' : 'text-zinc-600'
                        }`}
                      >
                        {+tag.slice(8, 10)}
                      </div>
                      <div className="space-y-1">
                        {items.slice(0, 3).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => onNavigate(f.targetPage)}
                            title={`${f.kategorie}: ${f.titel}`}
                            className={`w-full text-left text-[11px] leading-tight px-1.5 py-1 rounded-md truncate cursor-pointer ${KAT_STYLE[f.kategorie].pill} ${
                              f.erledigt ? 'line-through opacity-60' : ''
                            }`}
                          >
                            {f.titel}
                          </button>
                        ))}
                        {items.length > 3 && <div className="text-[11px] text-zinc-500 px-1.5">+{items.length - 3} weitere</div>}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence>
        {digestOpen && (
          <OverlayBackdrop
            className="fixed inset-0 bg-[#041422]/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
            onClick={() => setDigestOpen(false)}
          >
            <ModalPanel
              className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="digest-titel"
            >
              <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
                <div>
                  <h3 id="digest-titel" className="font-display text-lg font-semibold text-zs-blau-schwarz">
                    Wochen-Digest
                  </h3>
                  <p className="text-xs text-zinc-500">Überfälliges und alles, was in den nächsten 14 Tagen fällig wird</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDigestOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
                  aria-label="Schließen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre className="flex-1 overflow-auto px-5 py-4 text-sm leading-relaxed text-zinc-800 whitespace-pre-wrap font-sans">{digest}</pre>
              <div className="px-5 py-3 border-t border-zinc-100 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={printDigest}
                  className="h-9 px-3 text-sm font-medium rounded-lg border border-zinc-200 text-zinc-700 hover:border-zinc-300 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Drucken
                </button>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`MiD-PCT Fristen-Digest ${heute.split('-').reverse().join('.')}`)}&body=${encodeURIComponent(digest)}`}
                  className="h-9 px-3 text-sm font-medium rounded-lg border border-zinc-200 text-zinc-700 hover:border-zinc-300 inline-flex items-center gap-2"
                >
                  <Mail className="w-4 h-4" /> Als E-Mail
                </a>
                <button
                  type="button"
                  onClick={copyDigest}
                  className="h-9 px-3 text-sm font-semibold rounded-lg bg-petrol text-white hover:bg-petrol-dark inline-flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="w-4 h-4" /> {kopiert ? 'Kopiert' : 'Text kopieren'}
                </button>
              </div>
            </ModalPanel>
          </OverlayBackdrop>
        )}
      </AnimatePresence>
    </div>
  );
}
