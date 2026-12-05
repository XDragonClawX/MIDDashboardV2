/**
 * Wiederkehrende Aufgaben (reine Funktionen, testbar).
 * Wird eine wiederkehrende Aufgabe erledigt, entsteht die nächste Aufgabe mit verschobener Frist.
 */
import type { Rhythmus, Task } from './types';

export const RHYTHMUS_LABEL: Record<Rhythmus, string> = {
  woechentlich: 'wöchentlich',
  zweiwoechentlich: 'alle 2 Wochen',
  monatlich: 'monatlich',
  quartalsweise: 'quartalsweise',
  jaehrlich: 'jährlich',
};
export const RHYTHMEN = Object.keys(RHYTHMUS_LABEL) as Rhythmus[];

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Ein Schritt im Rhythmus; Monatsschritte bleiben am Monatsende (31.01. → 28./29.02.). */
export function plusRhythmus(datumISO: string, r: Rhythmus): string {
  const [y, m, t] = datumISO.split('-').map(Number);
  if (r === 'woechentlich' || r === 'zweiwoechentlich') {
    return iso(new Date(Date.UTC(y, m - 1, t + (r === 'woechentlich' ? 7 : 14))));
  }
  const monate = r === 'monatlich' ? 1 : r === 'quartalsweise' ? 3 : 12;
  const letzter = new Date(Date.UTC(y, m - 1 + monate + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + monate, Math.min(t, letzter))));
}

/** Nächste Frist nach der bisherigen (ohne Frist: ab heute); liegt immer nach heute. */
export function naechsteFrist(basisISO: string | null, r: Rhythmus, heuteISO: string): string {
  let d = plusRhythmus(basisISO || heuteISO, r);
  for (let i = 0; d <= heuteISO && i < 1000; i++) d = plusRhythmus(d, r);
  return d;
}

/**
 * Ergänzt für jede gerade erledigte wiederkehrende Aufgabe die Folgeaufgabe.
 * Bereits erzeugte Folgen (folgeId) werden nicht erneut angelegt.
 */
export function ergaenzeFolgeaufgaben(vorher: Task[], nachher: Task[], heuteISO: string): { tasks: Task[]; neu: Task[] } {
  const alt = new Map(vorher.map((t) => [t.id, t]));
  let naechsteId = Math.max(0, ...nachher.map((t) => t.id)) + 1;
  const neu: Task[] = [];
  const tasks = nachher.map((t) => {
    const war = alt.get(t.id);
    if (!t.wiederholung || t.status !== 'erledigt' || war?.status === 'erledigt' || t.folgeId) return t;
    const folge: Task = {
      id: naechsteId++,
      title: t.title,
      description: t.description,
      dueDate: naechsteFrist(t.dueDate, t.wiederholung, heuteISO),
      status: 'offen',
      priority: t.priority,
      bezuege: t.bezuege ? t.bezuege.map((b) => ({ ...b })) : undefined,
      kategorien: t.kategorien ? [...t.kategorien] : undefined,
      useCaseId: t.useCaseId ?? null,
      vergabeId: t.vergabeId ?? null,
      rechnungId: t.rechnungId ?? null,
      wiederholung: t.wiederholung,
      zugeordnetAm: t.zugeordnetAm ? heuteISO : undefined,
      createdAt: heuteISO,
    };
    neu.push(folge);
    return { ...t, folgeId: folge.id };
  });
  return { tasks: neu.length ? [...tasks, ...neu] : nachher, neu };
}
