/**
 * Zentrale Fristenliste: sammelt alle Termine aus ZAs, Vergaben, Ökoprofit,
 * Aufgaben und Use Cases, damit sie an einer Stelle sichtbar sind und als
 * Kalenderdatei (.ics) oder Wochen-Digest ausgegeben werden können.
 *
 * Reine Funktionen ohne React, damit sie testbar sind.
 */
import type { OekoprofitCheckup, Task, UseCase, Vergabe, Zahlungsanforderung } from './types';
import { addBusinessDaysISO, addWeeksISO, validateZaChain, formatEuro } from './utils';

export type FristKategorie = 'ZA-Verwendung' | 'Kassenschluss' | 'Vergabe' | 'Ökoprofit' | 'Aufgabe' | 'Use Case' | 'Kontakt';

/** Light: ohne ZA-Verwendung und Kassenschluss (Finanzteam). */
export const FRIST_KATEGORIEN: FristKategorie[] = [
  'Vergabe',
  'Ökoprofit',
  'Aufgabe',
  'Use Case',
  'Kontakt',
];

export interface Frist {
  /** stabil über Neuberechnungen, dient auch als UID in der .ics-Datei */
  id: string;
  datum: string; // YYYY-MM-DD
  titel: string;
  detail: string;
  kategorie: FristKategorie;
  erledigt: boolean;
  /** Seite, auf der die Frist bearbeitet wird */
  targetPage: string;
}

export type FristLage = 'erledigt' | 'ueberfaellig' | 'heute' | 'woche' | 'monat' | 'spaeter';

export interface FristQuellen {
  zas: Zahlungsanforderung[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  tasks: Task[];
  usecases: UseCase[];
  /** nächste Schritte aus der Kontakthistorie (Startups & Netzwerk) */
  kontakte?: { id: number; partnerId: number; naechsterSchritt: string; faelligAm?: string; erledigt?: boolean }[];
  partnerNamen?: Record<number, string>;
  /** Förderjahre, für die der Kassenschluss (15.11.) angezeigt wird */
  kassenschlussJahre?: number[];
  /** Stichtag für Ereignisse, die mit Ablauf erledigt sind (Kassenschluss); Standard: heute */
  heuteISO?: string;
}

const VERGABE_VOR_ABGABE: Vergabe['status'][] = ['Vorbereitung', 'Veröffentlichung', 'Angebotsphase'];

export function collectFristen(q: FristQuellen): Frist[] {
  const out: Frist[] = [];
  const heute = q.heuteISO ?? heuteLokalISO();

  // 1. ANBest-P 2-Monats-Verwendungsfrist bei positivem Kassenbestand (Zeile 16)
  const zaVal = validateZaChain(q.zas);
  q.zas.forEach((za) => {
    const v = zaVal[za.id];
    if (!v?.twoMonthDeadline) return;
    out.push({
      id: `za-${za.id}`,
      datum: v.twoMonthDeadline,
      titel: `Verwendungsfrist ${za.bezeichnung}`,
      detail: `Positiver Kassenbestand ${formatEuro(v.zeile16Kassenbestand, 2)} (Zeile 16) innerhalb von 2 Monaten verwenden.`,
      kategorie: 'ZA-Verwendung',
      erledigt: false,
      targetPage: 'mittelabrufe',
    });
  });

  // 2. Kassenschluss 15.11. je Förderjahr
  (q.kassenschlussJahre ?? [2025, 2026, 2027, 2028]).forEach((jahr) => {
    out.push({
      id: `kassenschluss-${jahr}`,
      datum: `${jahr}-11-15`,
      titel: `Kassenschluss ${jahr}`,
      detail: 'Letzter Abruf- und Zahlungstermin des Haushaltsjahres. Nicht verausgabte Mittel ggf. übertragen.',
      kategorie: 'Kassenschluss',
      // Ein Stichtag, keine Aufgabe: Nach Ablauf gilt er als vorbei, nicht als überfällig
      erledigt: `${jahr}-11-15` < heute,
      targetPage: 'budget',
    });
  });

  // 3. Vergaben: Angebotsfrist und Vertragsende
  q.vergaben.forEach((v) => {
    if (v.abgabeFrist) {
      out.push({
        id: `vergabe-abgabe-${v.id}`,
        datum: v.abgabeFrist,
        titel: `Angebotsfrist: ${v.titel}`,
        detail: `${v.vergabeart} · ${formatEuro(v.auftragswert, 2)}`,
        kategorie: 'Vergabe',
        erledigt: !VERGABE_VOR_ABGABE.includes(v.status),
        targetPage: 'vergaben',
      });
    }
    if (v.vertragsende) {
      out.push({
        id: `vergabe-ende-${v.id}`,
        datum: v.vertragsende,
        titel: `Vertragsende: ${v.titel}`,
        detail: `${v.auftragnehmer || 'Auftragnehmer offen'} · Schlussrechnung und Leistungsnachweis einholen.`,
        kategorie: 'Vergabe',
        erledigt: v.status === 'abgeschlossen',
        targetPage: 'vergaben',
      });
    }
  });

  // 4. Ökoprofit: Protokolle 5 Werktage nach T1/T2, Abschluss-Reporting 4 Wochen nach T3
  q.oekoprofitCheckups.forEach((c) => {
    const items: [string | null, boolean, string][] = [
      [addBusinessDaysISO(c.termin1Datum, 5), c.protokoll1Abgegeben, 'Protokoll Termin 1'],
      [addBusinessDaysISO(c.termin2Datum, 5), c.protokoll2Abgegeben, 'Protokoll Termin 2'],
      [addWeeksISO(c.termin3Datum, 4), c.abschlussReportingAbgegeben, 'Abschluss-Reporting'],
    ];
    items.forEach(([datum, done, label], i) => {
      if (!datum) return;
      out.push({
        id: `oeko-${c.id}-${i + 1}`,
        datum,
        titel: `${label}: ${c.startupName}`,
        detail: `Ökoprofit-Checkup · Berater ${c.berater || 'offen'}`,
        kategorie: 'Ökoprofit',
        erledigt: done,
        targetPage: 'vergaben',
      });
    });
  });

  // 5. Aufgaben mit Fälligkeitsdatum
  q.tasks.forEach((t) => {
    if (!t.dueDate) return;
    out.push({
      id: `task-${t.id}`,
      datum: t.dueDate,
      titel: t.title,
      detail: `Aufgabe · Priorität ${t.priority}`,
      kategorie: 'Aufgabe',
      erledigt: t.status === 'erledigt',
      targetPage: 'aufgaben',
    });
  });

  // 6. Use-Case-Deadlines
  q.usecases.forEach((u) => {
    if (!u.deadline) return;
    out.push({
      id: `usecase-${u.id}`,
      datum: u.deadline,
      titel: u.titel,
      detail: `${u.unternehmen} · ${u.reifegrad} · ${u.batch}`,
      kategorie: 'Use Case',
      erledigt: u.status === 'abgeschlossen',
      targetPage: 'usecase',
    });
  });

  // 6. Nächste Schritte aus der Kontakthistorie
  (q.kontakte ?? []).forEach((k) => {
    if (!k.faelligAm || !k.naechsterSchritt.trim()) return;
    out.push({
      id: `kontakt-${k.id}`,
      datum: k.faelligAm,
      titel: k.naechsterSchritt,
      detail: `Kontakt: ${q.partnerNamen?.[k.partnerId] ?? 'Partner'}`,
      kategorie: 'Kontakt',
      erledigt: !!k.erledigt,
      targetPage: 'netzwerk',
    });
  });

  return out
    .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.datum))
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.titel.localeCompare(b.titel));
}

/** Tage von heute bis zum Datum (negativ = überfällig). */
export function tageBis(datum: string, heuteISO: string): number {
  const a = Date.UTC(+heuteISO.slice(0, 4), +heuteISO.slice(5, 7) - 1, +heuteISO.slice(8, 10));
  const b = Date.UTC(+datum.slice(0, 4), +datum.slice(5, 7) - 1, +datum.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function fristLage(f: Frist, heuteISO: string): FristLage {
  if (f.erledigt) return 'erledigt';
  const d = tageBis(f.datum, heuteISO);
  if (d < 0) return 'ueberfaellig';
  if (d === 0) return 'heute';
  if (d <= 7) return 'woche';
  if (d <= 30) return 'monat';
  return 'spaeter';
}

/** Heutiges Datum als YYYY-MM-DD in lokaler Zeit (nicht UTC). */
export function heuteLokalISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ── Kalenderdatei (RFC 5545) ──

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Zeilen über 75 Oktette falten (RFC 5545, Abschnitt 3.1). */
function icsFold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  for (const ch of line) {
    const limit = parts.length === 0 ? 75 : 74; // Folgezeilen beginnen mit einem Leerzeichen
    if (enc.encode(cur + ch).length > limit) {
      parts.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

function icsDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function nextDayISO(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + 1));
  return d.toISOString().slice(0, 10);
}

export function buildIcs(fristen: Frist[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WIN.DN//MiD-PCT Fristen//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:MiD-PCT Fristen',
  ];
  fristen
    .filter((f) => !f.erledigt)
    .forEach((f) => {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${f.id}@mid-pct.win-dn`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${icsDate(f.datum)}`,
        `DTEND;VALUE=DATE:${icsDate(nextDayISO(f.datum))}`,
        `SUMMARY:${icsEscape(f.titel)}`,
        `DESCRIPTION:${icsEscape(`${f.kategorie} · ${f.detail}`)}`,
        `CATEGORIES:${icsEscape(f.kategorie)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsEscape(f.titel)}`,
        'TRIGGER:-P3D',
        'END:VALARM',
        'END:VEVENT'
      );
    });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

// ── Wochen-Digest ──

function datumDE(iso: string): string {
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}

export function buildDigest(fristen: Frist[], heuteISO: string, tage = 14): string {
  const offen = fristen.filter((f) => !f.erledigt);
  const ueber = offen.filter((f) => tageBis(f.datum, heuteISO) < 0);
  const bald = offen.filter((f) => {
    const d = tageBis(f.datum, heuteISO);
    return d >= 0 && d <= tage;
  });
  const zeile = (f: Frist) => {
    const d = tageBis(f.datum, heuteISO);
    const rel = d < 0 ? `seit ${-d} Tag${d === -1 ? '' : 'en'} überfällig` : d === 0 ? 'heute' : `in ${d} Tag${d === 1 ? '' : 'en'}`;
    const prefix = f.titel.startsWith(f.kategorie) ? '' : `${f.kategorie}: `;
    return `- ${datumDE(f.datum)} (${rel}) · ${prefix}${f.titel}`;
  };
  const out = [
    `MiD-PCT Fristen-Digest vom ${datumDE(heuteISO)}`,
    '',
    `Überfällig (${ueber.length})`,
    ...(ueber.length ? ueber.map(zeile) : ['- keine']),
    '',
    `Fällig in den nächsten ${tage} Tagen (${bald.length})`,
    ...(bald.length ? bald.map(zeile) : ['- keine']),
  ];
  return out.join('\n');
}
