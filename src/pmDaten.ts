/**
 * Arbeitsdaten der Projektleitung, die nicht in Buchungs- oder Stammdaten
 * gehören: Ampel-Schwelle, Soll-Stellenanteile, Sachbericht-Texte,
 * Kontakthistorie, eigene Meilensteine, Entwurf des Änderungsantrags.
 * Wird lokal gespeichert und mit dem Server synchronisiert.
 */

export const PM_STORAGE_KEY = 'midlight_pm';

export const KONTAKT_ARTEN = ['Termin', 'Telefonat', 'E-Mail', 'Veranstaltung', 'Workshop'] as const;
export type KontaktArt = (typeof KONTAKT_ARTEN)[number];

export interface Kontakt {
  id: number;
  partnerId: number;
  datum: string; // YYYY-MM-DD
  art: KontaktArt;
  notiz: string;
  naechsterSchritt: string;
  faelligAm?: string; // YYYY-MM-DD
  erledigt?: boolean;
}

export interface Meilenstein {
  id: number;
  /** feste Kennung für den Obsidian-Abgleich */
  uid?: string;
  titel: string;
  datum: string; // YYYY-MM-DD
  /** am Meilenstein hängendes Budget in Euro (0 = ohne Budgetbezug) */
  budget: number;
  erledigt: boolean;
}

export interface PmDaten {
  /** zulässige Überschreitung eines Einzelansatzes in Prozent */
  schwellePct: number;
  /** Soll-Vollzeitäquivalente je Planzeile (Schlüssel: Planzeilen-Bezeichnung) */
  sollVzae: Record<string, number>;
  /** bearbeitete Sachbericht-Abschnitte (Schlüssel: `${berichtId}:${abschnitt}`) */
  sachbericht: Record<string, string>;
  kontakte: Kontakt[];
  meilensteine: Meilenstein[];
  antragBegruendungen: string[];
  antragFreitext: string;
  pruefer: string;
  /** frei ergänzbare Kategorien der Aufgabenliste */
  aufgabenKategorien: string[];
  /** Tagesziel erledigter Aufgaben (Spielelement) */
  aufgabenTagesziel: number;
}

export const LEERE_PM: PmDaten = {
  schwellePct: 20,
  sollVzae: {},
  sachbericht: {},
  kontakte: [],
  meilensteine: [],
  antragBegruendungen: ['personalaufbau', 'vergabe'],
  antragFreitext: '',
  pruefer: '',
  aufgabenKategorien: ['Öffentlichkeitsarbeit', 'Gremien', 'Verwaltung'],
  aufgabenTagesziel: 3,
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function sanitizePm(raw: unknown): PmDaten {
  if (!raw || typeof raw !== 'object') return { ...LEERE_PM };
  const r = raw as Partial<Record<keyof PmDaten, unknown>>;
  const schwelle = num(r.schwellePct);
  const sollVzae: Record<string, number> = {};
  if (r.sollVzae && typeof r.sollVzae === 'object') {
    Object.entries(r.sollVzae as Record<string, unknown>).forEach(([k, v]) => {
      const n = num(v);
      if (n >= 0 && n <= 5) sollVzae[k] = Math.round(n * 100) / 100;
    });
  }
  const sachbericht: Record<string, string> = {};
  if (r.sachbericht && typeof r.sachbericht === 'object') {
    Object.entries(r.sachbericht as Record<string, unknown>).forEach(([k, v]) => {
      if (typeof v === 'string') sachbericht[k] = v.slice(0, 20000);
    });
  }
  const kontakte: Kontakt[] = Array.isArray(r.kontakte)
    ? (r.kontakte as Partial<Kontakt>[])
        .filter((k) => k && ISO.test(String(k.datum)) && Number.isFinite(Number(k.partnerId)))
        .map((k, i) => ({
          id: num(k.id) || i + 1,
          partnerId: num(k.partnerId),
          datum: String(k.datum),
          art: (KONTAKT_ARTEN as readonly string[]).includes(String(k.art)) ? (k.art as KontaktArt) : 'Termin',
          notiz: str(k.notiz),
          naechsterSchritt: str(k.naechsterSchritt, 500),
          faelligAm: ISO.test(String(k.faelligAm)) ? String(k.faelligAm) : undefined,
          erledigt: !!k.erledigt,
        }))
    : [];
  const meilensteine: Meilenstein[] = Array.isArray(r.meilensteine)
    ? (r.meilensteine as Partial<Meilenstein>[])
        .filter((m) => m && ISO.test(String(m.datum)) && str(m.titel).trim())
        .map((m, i) => ({
          id: num(m.id) || i + 1,
          uid: typeof m.uid === 'string' && m.uid ? m.uid : undefined,
          titel: str(m.titel, 200),
          datum: String(m.datum),
          budget: Math.max(0, num(m.budget)),
          erledigt: !!m.erledigt,
        }))
    : [];
  return {
    schwellePct: schwelle > 0 && schwelle <= 100 ? schwelle : LEERE_PM.schwellePct,
    sollVzae,
    sachbericht,
    kontakte,
    meilensteine,
    antragBegruendungen: Array.isArray(r.antragBegruendungen)
      ? (r.antragBegruendungen as unknown[]).filter((x): x is string => typeof x === 'string')
      : LEERE_PM.antragBegruendungen,
    antragFreitext: str(r.antragFreitext, 5000),
    pruefer: str(r.pruefer, 120),
    aufgabenKategorien: Array.isArray(r.aufgabenKategorien)
      ? [...new Set((r.aufgabenKategorien as unknown[]).filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 60)).filter(Boolean))]
      : [...LEERE_PM.aufgabenKategorien],
    aufgabenTagesziel: num(r.aufgabenTagesziel) >= 1 && num(r.aufgabenTagesziel) <= 20 ? Math.round(num(r.aufgabenTagesziel)) : LEERE_PM.aufgabenTagesziel,
  };
}

export const naechsteId = (liste: { id: number }[]) => (liste.length ? Math.max(...liste.map((x) => x.id)) + 1 : 1);
