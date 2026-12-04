/**
 * Zentrale Aufgabenliste: Eingang, Bezüge zu Modulen (mehrere je Aufgabe),
 * freie Kategorien, Zuordnungsvorschläge und die Überführung der früheren
 * Use-Case-To-dos. Reine Funktionen, testbar ohne React.
 */
import type {
  BezugTyp,
  MitarbeiterStamm,
  OekoprofitCheckup,
  Partner,
  Rechnungsbeleg,
  Task,
  TaskBezug,
  UseCase,
  UseCaseTodo,
  Vergabe,
  Zahlungsanforderung,
} from './types';
import type { Meilenstein } from './pmDaten';

/** Kleinschreibung, Umlaute ausgeschrieben, Ziffern bleiben erhalten. */
const normName = (s: string) =>
  (s || '')
    .toLowerCase()
    .replace(/ö/g, 'oe')
    .replace(/ä/g, 'ae')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const BEZUG_TYPEN: { typ: BezugTyp; label: string; einzahl: string; page: string }[] = [
  { typ: 'usecase', label: 'Use Cases', einzahl: 'Use Case', page: 'usecase' },
  { typ: 'vergabe', label: 'Vergaben', einzahl: 'Vergabe', page: 'vergaben' },
  { typ: 'za', label: 'ZA / Mittelabruf', einzahl: 'ZA', page: 'mittelabrufe' },
  { typ: 'rechnung', label: 'Sachbelege', einzahl: 'Beleg', page: 'rechnungen' },
  { typ: 'personal', label: 'Personal', einzahl: 'Personal', page: 'personal' },
  { typ: 'partner', label: 'Partner', einzahl: 'Partner', page: 'partner' },
  { typ: 'oekoprofit', label: 'Ökoprofit', einzahl: 'Ökoprofit', page: 'netzwerk' },
  { typ: 'meilenstein', label: 'Meilensteine', einzahl: 'Meilenstein', page: 'steuerung' },
];

export const STANDARD_KATEGORIEN = ['Öffentlichkeitsarbeit', 'Gremien', 'Verwaltung'];

export interface AufgabenQuellen {
  usecases: UseCase[];
  vergaben: Vergabe[];
  zas: Zahlungsanforderung[];
  rechnungen: Rechnungsbeleg[];
  partners: Partner[];
  oekoprofitCheckups: OekoprofitCheckup[];
  mitarbeiterStamm: MitarbeiterStamm[];
  meilensteine: Meilenstein[];
}

// ─── Bezüge ──────────────────────────────────────────────────────────────────

const gleicherBezug = (a: TaskBezug, b: TaskBezug) => a.typ === b.typ && a.id === b.id;

/** Alle Bezüge einer Aufgabe, einschließlich der alten Einzelfelder. */
export function bezuegeVon(t: Pick<Task, 'bezuege' | 'useCaseId' | 'vergabeId' | 'rechnungId'>): TaskBezug[] {
  const out: TaskBezug[] = [];
  const add = (b: TaskBezug) => {
    if (Number.isFinite(b.id) && BEZUG_TYPEN.some((x) => x.typ === b.typ) && !out.some((o) => gleicherBezug(o, b))) out.push(b);
  };
  (t.bezuege || []).forEach(add);
  if (t.useCaseId) add({ typ: 'usecase', id: t.useCaseId });
  if (t.vergabeId) add({ typ: 'vergabe', id: t.vergabeId });
  if (t.rechnungId) add({ typ: 'rechnung', id: t.rechnungId });
  return out;
}

/** Bezüge vereinheitlichen und die alten Einzelfelder daraus spiegeln (für bestehende Ansichten). */
export function mitBezuegen<T extends Partial<Task>>(t: T, bezuege: TaskBezug[]): T {
  const erster = (typ: BezugTyp) => bezuege.find((b) => b.typ === typ)?.id ?? null;
  return { ...t, bezuege, useCaseId: erster('usecase'), vergabeId: erster('vergabe'), rechnungId: erster('rechnung') };
}

export function normalisiereTask(t: Task): Task {
  const kategorien = [...new Set((t.kategorien || []).map((k) => k.trim()).filter(Boolean))];
  return { ...mitBezuegen(t, bezuegeVon(t)), kategorien };
}

export function bezugLabel(b: TaskBezug, q: AufgabenQuellen): string {
  switch (b.typ) {
    case 'usecase':
      return q.usecases.find((x) => x.id === b.id)?.titel ?? `Use Case #${b.id}`;
    case 'vergabe':
      return q.vergaben.find((x) => x.id === b.id)?.titel ?? `Vergabe #${b.id}`;
    case 'za':
      return q.zas.find((x) => x.id === b.id)?.bezeichnung ?? `ZA #${b.id}`;
    case 'rechnung': {
      const r = q.rechnungen.find((x) => x.id === b.id);
      return r ? `${r.rechnungsnummer} · ${r.rechnungssteller}` : `Beleg #${b.id}`;
    }
    case 'personal':
      return q.mitarbeiterStamm.find((x) => x.id === b.id)?.name ?? `Person #${b.id}`;
    case 'partner':
      return q.partners.find((x) => x.id === b.id)?.name ?? `Partner #${b.id}`;
    case 'oekoprofit':
      return q.oekoprofitCheckups.find((x) => x.id === b.id)?.startupName ?? `Checkup #${b.id}`;
    case 'meilenstein':
      return q.meilensteine.find((x) => x.id === b.id)?.titel ?? `Meilenstein #${b.id}`;
  }
}

/** Auswahlliste der Objekte je Bezugstyp. */
export function bezugOptionen(typ: BezugTyp, q: AufgabenQuellen): { id: number; label: string }[] {
  const liste: { id: number }[] =
    typ === 'usecase'
      ? q.usecases
      : typ === 'vergabe'
      ? q.vergaben
      : typ === 'za'
      ? [...q.zas].sort((a, b) => b.datum.localeCompare(a.datum))
      : typ === 'rechnung'
      ? [...q.rechnungen].sort((a, b) => (b.rechnungsdatum || '').localeCompare(a.rechnungsdatum || ''))
      : typ === 'personal'
      ? q.mitarbeiterStamm
      : typ === 'partner'
      ? [...q.partners].sort((a, b) => a.name.localeCompare(b.name))
      : typ === 'oekoprofit'
      ? q.oekoprofitCheckups
      : [...q.meilensteine].sort((a, b) => a.datum.localeCompare(b.datum));
  return liste.map((x) => ({ id: x.id, label: bezugLabel({ typ, id: x.id }, q) }));
}

// ─── Ansichten ───────────────────────────────────────────────────────────────

/** Eingang: noch nicht zugeordnet (kein Bezug, keine Kategorie) und nicht erledigt. */
export const istEingang = (t: Task) => t.status !== 'erledigt' && bezuegeVon(t).length === 0 && !(t.kategorien || []).length;

export type Ansicht = 'eingang' | 'faellig' | 'woche' | 'offen' | 'alle' | 'erledigt' | `typ:${BezugTyp}` | `kat:${string}`;

export function filterAnsicht(tasks: Task[], ansicht: Ansicht, heuteISO: string): Task[] {
  const inTagen = (n: number) => {
    const d = new Date(heuteISO + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const offen = (t: Task) => t.status !== 'erledigt';
  if (ansicht === 'eingang') return tasks.filter(istEingang);
  if (ansicht === 'faellig') return tasks.filter((t) => offen(t) && !!t.dueDate && t.dueDate <= heuteISO);
  if (ansicht === 'woche') return tasks.filter((t) => offen(t) && !!t.dueDate && t.dueDate <= inTagen(7));
  if (ansicht === 'offen') return tasks.filter(offen);
  if (ansicht === 'erledigt') return tasks.filter((t) => t.status === 'erledigt');
  if (ansicht === 'alle') return tasks;
  if (ansicht.startsWith('typ:')) {
    const typ = ansicht.slice(4) as BezugTyp;
    return tasks.filter((t) => bezuegeVon(t).some((b) => b.typ === typ));
  }
  const kat = ansicht.slice(4);
  return tasks.filter((t) => (t.kategorien || []).includes(kat));
}

/** Sortierung: überfällig zuerst, dann Frist, dann Priorität. */
export function sortiereAufgaben(tasks: Task[]): Task[] {
  const prio = { hoch: 0, mittel: 1, niedrig: 2 };
  return [...tasks].sort(
    (a, b) =>
      Number(a.status === 'erledigt') - Number(b.status === 'erledigt') ||
      (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
      prio[a.priority] - prio[b.priority] ||
      b.id - a.id
  );
}

// ─── Zuordnungsvorschläge (regelbasiert) ─────────────────────────────────────

export interface Vorschlag {
  bezug?: TaskBezug;
  kategorie?: string;
  label: string;
  grund: string;
}

const FIRMEN_FUELL = new Set(['gmbh', 'ag', 'co', 'kg', 'group', 'und', 'se', 'mbh', 'ohg', 'gbr', 'ug', 'the', 'der', 'die', 'das']);

/** Kennwörter eines Namens (ohne Rechtsform), mindestens 3 Zeichen. */
const kennwoerter = (name: string) =>
  normName(name)
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !FIRMEN_FUELL.has(w));

const enthaeltWort = (text: string, wort: string) => new RegExp(`(^|\\s)${wort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(text);

/** Name kommt vor, wenn sein erstes Kennwort als ganzes Wort im Text steht (z. B. „Sihl“, „GKD“). */
const nameKommtVor = (text: string, name: string) => {
  const w = kennwoerter(name);
  return w.length > 0 && enthaeltWort(text, w[0]);
};

export function vorschlaege(text: string, q: AufgabenQuellen, kategorien: string[], vorhanden: TaskBezug[] = []): Vorschlag[] {
  const t = normName(text);
  if (!t) return [];
  const out: Vorschlag[] = [];
  const add = (v: Vorschlag) => {
    if (v.bezug && (vorhanden.some((b) => gleicherBezug(b, v.bezug!)) || out.some((o) => o.bezug && gleicherBezug(o.bezug, v.bezug!)))) return;
    if (v.kategorie && out.some((o) => o.kategorie === v.kategorie)) return;
    out.push(v);
  };

  // ZA / Mittelabruf: Stichworte → jüngste ZA im Entwurf, sonst die jüngste
  if (/(^|\s)(za|zas|zahlungsanforderung\w*|mittelabruf\w*|profi online|zeile 19|kassenbestand|vorschau)(\s|$)/.test(t) && q.zas.length) {
    const sortiert = [...q.zas].sort((a, b) => b.datum.localeCompare(a.datum));
    const za = sortiert.find((z) => z.status === 'Entwurf') ?? sortiert[0];
    add({ bezug: { typ: 'za', id: za.id }, label: za.bezeichnung, grund: 'Stichwort ZA/Mittelabruf' });
  }
  // Booster N → Vergabe mit dieser Nummer
  const booster = t.match(/booster\s*(\d+)/);
  q.vergaben.forEach((v) => {
    const vt = normName(v.titel);
    if ((booster && new RegExp(`booster\\s*${booster[1]}(\\s|$)`).test(vt)) || (vt.length > 6 && t.includes(vt)) || (v.auftragnehmer && nameKommtVor(t, v.auftragnehmer))) {
      add({ bezug: { typ: 'vergabe', id: v.id }, label: v.titel, grund: booster ? `Booster ${booster[1]}` : 'Vergabe genannt' });
    }
  });
  q.usecases.forEach((u) => {
    if (nameKommtVor(t, u.unternehmen) || (u.startupPartner && nameKommtVor(t, u.startupPartner)) || (normName(u.titel).length > 8 && t.includes(normName(u.titel)))) {
      add({ bezug: { typ: 'usecase', id: u.id }, label: u.titel, grund: `${u.unternehmen} genannt` });
    }
  });
  q.oekoprofitCheckups.forEach((c) => {
    if (nameKommtVor(t, c.startupName) || (/oekoprofit|checkup/.test(t) && q.oekoprofitCheckups.length === 1)) {
      add({ bezug: { typ: 'oekoprofit', id: c.id }, label: c.startupName, grund: 'Ökoprofit-Checkup' });
    }
  });
  q.partners.forEach((p) => {
    if (nameKommtVor(t, p.name)) add({ bezug: { typ: 'partner', id: p.id }, label: p.name, grund: 'Partner genannt' });
  });
  q.mitarbeiterStamm.forEach((m) => {
    const nachname = kennwoerter(m.name).pop();
    if (nachname && enthaeltWort(t, nachname)) add({ bezug: { typ: 'personal', id: m.id }, label: m.name, grund: 'Person genannt' });
  });
  q.rechnungen.forEach((r) => {
    if (r.rechnungsnummer && r.rechnungsnummer.length >= 4 && t.includes(normName(r.rechnungsnummer)))
      add({ bezug: { typ: 'rechnung', id: r.id }, label: `${r.rechnungsnummer} · ${r.rechnungssteller}`, grund: 'Rechnungsnummer' });
  });
  q.meilensteine.forEach((m) => {
    if (normName(m.titel).length > 6 && t.includes(normName(m.titel))) add({ bezug: { typ: 'meilenstein', id: m.id }, label: m.titel, grund: 'Meilenstein genannt' });
  });
  kategorien.forEach((k) => {
    const w = kennwoerter(k)[0];
    if (w && t.split(/\s+/).some((x) => x.startsWith(w.slice(0, Math.max(5, Math.min(w.length, 7)))))) add({ kategorie: k, label: k, grund: 'Kategorie genannt' });
  });
  return out.slice(0, 4);
}

// ─── Use-Case-To-dos ↔ Aufgaben ──────────────────────────────────────────────

/** Überführt die bisherigen To-dos der Use Cases einmalig in die Aufgabenliste. */
export function migriereUcTodos(usecases: UseCase[], tasks: Task[], heuteISO: string): { usecases: UseCase[]; tasks: Task[]; anzahl: number } {
  let nextId = tasks.length ? Math.max(...tasks.map((t) => t.id)) + 1 : 1;
  const neue: Task[] = [];
  const quellen = new Set(tasks.map((t) => t.quelle).filter(Boolean));
  const ucs = usecases.map((u) => {
    if (u.todosMigriert) return u.todos?.length ? { ...u, todos: [] } : u;
    (u.todos || []).forEach((td) => {
      const quelle = `uc-todo:${u.id}:${td.id}`;
      if (quellen.has(quelle)) return;
      neue.push(
        mitBezuegen(
          {
            id: nextId++,
            title: td.text,
            description: '',
            dueDate: td.dueDate || null,
            status: td.completed ? 'erledigt' : 'offen',
            priority: 'mittel',
            kategorien: [],
            quelle,
            createdAt: (u.createdAt || heuteISO).slice(0, 10),
          } as Task,
          [{ typ: 'usecase', id: u.id }]
        )
      );
    });
    return { ...u, todos: [], todosMigriert: true };
  });
  return { usecases: ucs, tasks: [...tasks, ...neue], anzahl: neue.length };
}

/** Sicht der Aufgaben eines Use Cases im früheren To-do-Format (für bestehende Ansichten). */
export function todosAusTasks(tasks: Task[], useCaseId: number): UseCaseTodo[] {
  return tasks
    .filter((t) => bezuegeVon(t).some((b) => b.typ === 'usecase' && b.id === useCaseId))
    .sort((a, b) => a.id - b.id)
    .map((t) => ({ id: String(t.id), text: t.title, completed: t.status === 'erledigt', dueDate: t.dueDate || undefined }));
}

export interface TodoDiff {
  neu: UseCaseTodo[];
  entfernt: number[];
  geaendert: { id: number; patch: Partial<Task> }[];
}

/** Was eine Änderung an der To-do-Liste eines Use Cases für die Aufgaben bedeutet. */
export function todoDiff(alt: UseCaseTodo[], neu: UseCaseTodo[]): TodoDiff {
  const altMap = new Map(alt.map((t) => [t.id, t]));
  const neuIds = new Set(neu.map((t) => t.id));
  const out: TodoDiff = { neu: [], entfernt: [], geaendert: [] };
  neu.forEach((t) => {
    const a = altMap.get(t.id);
    if (!a) {
      out.neu.push(t);
      return;
    }
    const patch: Partial<Task> = {};
    if (a.text !== t.text) patch.title = t.text;
    if (a.completed !== t.completed) patch.status = t.completed ? 'erledigt' : 'offen';
    if ((a.dueDate || '') !== (t.dueDate || '')) patch.dueDate = t.dueDate || null;
    if (Object.keys(patch).length) out.geaendert.push({ id: Number(t.id), patch });
  });
  alt.forEach((t) => {
    if (!neuIds.has(t.id)) out.entfernt.push(Number(t.id));
  });
  return out;
}

// ─── Kategorien ──────────────────────────────────────────────────────────────

export function kategorieUmbenennen(tasks: Task[], alt: string, neu: string): Task[] {
  return tasks.map((t) =>
    (t.kategorien || []).includes(alt) ? { ...t, kategorien: [...new Set((t.kategorien || []).map((k) => (k === alt ? neu : k)))] } : t
  );
}

export function kategorieEntfernen(tasks: Task[], name: string): Task[] {
  return tasks.map((t) => ((t.kategorien || []).includes(name) ? { ...t, kategorien: (t.kategorien || []).filter((k) => k !== name) } : t));
}
