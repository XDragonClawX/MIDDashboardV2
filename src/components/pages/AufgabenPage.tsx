import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BezugTyp, MitarbeiterStamm, OekoprofitCheckup, Partner, Rechnungsbeleg, Rhythmus, Task, TaskBezug, UseCase, Vergabe, Zahlungsanforderung } from '../../types';
import type { PmDaten } from '../../pmDaten';
import {
  BEZUG_TYPEN,
  bezuegeVon,
  bezugLabel,
  bezugOptionen,
  filterAnsicht,
  istEingang,
  kategorieEntfernen,
  kategorieUmbenennen,
  mitBezuegen,
  sortiereAufgaben,
  vorschlaege,
  type Ansicht,
  type AufgabenQuellen,
  type Vorschlag,
} from '../../aufgaben';
import { formatDate } from '../../utils';
import { punkteFuer, type Spielstand } from '../../aufgabenSpiel';
import { naechsteFrist, RHYTHMEN, RHYTHMUS_LABEL } from '../../wiederholung';
import AufgabenSpielLeiste from '../ui/AufgabenSpielLeiste';
import { AnimatePresence, motion } from 'motion/react';
import { BewegteListe, Haken, ListenEintragLi } from '../ui/Bewegung';
import { useRueckgaengig, wiederEinfuegen } from '../ui/Rueckgaengig';
import { PageHeader, btnPrimaer, btnSekundaer, eingabe } from '../ui/PmUi';
import {
  Inbox,
  Repeat,
  CalendarClock,
  CalendarDays,
  ListTodo,
  CheckCircle2,
  Circle,
  CircleDot,
  Plus,
  X,
  Tag,
  Link2,
  Trash2,
  ChevronDown,
  ChevronRight,
  Search,
  Pencil,
  Sparkles,
  LayoutList,
  Columns3,
  GripVertical,
} from 'lucide-react';

interface AufgabenPageProps {
  tasks: Task[];
  usecases: UseCase[];
  vergaben: Vergabe[];
  rechnungen: Rechnungsbeleg[];
  zas: Zahlungsanforderung[];
  partners: Partner[];
  oekoprofitCheckups: OekoprofitCheckup[];
  mitarbeiterStamm: MitarbeiterStamm[];
  pmDaten: PmDaten;
  onUpdatePm: (patch: Partial<PmDaten>) => void;
  onSetTasks: (fn: (prev: Task[]) => Task[], logText: string) => void;
  /** Spielstand; null in der neutralen Prüfungsansicht */
  spielstand?: Spielstand | null;
  onNavigate: (page: string) => void;
  onAddTask: (task: Omit<Task, 'id' | 'createdAt'>) => void;
  onUpdateTask: (id: number, task: Partial<Task>) => void;
  onDeleteTask: (id: number) => void;
  initialStatus?: string;
  onStatusChange?: (status: string) => void;
}

const heuteISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const PRIO_PUNKT: Record<Task['priority'], string> = { hoch: 'bg-red-500', mittel: 'bg-amber-400', niedrig: 'bg-zinc-300' };
const PRIO_LABEL: Record<Task['priority'], string> = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };
const STATUS_LABEL: Record<Task['status'], string> = { offen: 'Offen', in_bearbeitung: 'In Bearbeitung', erledigt: 'Erledigt' };
const typMeta = (typ: BezugTyp) => BEZUG_TYPEN.find((b) => b.typ === typ)!;

const ANSICHTEN: { id: Ansicht; label: string; icon: typeof Inbox }[] = [
  { id: 'eingang', label: 'Eingang', icon: Inbox },
  { id: 'faellig', label: 'Fällig & überfällig', icon: CalendarClock },
  { id: 'woche', label: 'Nächste 7 Tage', icon: CalendarDays },
  { id: 'offen', label: 'Alle offenen', icon: ListTodo },
  { id: 'erledigt', label: 'Erledigt', icon: CheckCircle2 },
];

function ansichtTitel(a: Ansicht): string {
  const fest = ANSICHTEN.find((x) => x.id === a);
  if (fest) return fest.label;
  if (a === 'alle') return 'Alle Aufgaben';
  if (a.startsWith('typ:')) return typMeta(a.slice(4) as BezugTyp).label;
  return a.slice(4);
}

/** Eingabe, die erst beim Verlassen (oder Enter) übernimmt: ein Protokolleintrag statt einem je Tastendruck. */
function BlurFeld({ wert, onCommit, mehrzeilig, className, placeholder, ariaLabel }: { wert: string; onCommit: (v: string) => void; mehrzeilig?: boolean; className?: string; placeholder?: string; ariaLabel?: string }) {
  const [v, setV] = useState(wert);
  useEffect(() => setV(wert), [wert]);
  const commit = () => {
    if (v !== wert) onCommit(v);
  };
  return mehrzeilig ? (
    <textarea aria-label={ariaLabel} placeholder={placeholder} className={className} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} rows={3} />
  ) : (
    <input
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={className}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

/** Auswahl von Modul-Bezügen und Kategorien, für eine oder mehrere Aufgaben. */
function ZuordnenPanel({
  quellen,
  kategorien,
  aktiveBezuege,
  aktiveKategorien,
  onBezug,
  onKategorie,
  onNeueKategorie,
  onClose,
}: {
  quellen: AufgabenQuellen;
  kategorien: string[];
  aktiveBezuege: TaskBezug[];
  aktiveKategorien: string[];
  onBezug: (b: TaskBezug) => void;
  onKategorie: (k: string) => void;
  onNeueKategorie: (k: string) => void;
  onClose: () => void;
}) {
  const [typ, setTyp] = useState<BezugTyp | 'kategorie'>('usecase');
  const [suche, setSuche] = useState('');
  const [neu, setNeu] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const klick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', klick);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', klick);
      document.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  const optionen = typ === 'kategorie' ? [] : bezugOptionen(typ, quellen).filter((o) => o.label.toLowerCase().includes(suche.toLowerCase()));
  return (
    <div ref={ref} role="dialog" aria-label="Zuordnen" className="absolute z-30 right-0 top-full mt-1 w-[22rem] bg-white rounded-xl border border-zinc-200 shadow-xl p-3 text-sm">
      <div className="flex flex-wrap gap-1 mb-2">
        {[...BEZUG_TYPEN.map((b) => ({ id: b.typ as BezugTyp | 'kategorie', label: b.label })), { id: 'kategorie' as const, label: 'Kategorien' }].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTyp(t.id);
              setSuche('');
            }}
            className={`px-2 py-1 rounded-md text-xs cursor-pointer ${typ === t.id ? 'bg-petrol text-white font-semibold' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {typ === 'kategorie' ? (
        <div>
          <ul className="max-h-56 overflow-auto space-y-0.5">
            {kategorien.map((k) => (
              <li key={k}>
                <label className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-50 cursor-pointer">
                  <input type="checkbox" checked={aktiveKategorien.includes(k)} onChange={() => onKategorie(k)} className="accent-petrol" />
                  {k}
                </label>
              </li>
            ))}
          </ul>
          <form
            className="flex gap-1 mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (neu.trim()) {
                onNeueKategorie(neu.trim());
                setNeu('');
              }
            }}
          >
            <input className={`${eingabe} flex-1`} placeholder="Neue Kategorie" value={neu} onChange={(e) => setNeu(e.target.value)} aria-label="Neue Kategorie" />
            <button className={btnSekundaer} type="submit">
              <Plus className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <div>
          <input className={`${eingabe} w-full mb-2`} placeholder={`${typMeta(typ).einzahl} suchen …`} value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Suchen" autoFocus />
          <ul className="max-h-56 overflow-auto space-y-0.5">
            {optionen.length === 0 && <li className="px-2 py-3 text-zinc-500 text-xs">Keine Einträge.</li>}
            {optionen.map((o) => {
              const an = aktiveBezuege.some((b) => b.typ === typ && b.id === o.id);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => onBezug({ typ, id: o.id })}
                    className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer ${an ? 'bg-petrol/10 text-petrol-dark font-medium' : 'hover:bg-zinc-50 text-zinc-800'}`}
                  >
                    {an ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Circle className="w-4 h-4 shrink-0 text-zinc-300" />}
                    <span className="truncate">{o.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AufgabenPage({
  tasks,
  usecases,
  vergaben,
  rechnungen,
  zas,
  partners,
  oekoprofitCheckups,
  mitarbeiterStamm,
  pmDaten,
  onUpdatePm,
  onSetTasks,
  spielstand = null,
  onNavigate,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  initialStatus = 'all',
  onStatusChange,
}: AufgabenPageProps) {
  const heute = heuteISO();
  const kategorien = pmDaten.aufgabenKategorien;
  const quellen: AufgabenQuellen = useMemo(
    () => ({ usecases, vergaben, zas, rechnungen, partners, oekoprofitCheckups, mitarbeiterStamm, meilensteine: pmDaten.meilensteine }),
    [usecases, vergaben, zas, rechnungen, partners, oekoprofitCheckups, mitarbeiterStamm, pmDaten.meilensteine]
  );

  const startAnsicht = (s: string): Ansicht => (s === 'erledigt' ? 'erledigt' : s === 'offen' || s === 'in_bearbeitung' ? 'offen' : tasks.some(istEingang) ? 'eingang' : 'offen');
  const [ansicht, setAnsichtState] = useState<Ansicht>(() => startAnsicht(initialStatus));
  useEffect(() => {
    if (initialStatus && initialStatus !== 'all') setAnsichtState(startAnsicht(initialStatus));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStatus]);
  const setAnsicht = (a: Ansicht) => {
    setAnsichtState(a);
    setAuswahl(new Set());
    setHalten(new Set());
    onStatusChange?.(a === 'erledigt' ? 'erledigt' : a === 'offen' ? 'offen' : 'all');
  };

  const [darstellung, setDarstellung] = useState<'liste' | 'board'>('liste');
  const [suche, setSuche] = useState('');
  const [prioFilter, setPrioFilter] = useState<'alle' | Task['priority']>('alle');
  const [offenId, setOffenId] = useState<number | null>(null);
  const [zuordnenId, setZuordnenId] = useState<number | 'auswahl' | null>(null);
  const [auswahl, setAuswahl] = useState<Set<number>>(new Set());
  const [loeschId, setLoeschId] = useState<number | null>(null);
  const [dropZiel, setDropZiel] = useState<string | null>(null);
  // Punkte-Einblendung und Hinweis bei erreichtem Tagesziel
  const [meldung, setMeldung] = useState<{ key: number; text: string; sub?: string; ziel?: boolean } | null>(null);
  const meldungTimer = useRef<number | undefined>(undefined);
  const zeige = (text: string, sub?: string, ziel?: boolean) => {
    window.clearTimeout(meldungTimer.current);
    setMeldung({ key: Date.now(), text, sub, ziel });
    meldungTimer.current = window.setTimeout(() => setMeldung(null), ziel ? 4000 : 2400);
  };
  useEffect(() => () => window.clearTimeout(meldungTimer.current), []);
  const warErreicht = useRef<boolean | null>(null);
  useEffect(() => {
    if (!spielstand) return;
    if (warErreicht.current === false && spielstand.zielErreicht)
      zeige('Tagesziel erreicht!', spielstand.serie.current > 1 ? `Serie: ${spielstand.serie.current} Werktage in Folge` : 'Der erste Tag einer neuen Serie', true);
    warErreicht.current = spielstand.zielErreicht;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spielstand?.zielErreicht]);
  /** Punkte melden, wenn Aufgaben erledigt werden (Vorschau mit heutigem Stempel). */
  const meldePunkte = (liste: Task[]) => {
    const offenListe = liste.filter((t) => t.status !== 'erledigt');
    // wiederkehrende Aufgaben: Hinweis auf die nächste Fälligkeit
    const wieder = offenListe.filter((t) => t.wiederholung && !t.folgeId);
    const folgeText =
      wieder.length === 1
        ? `nächste am ${formatDate(naechsteFrist(wieder[0].dueDate, wieder[0].wiederholung!, heute))}`
        : wieder.length > 1
          ? `${wieder.length} Folgeaufgaben angelegt`
          : '';
    const p = spielstand ? offenListe.map((t) => punkteFuer({ ...t, status: 'erledigt', erledigtAm: heute })) : [];
    const summe = p.reduce((s, x) => s + x.gesamt, 0);
    if (!summe) {
      if (folgeText) zeige(wieder.length === 1 ? 'Wiederkehrende Aufgabe erledigt' : 'Wiederkehrende Aufgaben erledigt', folgeText);
      return;
    }
    const gruende = [p.some((x) => x.fristBonus) && 'Frist eingehalten', p.some((x) => x.sortierBonus) && 'einsortiert', folgeText].filter(Boolean).join(' · ');
    zeige(`+${summe} Punkte`, gruende || undefined);
  };
  /** gerade bearbeitete Aufgaben bleiben in der Ansicht stehen, bis man sie wechselt */
  const [halten, setHalten] = useState<Set<number>>(new Set());
  const meldeLoeschung = useRueckgaengig();
  const merke = (id: number) => setHalten((h) => (h.has(id) ? h : new Set(h).add(id)));

  // ── Schnellerfassung ──
  const [neuTitel, setNeuTitel] = useState('');
  const [neuFrist, setNeuFrist] = useState('');
  const [neuPrio, setNeuPrio] = useState<Task['priority']>('mittel');
  const [neuAuswahl, setNeuAuswahl] = useState<Vorschlag[]>([]);
  const neuVorschlaege = useMemo(() => (neuTitel.trim().length >= 3 ? vorschlaege(neuTitel, quellen, kategorien) : []), [neuTitel, quellen, kategorien]);
  const istGewaehlt = (v: Vorschlag) => neuAuswahl.some((x) => x.label === v.label && x.grund === v.grund);

  const erfassen = (e: React.FormEvent) => {
    e.preventDefault();
    const title = neuTitel.trim();
    if (!title) return;
    // In einer Modul- oder Kategorie-Ansicht landet die neue Aufgabe direkt dort.
    const bezuege: TaskBezug[] = neuAuswahl.filter((v) => v.bezug).map((v) => v.bezug!);
    const kats = neuAuswahl.filter((v) => v.kategorie).map((v) => v.kategorie!);
    if (ansicht.startsWith('kat:') && !kats.includes(ansicht.slice(4))) kats.push(ansicht.slice(4));
    onAddTask(
      mitBezuegen(
        { title, description: '', dueDate: neuFrist || null, status: 'offen', priority: neuPrio, kategorien: kats } as Omit<Task, 'id' | 'createdAt'>,
        bezuege
      )
    );
    setNeuTitel('');
    setNeuFrist('');
    setNeuPrio('mittel');
    setNeuAuswahl([]);
  };

  // ── Gefilterte Liste ──
  const zaehler = (a: Ansicht) => filterAnsicht(tasks, a, heute).length;
  const sichtbar = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const inAnsicht = new Set(filterAnsicht(tasks, ansicht, heute).map((t) => t.id));
    return sortiereAufgaben(
      tasks.filter((t) => inAnsicht.has(t.id) || halten.has(t.id)).filter(
        (t) =>
          (prioFilter === 'alle' || t.priority === prioFilter) &&
          (!q ||
            t.title.toLowerCase().includes(q) ||
            (t.description || '').toLowerCase().includes(q) ||
            bezuegeVon(t).some((b) => bezugLabel(b, quellen).toLowerCase().includes(q)) ||
            (t.kategorien || []).some((k) => k.toLowerCase().includes(q)))
      )
    );
  }, [tasks, ansicht, heute, suche, prioFilter, quellen, halten]);

  // ── Änderungen an einzelnen Aufgaben ──
  const setBezuege = (t: Task, b: TaskBezug[]) => {
    merke(t.id);
    onUpdateTask(t.id, { bezuege: b });
  };
  const toggleBezug = (t: Task, b: TaskBezug) => {
    const alt = bezuegeVon(t);
    setBezuege(t, alt.some((x) => x.typ === b.typ && x.id === b.id) ? alt.filter((x) => !(x.typ === b.typ && x.id === b.id)) : [...alt, b]);
  };
  const toggleKategorie = (t: Task, k: string) => {
    const alt = t.kategorien || [];
    merke(t.id);
    onUpdateTask(t.id, { kategorien: alt.includes(k) ? alt.filter((x) => x !== k) : [...alt, k] });
  };
  const uebernehmeVorschlag = (t: Task, v: Vorschlag) => (v.bezug ? setBezuege(t, [...bezuegeVon(t), v.bezug]) : toggleKategorie(t, v.kategorie!));
  const toggleErledigt = (t: Task) => {
    merke(t.id);
    if (t.status !== 'erledigt') meldePunkte([t]);
    onUpdateTask(t.id, { status: t.status === 'erledigt' ? 'offen' : 'erledigt' });
  };

  // ── Kategorien verwalten ──
  const [neueKat, setNeueKat] = useState('');
  const [umbenennen, setUmbenennen] = useState<{ alt: string; neu: string } | null>(null);
  const kategorieAnlegen = (k: string) => {
    const name = k.trim().slice(0, 60);
    if (name && !kategorien.includes(name)) onUpdatePm({ aufgabenKategorien: [...kategorien, name] });
    return name;
  };
  const kategorieUmbenennenAusfuehren = () => {
    if (!umbenennen) return;
    const neu = umbenennen.neu.trim().slice(0, 60);
    if (neu && neu !== umbenennen.alt) {
      onUpdatePm({ aufgabenKategorien: [...new Set(kategorien.map((k) => (k === umbenennen.alt ? neu : k)))] });
      onSetTasks((prev) => kategorieUmbenennen(prev, umbenennen.alt, neu), `Aufgaben-Kategorie "${umbenennen.alt}" in "${neu}" umbenannt.`);
      if (ansicht === `kat:${umbenennen.alt}`) setAnsichtState(`kat:${neu}`);
    }
    setUmbenennen(null);
  };
  const kategorieLoeschen = (k: string) => {
    if (!window.confirm(`Kategorie „${k}“ löschen? Die Aufgaben bleiben erhalten, nur die Kategorie wird entfernt.`)) return;
    onUpdatePm({ aufgabenKategorien: kategorien.filter((x) => x !== k) });
    onSetTasks((prev) => kategorieEntfernen(prev, k), `Aufgaben-Kategorie "${k}" gelöscht.`);
    if (ansicht === `kat:${k}`) setAnsicht('offen');
  };

  // ── Mehrfachauswahl ──
  const ausgewaehlt = tasks.filter((t) => auswahl.has(t.id));
  const toggleAuswahl = (id: number) =>
    setAuswahl((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const sammel = (fn: (t: Task) => Task, text: string) => (setHalten((h) => new Set([...h, ...auswahl])), onSetTasks((prev) => prev.map((t) => (auswahl.has(t.id) ? fn(t) : t)), `${auswahl.size} Aufgaben: ${text}`));
  const sammelBezug = (b: TaskBezug) => {
    const alleHaben = ausgewaehlt.every((t) => bezuegeVon(t).some((x) => x.typ === b.typ && x.id === b.id));
    sammel(
      (t) => {
        const alt = bezuegeVon(t).filter((x) => !(x.typ === b.typ && x.id === b.id));
        return mitBezuegen(t, alleHaben ? alt : [...alt, b]);
      },
      `${alleHaben ? 'Bezug entfernt' : 'zugeordnet zu'} ${bezugLabel(b, quellen)}.`
    );
  };
  const sammelKategorie = (k: string) => {
    const alleHaben = ausgewaehlt.every((t) => (t.kategorien || []).includes(k));
    sammel(
      (t) => ({ ...t, kategorien: alleHaben ? (t.kategorien || []).filter((x) => x !== k) : [...(t.kategorien || []), k] }),
      `Kategorie "${k}" ${alleHaben ? 'entfernt' : 'gesetzt'}.`
    );
  };

  // ── Ziehen & Ablegen ──
  const onDragStart = (e: React.DragEvent, id: number) => {
    const ids = auswahl.has(id) ? [...auswahl] : [id];
    e.dataTransfer.setData('text/plain', ids.join(','));
    e.dataTransfer.effectAllowed = 'move';
  };
  const dropProps = (ziel: string, anwenden: (ids: number[]) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDropZiel(ziel);
    },
    onDragLeave: () => setDropZiel((z) => (z === ziel ? null : z)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDropZiel(null);
      const ids = e.dataTransfer
        .getData('text/plain')
        .split(',')
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length) anwenden(ids);
    },
  });
  const ablegenKategorie = (k: string) => (ids: number[]) =>
    onSetTasks((prev) => prev.map((t) => (ids.includes(t.id) ? { ...t, kategorien: [...new Set([...(t.kategorien || []), k])] } : t)), `${ids.length} Aufgabe(n) in Kategorie "${k}" verschoben.`);
  const ablegenStatus = (s: Task['status']) => (ids: number[]) =>
    (s === 'erledigt' && meldePunkte(tasks.filter((t) => ids.includes(t.id))), onSetTasks((prev) => prev.map((t) => (ids.includes(t.id) ? { ...t, status: s, updatedAt: heute } : t)), `${ids.length} Aufgabe(n) auf "${STATUS_LABEL[s]}" gesetzt.`));

  // ── Darstellung einer Zeile ──
  const chips = (t: Task) => (
    <>
      {bezuegeVon(t).map((b) => (
        <span key={`${b.typ}-${b.id}`} className="inline-flex items-center rounded-md bg-petrol/10 text-petrol-dark text-xs max-w-[16rem]">
          <button type="button" onClick={() => onNavigate(typMeta(b.typ).page)} className="pl-2 py-0.5 truncate cursor-pointer hover:underline" title={`${typMeta(b.typ).einzahl} öffnen`}>
            <span className="font-semibold">{typMeta(b.typ).einzahl}:</span> {bezugLabel(b, quellen)}
          </button>
          <button type="button" onClick={() => toggleBezug(t, b)} className="px-1 py-0.5 cursor-pointer hover:text-red-700" aria-label={`Bezug ${bezugLabel(b, quellen)} entfernen`}>
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
      {(t.kategorien || []).map((k) => (
        <span key={k} className="inline-flex items-center rounded-md bg-zs-signal-gelb/30 text-zs-blau-schwarz text-xs">
          <button type="button" onClick={() => setAnsicht(`kat:${k}`)} className="pl-2 py-0.5 cursor-pointer hover:underline inline-flex items-center gap-1">
            <Tag className="w-3 h-3" />
            {k}
          </button>
          <button type="button" onClick={() => toggleKategorie(t, k)} className="px-1 py-0.5 cursor-pointer hover:text-red-700" aria-label={`Kategorie ${k} entfernen`}>
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
    </>
  );

  const fristPill = (t: Task) => {
    if (!t.dueDate) return null;
    const ueber = t.status !== 'erledigt' && t.dueDate < heute;
    const heuteF = t.status !== 'erledigt' && t.dueDate === heute;
    return (
      <span className={`text-xs tabular-nums whitespace-nowrap ${ueber ? 'text-red-700 font-semibold' : heuteF ? 'text-amber-800 font-semibold' : 'text-zinc-600'}`}>
        {ueber ? 'überfällig · ' : heuteF ? 'heute · ' : ''}
        {formatDate(t.dueDate)}
      </span>
    );
  };

  const statusKnopf = (t: Task) => (
    <button
      type="button"
      onClick={() => toggleErledigt(t)}
      className="mt-0.5 shrink-0 cursor-pointer text-zinc-400 hover:text-petrol"
      aria-label={t.status === 'erledigt' ? `„${t.title}“ wieder öffnen` : `„${t.title}“ als erledigt markieren`}
    >
      <Haken an={t.status === 'erledigt'}>
        {t.status === 'erledigt' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : t.status === 'in_bearbeitung' ? <CircleDot className="w-5 h-5 text-petrol" /> : <Circle className="w-5 h-5" />}
      </Haken>
    </button>
  );

  const zeile = (t: Task) => {
    const offen = offenId === t.id;
    const vs = t.status !== 'erledigt' && bezuegeVon(t).length === 0 ? vorschlaege(`${t.title} ${t.description || ''}`, quellen, kategorien, bezuegeVon(t)).filter((v) => !v.kategorie || !(t.kategorien || []).includes(v.kategorie)) : [];
    return (
      <ListenEintragLi
        key={t.id}
        draggable
        onDragStartCapture={(e) => onDragStart(e, t.id)}
        className={`group bg-white border rounded-xl transition-colors ${auswahl.has(t.id) ? 'border-petrol ring-1 ring-petrol/30' : 'border-zinc-200 hover:border-zinc-300'}`}
      >
        <div className="flex items-start gap-2.5 px-3 py-2.5">
          <GripVertical className="w-4 h-4 mt-1 text-zinc-300 opacity-0 group-hover:opacity-100 cursor-grab shrink-0" aria-hidden />
          <input type="checkbox" checked={auswahl.has(t.id)} onChange={() => toggleAuswahl(t.id)} className="mt-1.5 accent-petrol shrink-0" aria-label={`„${t.title}“ auswählen`} />
          {statusKnopf(t)}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => setOffenId(offen ? null : t.id)}
                className={`text-left text-sm font-medium cursor-pointer inline-flex items-center gap-1 ${t.status === 'erledigt' ? 'line-through text-zinc-500' : 'text-zs-blau-schwarz'}`}
                aria-expanded={offen}
              >
                {offen ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-zinc-400" />}
                {t.title}
              </button>
              <span className={`w-2 h-2 rounded-full ${PRIO_PUNKT[t.priority]}`} title={`Priorität ${PRIO_LABEL[t.priority]}`} aria-label={`Priorität ${PRIO_LABEL[t.priority]}`} />
              {t.status === 'in_bearbeitung' && <span className="text-xs text-petrol-dark font-medium">in Bearbeitung</span>}
              {fristPill(t)}
              {t.wiederholung && (
                <span className="inline-flex items-center gap-1 text-xs text-petrol-dark whitespace-nowrap" title={`Wiederkehrend: ${RHYTHMUS_LABEL[t.wiederholung]}`}>
                  <Repeat className="w-3 h-3" aria-hidden="true" />
                  {RHYTHMUS_LABEL[t.wiederholung]}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 empty:hidden">
              {chips(t)}
              {vs.map((v) => (
                <button
                  key={v.label + v.grund}
                  type="button"
                  onClick={() => uebernehmeVorschlag(t, v)}
                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-petrol/50 text-petrol-dark text-xs px-2 py-0.5 cursor-pointer hover:bg-petrol/5"
                  title={`Vorschlag (${v.grund}) übernehmen`}
                >
                  <Sparkles className="w-3 h-3" />
                  {v.bezug ? `${typMeta(v.bezug.typ).einzahl}: ` : ''}
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative shrink-0">
            <button type="button" onClick={() => setZuordnenId(zuordnenId === t.id ? null : t.id)} className="h-8 px-2 text-xs rounded-lg border border-zinc-200 text-zinc-700 hover:border-petrol hover:text-petrol inline-flex items-center gap-1 cursor-pointer">
              <Link2 className="w-3.5 h-3.5" /> Zuordnen
            </button>
            {zuordnenId === t.id && (
              <ZuordnenPanel
                quellen={quellen}
                kategorien={kategorien}
                aktiveBezuege={bezuegeVon(t)}
                aktiveKategorien={t.kategorien || []}
                onBezug={(b) => toggleBezug(t, b)}
                onKategorie={(k) => toggleKategorie(t, k)}
                onNeueKategorie={(k) => {
                  const name = kategorieAnlegen(k);
                  if (name && !(t.kategorien || []).includes(name)) {
                    merke(t.id);
                    onUpdateTask(t.id, { kategorien: [...(t.kategorien || []), name] });
                  }
                }}
                onClose={() => setZuordnenId(null)}
              />
            )}
          </div>
        </div>
        {offen && (
          <div className="border-t border-zinc-100 px-4 py-3 grid gap-3 md:grid-cols-[1fr_auto] bg-zinc-50/60 rounded-b-xl">
            <div className="space-y-2">
              <BlurFeld ariaLabel="Titel" className={`${eingabe} w-full font-medium`} wert={t.title} onCommit={(v) => v.trim() && onUpdateTask(t.id, { title: v.trim() })} />
              <BlurFeld ariaLabel="Beschreibung" mehrzeilig placeholder="Notizen, nächste Schritte …" className="w-full px-2.5 py-2 text-sm rounded-lg border border-zinc-200 bg-white focus:outline-none focus:ring-2 focus:ring-petrol/30" wert={t.description || ''} onCommit={(v) => onUpdateTask(t.id, { description: v })} />
            </div>
            <div className="flex md:flex-col gap-2 flex-wrap">
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Frist
                <input type="date" className={eingabe} value={t.dueDate || ''} onChange={(e) => onUpdateTask(t.id, { dueDate: e.target.value || null })} />
              </label>
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Priorität
                <select className={eingabe} value={t.priority} onChange={(e) => onUpdateTask(t.id, { priority: e.target.value as Task['priority'] })}>
                  {(['hoch', 'mittel', 'niedrig'] as const).map((p) => (
                    <option key={p} value={p}>
                      {PRIO_LABEL[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Wiederholung
                <select
                  className={eingabe}
                  value={t.wiederholung || ''}
                  onChange={(e) => onUpdateTask(t.id, { wiederholung: (e.target.value || undefined) as Rhythmus | undefined })}
                  title="Beim Erledigen entsteht automatisch die nächste Aufgabe"
                >
                  <option value="">einmalig</option>
                  {RHYTHMEN.map((r) => (
                    <option key={r} value={r}>
                      {RHYTHMUS_LABEL[r]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Status
                <select className={eingabe} value={t.status} onChange={(e) => {
                  if (e.target.value === 'erledigt') meldePunkte([t]);
                  onUpdateTask(t.id, { status: e.target.value as Task['status'] });
                }}>
                  {(['offen', 'in_bearbeitung', 'erledigt'] as const).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              {loeschId === t.id ? (
                <div className="flex gap-1 items-end">
                  <button type="button" className="h-9 px-3 text-sm font-semibold rounded-lg bg-red-600 text-white cursor-pointer" onClick={() => { onDeleteTask(t.id); setLoeschId(null); setOffenId(null); }}>
                    Löschen
                  </button>
                  <button type="button" className={btnSekundaer} onClick={() => setLoeschId(null)}>
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button type="button" className={`${btnSekundaer} md:mt-auto text-red-700`} onClick={() => setLoeschId(t.id)}>
                  <Trash2 className="w-4 h-4" /> Löschen
                </button>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 md:col-span-2">
              Angelegt {formatDate(t.createdAt)}
              {t.updatedAt ? ` · geändert ${formatDate(t.updatedAt)}` : ''}
              {t.quelle?.startsWith('uc-todo:') ? ' · übernommen aus den To-dos des Use Cases' : ''}
            </p>
          </div>
        )}
      </ListenEintragLi>
    );
  };

  const navKnopf = (id: Ansicht, label: string, Icon: typeof Inbox | null, anzahl: number, drop?: ReturnType<typeof dropProps>, extra?: React.ReactNode) => (
    <div
      key={id}
      {...drop}
      className={`group/nav flex items-center rounded-lg ${dropZiel === id ? 'ring-2 ring-petrol bg-petrol/5' : ''} ${ansicht === id ? 'bg-petrol/10' : 'hover:bg-zinc-100'}`}
    >
      <button type="button" onClick={() => setAnsicht(id)} aria-current={ansicht === id ? 'true' : undefined} className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 text-sm cursor-pointer text-left ${ansicht === id ? 'text-petrol-dark font-semibold' : 'text-zinc-700'}`}>
        {Icon ? <Icon className="w-4 h-4 shrink-0" /> : <Tag className="w-3.5 h-3.5 shrink-0 text-zinc-500" />}
        <span className="truncate flex-1">{label}</span>
        {anzahl > 0 && (
          <span className={`text-xs tabular-nums ${id === 'eingang' ? 'min-w-5 h-5 px-1.5 rounded-full bg-zs-signal-gelb text-zs-blau-schwarz font-bold inline-flex items-center justify-center' : 'text-zinc-500'}`}>{anzahl}</span>
        )}
      </button>
      {extra}
    </div>
  );

  const offeneAnzahl = (a: Ansicht) => filterAnsicht(tasks, a, heute).filter((t) => t.status !== 'erledigt').length;
  const eingangLeer = ansicht === 'eingang' && sichtbar.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        titel="Aufgaben & To-Dos"
        untertitel="Alles erst in den Eingang schreiben, später zuordnen: zu Use Cases, Vergaben, Rechnungen, Partnern oder eigenen Kategorien. Eine Aufgabe kann mehreren Stellen zugeordnet sein; Use-Case-To-dos erscheinen hier und im Use Case."
      >
        <div role="group" aria-label="Darstellung" className="inline-flex p-1 bg-zinc-100/80 border border-zinc-200 rounded-xl">
          {(
            [
              ['liste', 'Liste', LayoutList],
              ['board', 'Board', Columns3],
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={darstellung === id} onClick={() => setDarstellung(id)} className={`px-3 py-1.5 text-sm rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${darstellung === id ? 'bg-white text-zs-blau-schwarz font-semibold shadow-sm' : 'text-zinc-600 hover:text-zinc-900'}`}>
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </PageHeader>

      {/* Schnellerfassung */}
      <form onSubmit={erfassen} className="bg-white rounded-xl border border-zinc-200 p-3 shadow-sm">
        <div className="flex flex-wrap gap-2 items-center">
          <Plus className="w-5 h-5 text-petrol ml-1 shrink-0" aria-hidden />
          <input
            className="flex-1 min-w-[14rem] h-10 px-2 text-[15px] bg-transparent focus:outline-none placeholder:text-zinc-500"
            placeholder={ansicht.startsWith('kat:') ? `Neue Aufgabe in „${ansicht.slice(4)}“ … (Enter)` : 'Neue Aufgabe erfassen … (Enter legt sie in den Eingang)'}
            value={neuTitel}
            onChange={(e) => {
              setNeuTitel(e.target.value);
              setNeuAuswahl((a) => a.filter((v) => vorschlaege(e.target.value, quellen, kategorien).some((x) => x.label === v.label)));
            }}
            aria-label="Neue Aufgabe"
          />
          <input type="date" className={eingabe} value={neuFrist} onChange={(e) => setNeuFrist(e.target.value)} aria-label="Frist der neuen Aufgabe" />
          <select className={eingabe} value={neuPrio} onChange={(e) => setNeuPrio(e.target.value as Task['priority'])} aria-label="Priorität der neuen Aufgabe">
            {(['hoch', 'mittel', 'niedrig'] as const).map((p) => (
              <option key={p} value={p}>
                {PRIO_LABEL[p]}
              </option>
            ))}
          </select>
          <button type="submit" className={btnPrimaer} disabled={!neuTitel.trim()}>
            Erfassen
          </button>
        </div>
        {neuVorschlaege.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2 ml-8 text-xs">
            <span className="text-zinc-600 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-petrol" /> Gleich zuordnen?
            </span>
            {neuVorschlaege.map((v) => (
              <button
                key={v.label + v.grund}
                type="button"
                aria-pressed={istGewaehlt(v)}
                onClick={() => setNeuAuswahl((a) => (istGewaehlt(v) ? a.filter((x) => !(x.label === v.label && x.grund === v.grund)) : [...a, v]))}
                className={`rounded-md px-2 py-0.5 cursor-pointer border ${istGewaehlt(v) ? 'bg-petrol text-white border-petrol' : 'border-dashed border-petrol/50 text-petrol-dark hover:bg-petrol/5'}`}
                title={v.grund}
              >
                {v.bezug ? `${typMeta(v.bezug.typ).einzahl}: ` : 'Kategorie: '}
                {v.label}
              </button>
            ))}
          </div>
        )}
      </form>

      {spielstand && <AufgabenSpielLeiste s={spielstand} onZiel={(n) => onUpdatePm({ aufgabenTagesziel: n })} />}

      <div aria-live="polite" aria-label="Punkte" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
        <AnimatePresence>
          {meldung && (
            <motion.div
              key={meldung.key}
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className={`px-4 py-2.5 rounded-xl shadow-lg text-center ${meldung.ziel ? 'bg-emerald-600 text-white' : 'bg-zs-blau-schwarz text-white'}`}
            >
              <div className="text-sm font-semibold tabular-nums">{meldung.text}</div>
              {meldung.sub && <div className="text-xs text-white/85">{meldung.sub}</div>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="grid gap-6 lg:grid-cols-[15rem_1fr] items-start">
        {/* Seitenleiste */}
        <aside className="bg-white rounded-xl border border-zinc-200 p-2 space-y-4 lg:sticky lg:top-4">
          <nav aria-label="Ansichten" className="space-y-0.5">
            {ANSICHTEN.map((a) => navKnopf(a.id, a.label, a.icon, a.id === 'erledigt' ? 0 : zaehler(a.id), a.id === 'erledigt' ? dropProps('erledigt', ablegenStatus('erledigt')) : undefined))}
          </nav>
          <div>
            <div className="px-2.5 pb-1 text-xs font-medium text-zinc-500">Module</div>
            <nav aria-label="Module" className="space-y-0.5">
              {BEZUG_TYPEN.map((b) => navKnopf(`typ:${b.typ}`, b.label, Link2, offeneAnzahl(`typ:${b.typ}`)))}
            </nav>
          </div>
          <div>
            <div className="px-2.5 pb-1 text-xs font-medium text-zinc-500">Kategorien</div>
            <nav aria-label="Kategorien" className="space-y-0.5">
              {kategorien.map((k) =>
                umbenennen?.alt === k ? (
                  <form key={k} className="px-1" onSubmit={(e) => { e.preventDefault(); kategorieUmbenennenAusfuehren(); }}>
                    <input autoFocus className={`${eingabe} w-full h-8`} value={umbenennen.neu} onChange={(e) => setUmbenennen({ alt: k, neu: e.target.value })} onBlur={kategorieUmbenennenAusfuehren} onKeyDown={(e) => e.key === 'Escape' && setUmbenennen(null)} aria-label={`Kategorie ${k} umbenennen`} />
                  </form>
                ) : (
                  navKnopf(
                    `kat:${k}`,
                    k,
                    null,
                    offeneAnzahl(`kat:${k}`),
                    dropProps(`kat:${k}`, ablegenKategorie(k)),
                    <span className="flex opacity-0 group-hover/nav:opacity-100 focus-within:opacity-100 pr-1">
                      <button type="button" className="p-1 text-zinc-500 hover:text-petrol cursor-pointer" onClick={() => setUmbenennen({ alt: k, neu: k })} aria-label={`Kategorie ${k} umbenennen`}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" className="p-1 text-zinc-500 hover:text-red-700 cursor-pointer" onClick={() => kategorieLoeschen(k)} aria-label={`Kategorie ${k} löschen`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )
                )
              )}
            </nav>
            <form
              className="flex gap-1 mt-2 px-1"
              onSubmit={(e) => {
                e.preventDefault();
                kategorieAnlegen(neueKat);
                setNeueKat('');
              }}
            >
              <input className={`${eingabe} flex-1 min-w-0 h-8`} placeholder="Kategorie hinzufügen" value={neueKat} onChange={(e) => setNeueKat(e.target.value)} aria-label="Kategorie hinzufügen" />
              <button type="submit" className="h-8 w-8 rounded-lg border border-zinc-200 inline-flex items-center justify-center cursor-pointer hover:border-petrol text-zinc-700" aria-label="Kategorie anlegen" disabled={!neueKat.trim()}>
                <Plus className="w-4 h-4" />
              </button>
            </form>
            <p className="px-2.5 mt-2 text-[11px] text-zinc-500 leading-snug">Tipp: Aufgaben auf eine Kategorie oder auf „Erledigt“ ziehen.</p>
          </div>
        </aside>

        {/* Hauptbereich */}
        <section className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <h2 className="font-display text-xl font-semibold text-zs-blau-schwarz">
              {ansichtTitel(ansicht)} <span className="text-zinc-500 font-normal text-base tabular-nums">· {sichtbar.length}</span>
            </h2>
            <div className="flex gap-2 flex-wrap">
              <label className="relative">
                <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-zinc-500" aria-hidden />
                <input className={`${eingabe} pl-8 w-56`} placeholder="Suchen" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Aufgaben durchsuchen" />
              </label>
              <select className={eingabe} value={prioFilter} onChange={(e) => setPrioFilter(e.target.value as typeof prioFilter)} aria-label="Nach Priorität filtern">
                <option value="alle">Alle Prioritäten</option>
                {(['hoch', 'mittel', 'niedrig'] as const).map((p) => (
                  <option key={p} value={p}>
                    {PRIO_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {auswahl.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-zs-blau-schwarz text-white rounded-xl px-3 py-2 text-sm" role="toolbar" aria-label="Sammelaktionen">
              <span className="font-semibold tabular-nums">{auswahl.size} ausgewählt</span>
              <div className="relative">
                <button type="button" className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1 cursor-pointer" onClick={() => setZuordnenId(zuordnenId === 'auswahl' ? null : 'auswahl')}>
                  <Link2 className="w-4 h-4" /> Zuordnen
                </button>
                {zuordnenId === 'auswahl' && (
                  <div className="text-zinc-800">
                    <ZuordnenPanel
                      quellen={quellen}
                      kategorien={kategorien}
                      aktiveBezuege={ausgewaehlt.length ? bezuegeVon(ausgewaehlt[0]).filter((b) => ausgewaehlt.every((t) => bezuegeVon(t).some((x) => x.typ === b.typ && x.id === b.id))) : []}
                      aktiveKategorien={kategorien.filter((k) => ausgewaehlt.length > 0 && ausgewaehlt.every((t) => (t.kategorien || []).includes(k)))}
                      onBezug={sammelBezug}
                      onKategorie={sammelKategorie}
                      onNeueKategorie={(k) => {
                        const name = kategorieAnlegen(k);
                        if (name) sammel((t) => ({ ...t, kategorien: [...new Set([...(t.kategorien || []), name])] }), `Kategorie "${name}" gesetzt.`);
                      }}
                      onClose={() => setZuordnenId(null)}
                    />
                  </div>
                )}
              </div>
              <select
                className="h-8 px-2 rounded-lg bg-white/10 text-white text-sm cursor-pointer [&>option]:text-zinc-800"
                value=""
                onChange={(e) => {
                  const s = e.target.value as Task['status'];
                  if (s === 'erledigt') meldePunkte(ausgewaehlt);
                  if (s) sammel((t) => ({ ...t, status: s, updatedAt: heute }), `Status "${STATUS_LABEL[s]}" gesetzt.`);
                }}
                aria-label="Status für Auswahl setzen"
              >
                <option value="">Status setzen …</option>
                {(['offen', 'in_bearbeitung', 'erledigt'] as const).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-red-600 inline-flex items-center gap-1 cursor-pointer"
                onClick={() => {
                  if (window.confirm(`${auswahl.size} Aufgaben löschen?`)) {
                    const n = auswahl.size;
                    const geloescht = tasks.map((t, i) => ({ t, i })).filter(({ t }) => auswahl.has(t.id));
                    onSetTasks((prev) => prev.filter((t) => !auswahl.has(t.id)), `${n} Aufgaben gelöscht.`);
                    setAuswahl(new Set());
                    meldeLoeschung(`${n} Aufgaben gelöscht`, () =>
                      onSetTasks((prev) => geloescht.reduce((liste, { t, i }) => wiederEinfuegen(liste, t, i), prev), `${n} Aufgaben wiederhergestellt.`)
                    );
                  }
                }}
              >
                <Trash2 className="w-4 h-4" /> Löschen
              </button>
              <button type="button" className="ml-auto h-8 px-2 rounded-lg hover:bg-white/10 cursor-pointer" onClick={() => setAuswahl(new Set())}>
                Auswahl aufheben
              </button>
            </div>
          )}

          {darstellung === 'liste' ? (
            sichtbar.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-zinc-300 py-12 text-center">
                {eingangLeer ? (
                  <>
                    <Inbox className="w-8 h-8 mx-auto text-emerald-600" aria-hidden />
                    <p className="mt-2 text-sm font-medium text-zs-blau-schwarz">Eingang leer – alles zugeordnet.</p>
                    <p className="text-xs text-zinc-600 mt-1">Neue Gedanken oben erfassen, sortieren kannst du später.</p>
                  </>
                ) : (
                  <p className="text-sm text-zinc-600">Keine Aufgaben in dieser Ansicht.</p>
                )}
              </div>
            ) : (
              <>
                <label className="flex items-center gap-2 px-3 text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    className="accent-petrol"
                    checked={sichtbar.every((t) => auswahl.has(t.id))}
                    onChange={(e) => setAuswahl(e.target.checked ? new Set(sichtbar.map((t) => t.id)) : new Set())}
                  />
                  Alle in dieser Ansicht auswählen
                </label>
                <ul className="relative space-y-2">
                  <BewegteListe>{sichtbar.map((t) => zeile(t))}</BewegteListe>
                </ul>
              </>
            )
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {(['offen', 'in_bearbeitung', 'erledigt'] as const).map((s) => {
                const spalte = sichtbar.filter((t) => t.status === s);
                return (
                  <div key={s} {...dropProps(`spalte:${s}`, ablegenStatus(s))} className={`rounded-xl p-2 min-h-[12rem] ${dropZiel === `spalte:${s}` ? 'bg-petrol/10 ring-2 ring-petrol' : 'bg-zinc-100/70'}`}>
                    <div className="flex items-center justify-between px-1.5 pb-2 text-sm font-semibold text-zs-blau-schwarz">
                      {STATUS_LABEL[s]} <span className="text-xs text-zinc-500 tabular-nums font-normal">{spalte.length}</span>
                    </div>
                    <ul className="space-y-2">
                      {spalte.map((t) => (
                        <li key={t.id} draggable onDragStart={(e) => onDragStart(e, t.id)} className="bg-white rounded-lg border border-zinc-200 p-2.5 cursor-grab">
                          <div className="flex items-start gap-2">
                            {statusKnopf(t)}
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setDarstellung('liste');
                                  setOffenId(t.id);
                                }}
                                className={`text-left text-sm font-medium cursor-pointer hover:underline ${s === 'erledigt' ? 'line-through text-zinc-500' : 'text-zs-blau-schwarz'}`}
                              >
                                {t.title}
                              </button>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className={`w-2 h-2 rounded-full ${PRIO_PUNKT[t.priority]}`} aria-label={`Priorität ${PRIO_LABEL[t.priority]}`} />
                                {fristPill(t)}
                                {t.wiederholung && <Repeat className="w-3 h-3 text-petrol-dark" aria-label={`wiederkehrend: ${RHYTHMUS_LABEL[t.wiederholung]}`} />}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1.5 empty:hidden">
                                {chips(t)}
                              </div>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
