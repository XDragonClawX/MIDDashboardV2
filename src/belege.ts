/**
 * Rechnungsablage der Light-Version: Rechnungen ablegen, zuordnen und an das
 * Finanzteam übergeben. Keine Förderfähigkeits-, Positions- oder Abrechnungslogik.
 */
import type { BezugTyp, Rechnungsbeleg, TaskBezug } from './types';
import { bezugLabel, type AufgabenQuellen } from './aufgaben';

export const BELEG_BEZUG_TYPEN: { typ: BezugTyp; label: string }[] = [
  { typ: 'usecase', label: 'Use Case' },
  { typ: 'vergabe', label: 'Vergabe' },
  { typ: 'partner', label: 'Partner' },
  { typ: 'oekoprofit', label: 'Ökoprofit' },
  { typ: 'meilenstein', label: 'Meilenstein' },
];

const erlaubt = (t: BezugTyp) => BELEG_BEZUG_TYPEN.some((b) => b.typ === t);

/** Zuordnungen einer Rechnung, einschließlich der Einzelfelder useCaseId/vergabeId. */
export function belegBezuege(r: Pick<Rechnungsbeleg, 'bezuege' | 'useCaseId' | 'vergabeId'>): TaskBezug[] {
  const out: TaskBezug[] = [];
  const add = (b: TaskBezug) => {
    if (erlaubt(b.typ) && Number.isFinite(b.id) && !out.some((o) => o.typ === b.typ && o.id === b.id)) out.push(b);
  };
  (r.bezuege || []).forEach(add);
  if (r.useCaseId) add({ typ: 'usecase', id: r.useCaseId });
  if (r.vergabeId) add({ typ: 'vergabe', id: r.vergabeId });
  return out;
}

/** Setzt die Zuordnungen und spiegelt den ersten Use Case / die erste Vergabe in die Einzelfelder. */
export function mitBelegBezuegen<T extends Partial<Rechnungsbeleg>>(r: T, bezuege: TaskBezug[]): T {
  const b = bezuege.filter((x) => erlaubt(x.typ));
  return {
    ...r,
    bezuege: b,
    useCaseId: b.find((x) => x.typ === 'usecase')?.id ?? null,
    vergabeId: b.find((x) => x.typ === 'vergabe')?.id ?? null,
  };
}

export interface BelegEingabe {
  rechnungssteller: string;
  rechnungsnummer: string;
  rechnungsdatum: string;
  betragBrutto: number;
  leistungsbeschreibung: string;
  notiz: string;
  bezuege: TaskBezug[];
}

const rund2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

/** Baut aus der Eingabe einen vollständigen Datensatz (Finanzfelder bleiben leer für das Finanzteam). */
export function baueBeleg(e: BelegEingabe, basis: Partial<Rechnungsbeleg> & { id: number }, heute: string): Rechnungsbeleg {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(e.rechnungsdatum) ? e.rechnungsdatum : heute;
  const monat = Number(d.slice(5, 7));
  return mitBelegBezuegen(
    {
      zahlungsdatum: null,
      kostenkategorie: '',
      arbeitspaket: '',
      foerderfaehig: false,
      status: 'ENTWURF',
      createdAt: heute,
      ...basis,
      rechnungssteller: e.rechnungssteller.trim(),
      rechnungsnummer: e.rechnungsnummer.trim(),
      rechnungsdatum: d,
      foerderjahr: Number(d.slice(0, 4)),
      quartal: Math.ceil(monat / 3),
      betragBrutto: rund2(e.betragBrutto),
      betragNetto: basis.betragNetto && basis.betragNetto > 0 ? basis.betragNetto : rund2(e.betragBrutto),
      mwstSatz: basis.mwstSatz ?? 'brutto',
      leistungsbeschreibung: e.leistungsbeschreibung.trim(),
      notiz: e.notiz.trim() || undefined,
      updatedAt: heute,
    } as Rechnungsbeleg,
    e.bezuege
  );
}

/** Vorschläge aus dem Dateinamen, z. B. „2026-11-03_Druckerei-Kopp_RE-2026-114.pdf“. */
export function ausDateiname(name: string): Partial<BelegEingabe> {
  const stamm = name.replace(/\.[a-z0-9]+$/i, '');
  const out: Partial<BelegEingabe> = {};
  const iso = stamm.match(/(20\d{2})[-_.](\d{2})[-_.](\d{2})/);
  const de = stamm.match(/(\d{2})[._-](\d{2})[._-](20\d{2})/);
  if (iso) out.rechnungsdatum = `${iso[1]}-${iso[2]}-${iso[3]}`;
  else if (de) out.rechnungsdatum = `${de[3]}-${de[2]}-${de[1]}`;
  const ohneDatum = stamm.replace(iso?.[0] ?? '§', ' ').replace(de?.[0] ?? '§', ' ');
  const nrA = ohneDatum.match(/(?:^|[\s_])((?:RE|RG|INV)-?\d[\dA-Z/-]{2,})(?=$|[\s_])/i);
  const nrB = nrA ? null : ohneDatum.match(/(?:Rechnung|Rg)[-_ ]?(?:Nr\.?)?[-_ ]?(\d[\dA-Z/-]{2,})/i);
  const nr = nrA?.[1] ?? nrB?.[1];
  if (nr) out.rechnungsnummer = nr;
  const rest = ohneDatum
    .replace(nrA?.[1] ?? nrB?.[0] ?? '§', ' ')
    .replace(/\b(rechnung|invoice|scan|beleg)\b/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (rest && /[a-zäöü]/i.test(rest)) out.rechnungssteller = rest;
  return out;
}

export type BelegFilter = 'alle' | 'ohne' | 'offen' | 'liegend' | 'uebergeben' | `typ:${BezugTyp}`;

/** Nach so vielen Tagen ohne Übergabe gilt eine abgelegte Rechnung als liegengeblieben. */
export const LIEGEFRIST_TAGE = 14;

const tageSeit = (vonISO: string, bisISO: string) => Math.round((Date.parse(`${bisISO}T00:00:00Z`) - Date.parse(`${vonISO.slice(0, 10)}T00:00:00Z`)) / 86400000);

/** Abgelegt, aber seit mehr als LIEGEFRIST_TAGE nicht an das Finanzteam übergeben. */
export const liegtZuLange = (r: Rechnungsbeleg, heuteISO: string) => !r.uebergebenAm && !!r.createdAt && tageSeit(r.createdAt, heuteISO) > LIEGEFRIST_TAGE;

/** Handlungsbedarf in der Ablage: ohne Zuordnung oder liegengeblieben (gesamt zählt jede Rechnung einmal). */
export function belegeHandlungsbedarf(belege: Rechnungsbeleg[], heuteISO: string) {
  let ohne = 0;
  let liegend = 0;
  let gesamt = 0;
  belege.forEach((r) => {
    const o = belegBezuege(r).length === 0;
    const l = liegtZuLange(r, heuteISO);
    if (o) ohne++;
    if (l) liegend++;
    if (o || l) gesamt++;
  });
  return { ohne, liegend, gesamt };
}

export function filterBelege(belege: Rechnungsbeleg[], f: BelegFilter, suche: string, q: AufgabenQuellen, heuteISO = ''): Rechnungsbeleg[] {
  const s = suche.trim().toLowerCase();
  return belege
    .filter((r) => {
      const b = belegBezuege(r);
      if (f === 'ohne' && b.length) return false;
      if (f === 'offen' && r.uebergebenAm) return false;
      if (f === 'uebergeben' && !r.uebergebenAm) return false;
      if (f === 'liegend' && !liegtZuLange(r, heuteISO)) return false;
      if (f.startsWith('typ:') && !b.some((x) => x.typ === f.slice(4))) return false;
      if (!s) return true;
      return [r.rechnungssteller, r.rechnungsnummer, r.leistungsbeschreibung, r.notiz ?? '', r.datei?.name ?? '', ...b.map((x) => bezugLabel(x, q))]
        .join(' ')
        .toLowerCase()
        .includes(s);
    })
    .sort((a, b) => b.rechnungsdatum.localeCompare(a.rechnungsdatum) || b.id - a.id);
}

/** Zeilen der Übergabeliste für das Finanzteam. */
export function uebergabeZeilen(belege: Rechnungsbeleg[], q: AufgabenQuellen) {
  return belege.map((r) => ({
    Rechnungsdatum: r.rechnungsdatum,
    Rechnungssteller: r.rechnungssteller,
    Rechnungsnummer: r.rechnungsnummer,
    'Betrag brutto (EUR)': r.betragBrutto,
    Leistung: r.leistungsbeschreibung,
    Zuordnung: belegBezuege(r)
      .map((b) => `${BELEG_BEZUG_TYPEN.find((t) => t.typ === b.typ)?.label}: ${bezugLabel(b, q)}`)
      .join('; '),
    Datei: r.datei?.name ?? '',
    'SHA-256': r.datei?.hash ?? '',
    'Übergeben am': r.uebergebenAm ?? '',
    Notiz: r.notiz ?? '',
  }));
}
