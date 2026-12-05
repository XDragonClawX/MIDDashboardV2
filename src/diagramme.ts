/**
 * Datenaufbereitung für die Diagramme der Light-Version (reine Funktionen, testbar).
 * Farben sind mit dem Palette-Validator geprüft (CVD-Abstand, Helligkeitsband, Chroma);
 * sie folgen der Entität, nicht der Rangfolge: dieselbe Kategorie hat überall dieselbe Farbe.
 */
import type { Frist, FristKategorie } from './fristen';
import type { Rechnungsbeleg, Task } from './types';

export interface Serie {
  key: string;
  label: string;
  farbe: string;
}

export interface Spalte {
  key: string;
  label: string;
  /** Kurzform für schmale Diagramme */
  kurz?: string;
  /** ausführliche Bezeichnung für Tooltip und Tabelle */
  langLabel: string;
  werte: Record<string, number>;
  /** zusätzliche Zeile im Tooltip und in der Tabelle, z. B. eine Summe */
  zusatz?: string;
  /** hervorgehobene Spalte, z. B. der laufende Monat */
  aktuell?: boolean;
}

/** Fristen-Kategorien – geprüfte Reihenfolge (benachbarte Paare CVD-sicher). */
export const FRIST_FARBEN: Record<Exclude<FristKategorie, 'ZA-Verwendung' | 'Kassenschluss'>, string> = {
  Vergabe: '#008c99',
  Ökoprofit: '#f2a600',
  Aufgabe: '#7f6dba',
  'Use Case': '#38a9e4',
  Kontakt: '#ec4647',
};

export const FRIST_SERIEN: Serie[] = (Object.keys(FRIST_FARBEN) as (keyof typeof FRIST_FARBEN)[]).map((k) => ({
  key: k,
  label: k,
  farbe: FRIST_FARBEN[k],
}));

/** Priorität ist geordnet: eine Farbe, hell → dunkel (ordinal geprüft). */
export const PRIO_SERIEN: Serie[] = [
  { key: 'hoch', label: 'hoch', farbe: '#0b6670' },
  { key: 'mittel', label: 'mittel', farbe: '#2a98a3' },
  { key: 'niedrig', label: 'niedrig', farbe: '#72bcc4' },
];

/** Hervorhebung: offen = Akzent, übergeben = zurückgenommenes Grau. */
export const BELEG_SERIEN: Serie[] = [
  { key: 'offen', label: 'noch nicht übergeben', farbe: '#008c99' },
  { key: 'uebergeben', label: 'übergeben', farbe: '#b9b9c1' },
];

const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONATE_LANG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function monatPlus(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
const monatLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${MONATE[0]} ${String(y).slice(2)}` : MONATE[m - 1];
};
const monatLang = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONATE_LANG[m - 1]} ${y}`;
};

const leer = (serien: Serie[]) => Object.fromEntries(serien.map((s) => [s.key, 0])) as Record<string, number>;

/**
 * Offene Fristen je Monat: `zurueck` Monate vor dem laufenden bis `voraus` Monate danach.
 * Vergangene Monate zeigen, was dort fällig war und noch offen ist (Rückstand);
 * Älteres sammelt die erste Spalte „früher“.
 */
export function fristenJeMonat(fristen: Frist[], heuteISO: string, zurueck = 5, voraus = 6): Spalte[] {
  const jetzt = heuteISO.slice(0, 7);
  const start = monatPlus(jetzt, -zurueck);
  const ende = monatPlus(jetzt, voraus);
  const spalten: Spalte[] = [{ key: 'frueher', label: 'früher', langLabel: `vor ${monatLang(start)}`, werte: leer(FRIST_SERIEN) }];
  for (let ym = start; ym <= ende; ym = monatPlus(ym, 1)) {
    spalten.push({ key: ym, label: monatLabel(ym), langLabel: monatLang(ym), werte: leer(FRIST_SERIEN), aktuell: ym === jetzt });
  }
  fristen
    .filter((f) => !f.erledigt && f.kategorie in FRIST_FARBEN)
    .forEach((f) => {
      const ym = f.datum.slice(0, 7);
      if (ym > ende) return;
      const ziel = ym < start ? spalten[0] : spalten.find((s) => s.key === ym);
      if (ziel) ziel.werte[f.kategorie] += 1;
    });
  return spalten;
}

function tageZwischen(vonISO: string, bisISO: string): number {
  return Math.round((Date.parse(`${bisISO}T00:00:00Z`) - Date.parse(`${vonISO}T00:00:00Z`)) / 86400000);
}

/** Offene Aufgaben nach Fälligkeit, gestapelt nach Priorität. */
export function aufgabenNachFaelligkeit(tasks: Task[], heuteISO: string): Spalte[] {
  const def: { key: string; label: string; kurz: string; langLabel: string; passt: (t: number | null) => boolean }[] = [
    { key: 'ueber', label: 'überfällig', kurz: 'überf.', langLabel: 'überfällig', passt: (t) => t !== null && t < 0 },
    { key: 'woche', label: '≤ 7 Tage', kurz: '≤ 7 T', langLabel: 'fällig in den nächsten 7 Tagen', passt: (t) => t !== null && t >= 0 && t <= 7 },
    { key: 'monat', label: '8–30 Tage', kurz: '8–30 T', langLabel: 'fällig in 8 bis 30 Tagen', passt: (t) => t !== null && t > 7 && t <= 30 },
    { key: 'spaeter', label: 'später', kurz: 'später', langLabel: 'fällig in mehr als 30 Tagen', passt: (t) => t !== null && t > 30 },
    { key: 'ohne', label: 'ohne Termin', kurz: 'o. Termin', langLabel: 'ohne Fälligkeitsdatum', passt: (t) => t === null },
  ];
  const spalten: Spalte[] = def.map((d) => ({ key: d.key, label: d.label, kurz: d.kurz, langLabel: d.langLabel, werte: leer(PRIO_SERIEN) }));
  tasks
    .filter((t) => t.status !== 'erledigt')
    .forEach((t) => {
      const tage = t.dueDate ? tageZwischen(heuteISO, t.dueDate) : null;
      const i = def.findIndex((d) => d.passt(tage));
      const prio = t.priority in spalten[i].werte ? t.priority : 'mittel';
      spalten[i].werte[prio] += 1;
    });
  return spalten;
}

const euro = (v: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);

/** Abgelegte Rechnungen je Rechnungsmonat (letzte `monate` Monate), offen vs. übergeben. */
export function rechnungenJeMonat(rechnungen: Rechnungsbeleg[], heuteISO: string, monate = 12): Spalte[] {
  const jetzt = heuteISO.slice(0, 7);
  const start = monatPlus(jetzt, -(monate - 1));
  const spalten: (Spalte & { summe: number })[] = [];
  for (let ym = start; ym <= jetzt; ym = monatPlus(ym, 1)) {
    spalten.push({ key: ym, label: monatLabel(ym), langLabel: monatLang(ym), werte: leer(BELEG_SERIEN), aktuell: ym === jetzt, summe: 0 });
  }
  rechnungen.forEach((r) => {
    const s = spalten.find((x) => x.key === (r.rechnungsdatum || '').slice(0, 7));
    if (!s) return;
    s.werte[r.uebergebenAm ? 'uebergeben' : 'offen'] += 1;
    s.summe += r.betragBrutto || 0;
  });
  return spalten.map(({ summe, ...s }) => ({ ...s, zusatz: summe ? `${euro(summe)} brutto` : undefined }));
}

/** Rechnungen außerhalb des Zeitfensters (für einen ehrlichen Hinweis unter dem Diagramm). */
export function rechnungenAusserhalb(rechnungen: Rechnungsbeleg[], heuteISO: string, monate = 12): number {
  const start = monatPlus(heuteISO.slice(0, 7), -(monate - 1));
  return rechnungen.filter((r) => !r.rechnungsdatum || r.rechnungsdatum.slice(0, 7) < start || r.rechnungsdatum.slice(0, 7) > heuteISO.slice(0, 7)).length;
}

export const summe = (s: Spalte) => Object.values(s.werte).reduce((a, b) => a + b, 0);

/** Glatte Achsenteilung für ganze Zahlen: höchstens ~4 Striche. */
export function achsenStriche(max: number): number[] {
  if (max <= 0) return [0, 1];
  const roh = max / 4;
  const p = 10 ** Math.floor(Math.log10(roh));
  const schritt = Math.max(1, [1, 2, 5, 10].map((f) => f * p).find((s) => s >= roh) ?? 10 * p);
  const oben = Math.ceil(max / schritt) * schritt;
  const out: number[] = [];
  for (let v = 0; v <= oben; v += schritt) out.push(v);
  return out;
}
