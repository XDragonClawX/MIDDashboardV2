/**
 * Lagebild des Cockpits (reine Funktionen, testbar): Datumskopf, Begrüßung und Projektuhr.
 */
import { LAUFZEIT } from './steuerung';

const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const utc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** ISO-8601-Kalenderwoche. */
export function kalenderwoche(iso: string): number {
  const d = utc(iso);
  const tag = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - tag);
  const jahresbeginn = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - jahresbeginn) / 86400000 + 1) / 7);
}

/** „Montag, 7. Dezember 2026 · KW 50“ */
export function datumskopf(iso: string): string {
  const d = utc(iso);
  return `${TAGE[d.getUTCDay()]}, ${d.getUTCDate()}. ${MONATE[d.getUTCMonth()]} ${d.getUTCFullYear()} · KW ${kalenderwoche(iso)}`;
}

export function begruessung(stunde: number): string {
  return stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Guten Tag' : 'Guten Abend';
}

const monatsIndex = (iso: string) => {
  const [y, m] = iso.split('-').map(Number);
  return y * 12 + (m - 1);
};

export interface Projektuhr {
  /** laufender Projektmonat (1-basiert, geklemmt auf 1…gesamt) */
  monat: number;
  gesamt: number;
  /** verstrichener Anteil der Laufzeit in Prozent */
  prozent: number;
  /** verbleibende volle Monate nach dem laufenden */
  restMonate: number;
  /** „2 Jahre, 3 Monate“ */
  restText: string;
  vorBeginn: boolean;
  beendet: boolean;
}

export function projektuhr(heuteISO: string, laufzeit = LAUFZEIT): Projektuhr {
  const start = monatsIndex(laufzeit.von);
  const ende = monatsIndex(laufzeit.bis);
  const gesamt = ende - start + 1;
  const roh = monatsIndex(heuteISO) - start + 1;
  const monat = Math.min(gesamt, Math.max(1, roh));
  const a = utc(laufzeit.von).getTime();
  const b = utc(laufzeit.bis).getTime();
  const prozent = Math.min(100, Math.max(0, ((utc(heuteISO).getTime() - a) / (b - a)) * 100));
  const restMonate = Math.max(0, gesamt - monat);
  const j = Math.floor(restMonate / 12);
  const m = restMonate % 12;
  const teile = [j && `${j} ${j === 1 ? 'Jahr' : 'Jahre'}`, m && `${m} ${m === 1 ? 'Monat' : 'Monate'}`].filter(Boolean);
  return {
    monat,
    gesamt,
    prozent,
    restMonate,
    restText: teile.length ? teile.join(', ') : 'letzter Monat',
    vorBeginn: roh < 1,
    beendet: heuteISO > laufzeit.bis,
  };
}

/** Jahresmarken (1. Januar) innerhalb der Laufzeit mit ihrer Lage in Prozent. */
export function jahresmarken(laufzeit = LAUFZEIT): { jahr: number; prozent: number }[] {
  const a = utc(laufzeit.von).getTime();
  const b = utc(laufzeit.bis).getTime();
  const out: { jahr: number; prozent: number }[] = [];
  for (let y = Number(laufzeit.von.slice(0, 4)) + 1; y <= Number(laufzeit.bis.slice(0, 4)); y++) {
    out.push({ jahr: y, prozent: ((Date.UTC(y, 0, 1) - a) / (b - a)) * 100 });
  }
  return out;
}
