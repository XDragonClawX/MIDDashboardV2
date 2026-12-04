/**
 * Spielelemente der Aufgabenliste: Tagesziel mit Serie, Punkte & Level,
 * Abzeichen für den Trophäenschrank. Grundlage sind nur die neutralen
 * Zeitstempel erledigtAm / zugeordnetAm; ältere Aufgaben ohne Stempel zählen nicht.
 */
import type { StreakResult, Task } from './types';
import { computeStreak } from './gamification';
import { resolveNextTier, resolveTier, type ProjectAchievement, type TierThresholds } from './utils';
import { bezuegeVon } from './aufgaben';

export const STANDARD_TAGESZIEL = 3;

const hatZuordnung = (t: Task) => bezuegeVon(t).length > 0 || (t.kategorien || []).length > 0;

/**
 * Setzt die Zeitstempel beim Übergang alt → neu:
 * erledigtAm beim Erledigen (entfällt beim Wiederöffnen),
 * zugeordnetAm, wenn eine bisher unzugeordnete Aufgabe ihren ersten Bezug oder ihre erste Kategorie bekommt.
 */
export function stempeln(alt: Task | undefined, neu: Task, heute: string): Task {
  let t = neu;
  if (t.status === 'erledigt') {
    if (!t.erledigtAm && (!alt || alt.status !== 'erledigt')) t = { ...t, erledigtAm: heute };
  } else if (t.erledigtAm) {
    const { erledigtAm: _weg, ...rest } = t;
    t = rest as Task;
  }
  if (alt && !t.zugeordnetAm && !hatZuordnung(alt) && hatZuordnung(t)) t = { ...t, zugeordnetAm: heute };
  return t;
}

/** Stempelt eine ganze Liste gegen ihren Vorgänger (nach id). */
export function stempleAlle(vorher: Task[], nachher: Task[], heute: string): Task[] {
  const alt = new Map(vorher.map((t) => [t.id, t]));
  return nachher.map((t) => stempeln(alt.get(t.id), t, heute));
}

// ─── Punkte & Level ──────────────────────────────────────────────────────────

const BASIS: Record<Task['priority'], number> = { niedrig: 5, mittel: 10, hoch: 20 };

export interface Punkte {
  gesamt: number;
  basis: number;
  fristBonus: number;
  sortierBonus: number;
}

/** Punkte einer erledigten Aufgabe: Priorität, +50 % bei Erledigung bis zur Frist, +5 fürs Einsortieren. */
export function punkteFuer(t: Task): Punkte {
  if (t.status !== 'erledigt' || !t.erledigtAm) return { gesamt: 0, basis: 0, fristBonus: 0, sortierBonus: 0 };
  const basis = BASIS[t.priority] ?? 10;
  const fristBonus = t.dueDate && t.erledigtAm <= t.dueDate ? Math.round(basis / 2) : 0;
  const sortierBonus = t.zugeordnetAm ? 5 : 0;
  return { gesamt: basis + fristBonus + sortierBonus, basis, fristBonus, sortierBonus };
}

export const LEVEL_TITEL = [
  'Einsteiger:in',
  'Sortierer:in',
  'Fristenhüter:in',
  'Projektlots:in',
  'Transfer-Profi',
  'Förderprofi',
  'Netzwerk-Architekt:in',
  'Zukunftsstoff-Meister:in',
];

/** Punkte, ab denen Level n erreicht ist: 0, 50, 150, 300, 500 … (je Level 50 mehr). */
export const levelSchwelle = (n: number) => 25 * n * (n - 1);

export interface LevelInfo {
  level: number;
  titel: string;
  punkte: number;
  abSchwelle: number;
  bisSchwelle: number;
  fortschritt: number; // 0..1 bis zum nächsten Level
}

export function levelAus(punkte: number): LevelInfo {
  let level = 1;
  while (punkte >= levelSchwelle(level + 1)) level++;
  const ab = levelSchwelle(level);
  const bis = levelSchwelle(level + 1);
  const titel = LEVEL_TITEL[Math.min(level, LEVEL_TITEL.length) - 1] + (level > LEVEL_TITEL.length ? ` ${level - LEVEL_TITEL.length + 1}` : '');
  return { level, titel, punkte, abSchwelle: ab, bisSchwelle: bis, fortschritt: (punkte - ab) / (bis - ab) };
}

// ─── Tagesziel & Serie ───────────────────────────────────────────────────────

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tag = (s: string) => new Date(s + 'T12:00:00');
const istWerktag = (s: string) => {
  const w = tag(s).getDay();
  return w !== 0 && w !== 6;
};

/** Werktage von `von` bis `bis` (beide inklusive). */
export function werktage(von: string, bis: string): string[] {
  const out: string[] = [];
  const d = tag(von);
  const ende = tag(bis);
  while (d <= ende) {
    const s = iso(d);
    if (istWerktag(s)) out.push(s);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export interface Tageswert {
  datum: string;
  anzahl: number;
  erreicht: boolean;
}

export interface Spielstand {
  heute: number;
  ziel: number;
  zielErreicht: boolean;
  serie: StreakResult;
  verlauf: Tageswert[]; // die letzten 10 Werktage, ältester zuerst
  punkte: number;
  punkteHeute: number;
  level: LevelInfo;
  erledigtGestempelt: number;
  fristtreu: number;
  nachFrist: number;
  zugeordnet: number;
}

/**
 * Serie: aufeinanderfolgende Werktage mit erreichtem Tagesziel (1 Joker je Serie).
 * Der heutige Tag zählt erst, wenn das Ziel erreicht ist – vorher bricht er die Serie nicht.
 * Am Wochenende Erledigtes zählt für Punkte, nicht für die Serie.
 */
export function spielstand(tasks: Task[], heute: string, ziel: number = STANDARD_TAGESZIEL): Spielstand {
  const erledigt = tasks.filter((t) => t.status === 'erledigt' && t.erledigtAm);
  const jeTag = new Map<string, number>();
  erledigt.forEach((t) => jeTag.set(t.erledigtAm!, (jeTag.get(t.erledigtAm!) ?? 0) + 1));
  const heuteAnzahl = jeTag.get(heute) ?? 0;
  const zielErreicht = heuteAnzahl >= ziel;

  const erster = [...jeTag.keys()].sort()[0];
  const tage = erster && erster <= heute ? werktage(erster, heute) : [];
  if (tage[tage.length - 1] === heute && !zielErreicht) tage.pop();
  const serie = computeStreak(tage.map((d) => (jeTag.get(d) ?? 0) >= ziel));

  const start = new Date(tag(heute));
  start.setDate(start.getDate() - 20);
  const verlauf = werktage(iso(start), heute)
    .slice(-10)
    .map((d) => ({ datum: d, anzahl: jeTag.get(d) ?? 0, erreicht: (jeTag.get(d) ?? 0) >= ziel }));

  const punkte = erledigt.reduce((s, t) => s + punkteFuer(t).gesamt, 0);
  const punkteHeute = erledigt.filter((t) => t.erledigtAm === heute).reduce((s, t) => s + punkteFuer(t).gesamt, 0);
  return {
    heute: heuteAnzahl,
    ziel,
    zielErreicht,
    serie,
    verlauf,
    punkte,
    punkteHeute,
    level: levelAus(punkte),
    erledigtGestempelt: erledigt.length,
    fristtreu: erledigt.filter((t) => t.dueDate && t.erledigtAm! <= t.dueDate).length,
    nachFrist: erledigt.filter((t) => t.dueDate && t.erledigtAm! > t.dueDate).length,
    zugeordnet: tasks.filter((t) => t.zugeordnetAm).length,
  };
}

// ─── Abzeichen ───────────────────────────────────────────────────────────────

const stufen = (wert: number, s: TierThresholds) => {
  const tier = resolveTier(wert, s);
  return { unlocked: tier !== null, tier, nextTier: resolveNextTier(wert, s) };
};

export const AUFGABEN_STUFEN = {
  serie: { bronze: 3, silber: 10, gold: 20 },
  sortier: { bronze: 10, silber: 50, gold: 150 },
  fristtreu: { bronze: 10, silber: 40, gold: 100 },
  altlasten: { bronze: 5, silber: 20, gold: 50 },
} satisfies Record<string, TierThresholds>;

export function aufgabenAbzeichen(s: Spielstand): ProjectAchievement[] {
  return [
    {
      id: 'aufgaben-serie',
      title: 'Am Ball geblieben',
      category: 'Serie · Aufgaben',
      description: `Werktage in Folge mit erreichtem Tagesziel (${s.ziel} Aufgaben, 1 Joker pro Serie). Stufen bei 3 / 10 / 20.`,
      ...stufen(s.serie.best, AUFGABEN_STUFEN.serie),
      progressLabel: `Rekord ${s.serie.best} · aktuell ${s.serie.current} Tage in Folge`,
    },
    {
      id: 'aufgaben-sortierprofi',
      title: 'Sortierprofi',
      category: 'Aufgaben',
      description: 'Aufgaben aus dem Eingang einem Modul oder einer Kategorie zugeordnet. Stufen bei 10 / 50 / 150.',
      ...stufen(s.zugeordnet, AUFGABEN_STUFEN.sortier),
      progressLabel: `${s.zugeordnet} Aufgaben einsortiert`,
    },
    {
      id: 'aufgaben-fristtreu',
      title: 'Fristtreu',
      category: 'Aufgaben',
      description: 'Aufgaben mit Frist spätestens am Fälligkeitstag erledigt. Stufen bei 10 / 40 / 100.',
      ...stufen(s.fristtreu, AUFGABEN_STUFEN.fristtreu),
      progressLabel: `${s.fristtreu} fristgerecht erledigt`,
    },
    {
      id: 'aufgaben-altlasten',
      title: 'Altlasten abgebaut',
      category: 'Aufgaben',
      description: 'Bereits überfällige Aufgaben doch noch erledigt. Stufen bei 5 / 20 / 50.',
      ...stufen(s.nachFrist, AUFGABEN_STUFEN.altlasten),
      progressLabel: `${s.nachFrist} überfällige abgeschlossen`,
    },
  ];
}
