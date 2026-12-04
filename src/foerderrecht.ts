/**
 * Förderrecht & Prüfung (Paket A): Positions-Ampel, Änderungsantrag,
 * Lohnabgleich und ZA-Prüfprotokoll. Reine Funktionen, testbar ohne React.
 */
import { AZA_JAHRE, AzaPlanType, splitAzaPersonalPlan0812_0817_0820 } from './data';
import type {
  MitarbeiterStamm,
  Mittelabruf,
  PersonalEintrag,
  ProfiPositionAmounts,
  ProfiPositionCode,
  Rechnungsbeleg,
  Zahlungsanforderung,
} from './types';
import {
  addEuro,
  createEmptyProfiAmounts,
  getFoerderfaehigerRechnungsBetrag,
  mapKategorieToProfiPosition,
  PROFI_POSITIONEN,
  roundEuro,
  splitPersonalToProfi,
  subEuro,
  sumEuro,
  validateZaChain,
} from './utils';
import { vergleicheJahre, vergleicheZeilen, ZeilenVergleich, JahresVergleich } from './szenario';
import { datumDE, esc, euroDE } from './dokument';

export const POSITIONEN: ProfiPositionCode[] = ['0812', '0817', '0820', '0831', '0835', '0843'];

/** Förderjahr (2025…2029) → Spaltenschlüssel im AZA-Plan */
export const jahrZuPlanKey = (jahr: number): string =>
  jahr === 2025 ? 'gesamt25' : jahr === 2029 ? 'mrz29' : String(jahr);

const ALLE_KEYS = AZA_JAHRE.map((j) => j.key);

// ─────────────────────────────────────────────────────────────────────────────
// Plan und Ist je profi-Position
// ─────────────────────────────────────────────────────────────────────────────

export function planJePosition(plan: AzaPlanType, yearKeys: string[] = ALLE_KEYS): ProfiPositionAmounts {
  const pers = splitAzaPersonalPlan0812_0817_0820(plan, yearKeys);
  const sumRow = (row: Record<string, unknown>) => sumEuro(yearKeys.map((yk) => Number(row?.[yk] || 0)));
  let a0835 = 0;
  let a0843 = 0;
  plan.auftraege.forEach((a) => {
    const v = sumRow(a as Record<string, unknown>);
    if (a.kat.includes('0843')) a0843 = addEuro(a0843, v);
    else a0835 = addEuro(a0835, v);
  });
  return {
    '0812': pers.pos0812,
    '0817': pers.pos0817,
    '0820': pers.pos0820,
    '0831': sumRow(plan.reisen as Record<string, unknown>),
    '0835': a0835,
    '0843': sumEuro([
      sumRow(plan.overhead as Record<string, unknown>),
      sumRow(plan.miete as Record<string, unknown>),
      sumRow(plan.gegenst as Record<string, unknown>),
      a0843,
    ]),
  };
}

/** Ist je Position aus bereits gefilterten Personal- und Sachbelegen (wie Budget-Seite). */
export function istJePosition(
  personal: PersonalEintrag[],
  rechnungen: Rechnungsbeleg[],
  stamm: MitarbeiterStamm[],
  vorsteuerabzugsberechtigt: boolean,
  svQuote = 0.18
): ProfiPositionAmounts {
  const res = createEmptyProfiAmounts();
  const p = splitPersonalToProfi(personal, svQuote, stamm);
  res['0812'] = p.pos0812;
  res['0817'] = p.pos0817;
  res['0820'] = p.pos0820;
  res['0843'] = p.pos0843Overhead;
  rechnungen.forEach((r) => {
    const ff = getFoerderfaehigerRechnungsBetrag(r, vorsteuerabzugsberechtigt);
    if (ff <= 0) return;
    const pos = mapKategorieToProfiPosition(r.kostenkategorie, r.profiPosition);
    res[pos] = addEuro(res[pos], ff);
  });
  return res;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Positions-Ampel
// ─────────────────────────────────────────────────────────────────────────────

export type AmpelStatus = 'gruen' | 'gelb' | 'rot' | 'leer';

export interface AmpelZeile {
  code: ProfiPositionCode;
  bezeichnung: string;
  plan: number;
  ist: number;
  /** Plan anteilig zur abgelaufenen Zeit des Zeitraums */
  planZeitanteilig: number;
  /** lineare Hochrechnung des Ist auf das Zeitraumende */
  prognose: number;
  /** (Ist − Plan) / Plan in Prozent, null bei Plan 0 */
  abweichungPct: number | null;
  prognosePct: number | null;
  /** wie viel Euro bis zur Schwelle noch frei sind (negativ = überschritten) */
  puffer: number;
  status: AmpelStatus;
  hinweis: string;
}

export interface AmpelErgebnis {
  zeilen: AmpelZeile[];
  zeitanteil: number;
  planGesamt: number;
  istGesamt: number;
  prognoseGesamt: number;
  /** Summe der Überschreitungen (Prognose über Plan) */
  mehrbedarf: number;
  /** Summe der voraussichtlichen Einsparungen */
  einsparung: number;
  /** Überschreitungen lassen sich durch Einsparungen anderer Positionen ausgleichen */
  ausgleichMoeglich: boolean;
  aenderungsantragEmpfohlen: boolean;
  /** Positionen mit deutlich zu geringem Mittelabfluss (Verfallsrisiko) */
  unterausschoepfung: number;
}

/** Anteil des Zeitraums [von, bis], der am Stichtag abgelaufen ist (0…1). */
export function zeitanteil(von: string, bis: string, heuteISO: string): number {
  const t = (s: string) => new Date(s + 'T12:00:00').getTime();
  const a = t(von);
  const b = t(bis);
  const h = t(heuteISO);
  if (!(b > a)) return 1;
  return Math.min(1, Math.max(0, (h - a) / (b - a)));
}

export function positionsAmpel(params: {
  plan: ProfiPositionAmounts;
  ist: ProfiPositionAmounts;
  von: string;
  bis: string;
  heuteISO: string;
  /** zulässige Überschreitung eines Einzelansatzes in Prozent (Standard 20) */
  schwellePct?: number;
  /** ab welchem Anteil der Schwelle gewarnt wird (Standard 0,75) */
  vorwarnAnteil?: number;
}): AmpelErgebnis {
  const s = (params.schwellePct ?? 20) / 100;
  const vorwarn = params.vorwarnAnteil ?? 0.75;
  const anteil = zeitanteil(params.von, params.bis, params.heuteISO);
  // Hochrechnung erst ab 10 % Laufzeit belastbar; davor gilt das Ist (keine Extrapolation aus 2 Wochen)
  const hoch = (ist: number) => (anteil >= 0.1 ? roundEuro(ist / anteil) : ist);

  const zeilen: AmpelZeile[] = PROFI_POSITIONEN.map((meta) => {
    const plan = params.plan[meta.code] || 0;
    const ist = params.ist[meta.code] || 0;
    const prognose = Math.max(ist, hoch(ist));
    const grenze = roundEuro(plan * (1 + s));
    const abweichungPct = plan > 0 ? ((ist - plan) / plan) * 100 : null;
    const prognosePct = plan > 0 ? ((prognose - plan) / plan) * 100 : null;
    let status: AmpelStatus = 'gruen';
    let hinweis = 'im Rahmen';
    if (plan === 0 && ist === 0) {
      status = 'leer';
      hinweis = 'kein Ansatz, keine Ausgaben';
    } else if (plan === 0) {
      status = 'rot';
      hinweis = 'Ausgaben ohne Planansatz';
    } else if (ist > grenze) {
      status = 'rot';
      hinweis = `Ist über ${Math.round(s * 100)} %-Grenze`;
    } else if (prognose > grenze) {
      status = 'gelb';
      hinweis = 'Hochrechnung überschreitet die Grenze';
    } else if (abweichungPct !== null && abweichungPct > s * 100 * vorwarn) {
      status = 'gelb';
      hinweis = `Ist bereits ${Math.round(abweichungPct)} % über Ansatz`;
    } else if (ist > plan) {
      status = 'gelb';
      hinweis = 'Ansatz überschritten, innerhalb der Grenze';
    } else if (anteil >= 0.25 && ist < plan * anteil * 0.5) {
      status = 'gelb';
      hinweis = 'Abfluss unter 50 % des Zeitanteils: Übertrag oder Umwidmung prüfen';
    }
    return {
      code: meta.code,
      bezeichnung: meta.kurzBezeichnung,
      plan,
      ist,
      planZeitanteilig: roundEuro(plan * anteil),
      prognose,
      abweichungPct,
      prognosePct,
      puffer: subEuro(grenze, ist),
      status,
      hinweis,
    };
  });

  const mehrbedarf = sumEuro(zeilen.map((z) => Math.max(0, subEuro(z.prognose, z.plan))));
  const einsparung = sumEuro(zeilen.map((z) => Math.max(0, subEuro(z.plan, z.prognose))));
  return {
    zeilen,
    zeitanteil: anteil,
    planGesamt: sumEuro(zeilen.map((z) => z.plan)),
    istGesamt: sumEuro(zeilen.map((z) => z.ist)),
    prognoseGesamt: sumEuro(zeilen.map((z) => z.prognose)),
    mehrbedarf,
    einsparung,
    ausgleichMoeglich: mehrbedarf <= einsparung + 0.005,
    unterausschoepfung: zeilen.filter((z) => z.hinweis.startsWith('Abfluss unter')).length,
    aenderungsantragEmpfohlen: zeilen.some((z) => z.status === 'rot' || (z.status === 'gelb' && z.prognose > z.plan * (1 + s))),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Änderungsantrag
// ─────────────────────────────────────────────────────────────────────────────

export const BEGRUENDUNGEN = [
  {
    key: 'personalaufbau',
    label: 'Verzögerter Personalaufbau',
    text:
      'Zeitliche Verschiebungen im Personalaufbau (Ausschreibungsfristen, Bewerbungsverfahren, verzögertes Onboarding) haben in der frühen Projektphase zu Minderausgaben geführt. Die nicht verausgabten Mittel werden in die Folgejahre verschoben, in denen die Stellen vollständig besetzt sind.',
  },
  {
    key: 'tarif',
    label: 'Tarifliche Stufenanpassung (TVöD/TV-VKA)',
    text:
      'Eingruppierung und Stufenentwicklung erfolgen nach TVöD bzw. TV-VKA. Die tarifgerechten Stufenanpassungen werden innerhalb der bewilligten Personalansätze abgebildet.',
  },
  {
    key: 'stellenanteile',
    label: 'Anpassung der Stellenanteile',
    text:
      'Zur Sicherung der Projektmeilensteine werden die Stellenanteile angepasst. Die Arbeitspakete bleiben inhaltlich unverändert; die Anpassung betrifft ausschließlich die zeitliche Verteilung der Personalausgaben.',
  },
  {
    key: 'vergabe',
    label: 'Verschobene Vergaben (Booster, Ökoprofit, Veranstaltungen)',
    text:
      'Vergabeverfahren (Transformations-Booster, Ökoprofit-Checkups, Veranstaltungen) haben sich zeitlich verschoben. Die zugehörigen Ansätze der Position 0835 werden in das Jahr der voraussichtlichen Leistungserbringung übertragen.',
  },
  {
    key: 'uebertrag',
    label: 'Übertrag nicht verausgabter Mittel',
    text:
      'Mittel, die im laufenden Haushaltsjahr nicht mehr kassenwirksam werden, sollen in das Folgejahr übertragen werden, damit sie dem Vorhaben erhalten bleiben.',
  },
] as const;

export type BegruendungKey = (typeof BEGRUENDUNGEN)[number]['key'];

export interface AntragEingabe {
  fkz: string;
  zuwendungsempfaenger: string;
  datumISO: string;
  planA: AzaPlanType;
  planALabel: string;
  planB: AzaPlanType;
  planBLabel: string;
  begruendungen: BegruendungKey[];
  freitext: string;
  istJeJahr: Record<string, number>;
}

export interface AntragEntwurf {
  betreff: string;
  zeilen: ZeilenVergleich[];
  jahre: JahresVergleich[];
  summeA: number;
  summeB: number;
  kostenneutral: boolean;
  absaetze: string[];
}

export function buildAenderungsantrag(e: AntragEingabe): AntragEntwurf {
  const zeilen = vergleicheZeilen(e.planA, e.planB);
  const jahre = vergleicheJahre(e.planA, e.planB, e.istJeJahr);
  const summeA = sumEuro(jahre.map((j) => j.planA));
  const summeB = sumEuro(jahre.map((j) => j.planB));
  const kostenneutral = Math.abs(subEuro(summeB, summeA)) < 1;
  const verschiebungen = jahre
    .filter((j) => Math.abs(j.delta) >= 1)
    .map((j) => `${j.label}: ${j.delta > 0 ? '+' : '−'}${euroDE(Math.abs(j.delta))}`);
  const absaetze: string[] = [
    `hiermit beantragen wir für das Vorhaben „Zukunftsstoff – Made in Düren“ (FKZ ${e.fkz}) eine Änderung des Finanzierungsplans vom Planstand „${e.planALabel}“ auf den Planstand „${e.planBLabel}“.`,
    verschiebungen.length > 0
      ? `Die Änderung verschiebt Ansätze zwischen den Förderjahren (${verschiebungen.join('; ')}). Betroffen sind ${zeilen.length} Planzeile${zeilen.length === 1 ? '' : 'n'}; die Einzelheiten zeigt die beigefügte Gegenüberstellung.`
      : `Die Jahressummen bleiben unverändert; ${zeilen.length} Planzeile${zeilen.length === 1 ? '' : 'n'} werden innerhalb der Jahre umgeschichtet.`,
    ...e.begruendungen.map((k) => BEGRUENDUNGEN.find((b) => b.key === k)!.text),
    ...(e.freitext.trim() ? [e.freitext.trim()] : []),
    kostenneutral
      ? `Die Änderung ist kostenneutral: Die zuwendungsfähigen Gesamtausgaben von ${euroDE(summeA)} und die Gesamtzuwendung (90 % Bundesanteil) bleiben unverändert.`
      : `Die zuwendungsfähigen Gesamtausgaben ändern sich von ${euroDE(summeA)} auf ${euroDE(summeB)} (${euroDE(subEuro(summeB, summeA))}). Bitte prüfen: Eine Erhöhung der Gesamtzuwendung ist nicht Gegenstand dieses Antrags.`,
    'Wir bitten um Zustimmung zur Änderung und stehen für Rückfragen gern zur Verfügung.',
  ];
  return {
    betreff: `Antrag auf Änderung des Finanzierungsplans – FKZ ${e.fkz}`,
    zeilen,
    jahre,
    summeA,
    summeB,
    kostenneutral,
    absaetze,
  };
}

export function aenderungsantragHtml(e: AntragEingabe, d: AntragEntwurf = buildAenderungsantrag(e)): string {
  const jahrKopf = d.jahre.map((j) => `<th class="num">${esc(j.label)}</th>`).join('');
  const jahrZeile = (f: (j: JahresVergleich) => number) => d.jahre.map((j) => `<td class="num">${euroDE(f(j))}</td>`).join('');
  const zeilen = d.zeilen
    .map(
      (z) =>
        `<tr><td>${esc(z.pos)}<div class="muted">${esc(z.kat)}</div></td>${d.jahre
          .map((j) => {
            const v = z.delta[j.key];
            return `<td class="num">${Math.abs(v) < 0.01 ? '–' : (v > 0 ? '+' : '') + euroDE(v)}</td>`;
          })
          .join('')}<td class="num">${euroDE(z.deltaSumme)}</td></tr>`
    )
    .join('');
  return `
  <p class="muted">${esc(e.zuwendungsempfaenger)} · ${datumDE(e.datumISO)}</p>
  <p>Bundesamt für Wirtschaft und Ausfuhrkontrolle (BAFA)<br>STARK – Stärkung der Transformationsdynamik</p>
  <h1>${esc(d.betreff)}</h1>
  <p>Sehr geehrte Damen und Herren,</p>
  ${d.absaetze.map((a) => `<p>${esc(a)}</p>`).join('')}
  <p>Mit freundlichen Grüßen</p>
  <table class="sig"><tr><td>Ort, Datum</td><td style="width:10%;border:none"></td><td>Unterschrift Projektleitung</td></tr></table>
  <h2>Anlage 1: Jahressummen</h2>
  <table><tr><th>Planstand</th>${jahrKopf}</tr>
    <tr><td>bisher: ${esc(e.planALabel)}</td>${jahrZeile((j) => j.planA)}</tr>
    <tr><td>neu: ${esc(e.planBLabel)}</td>${jahrZeile((j) => j.planB)}</tr>
    <tr><td><b>Veränderung</b></td>${jahrZeile((j) => j.delta)}</tr>
    <tr><td>Ist bisher</td>${jahrZeile((j) => j.ist)}</tr></table>
  <h2>Anlage 2: Geänderte Planzeilen (neu − bisher)</h2>
  ${d.zeilen.length ? `<table><tr><th>Planzeile</th>${jahrKopf}<th class="num">Summe</th></tr>${zeilen}</table>` : '<p>Keine Planzeile geändert.</p>'}
  <p class="muted">Erstellt mit dem MiD-PCT Fördermittel-ERP. Beträge in Euro, Ausgabenbasis 90 % Bund / 10 % Eigenanteil.</p>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Lohnabgleich (Arbeitgeberkosten-Export der Lohnbuchhaltung)
// ─────────────────────────────────────────────────────────────────────────────

export type LohnFeld = 'mitarbeiter' | 'monat' | 'jahr' | 'brutto' | 'sv' | 'gesamt' | 'sachkosten';

export const LOHN_FELDER: { key: LohnFeld; label: string; pflicht: boolean }[] = [
  { key: 'mitarbeiter', label: 'Mitarbeiter/in', pflicht: true },
  { key: 'monat', label: 'Monat / Zeitraum', pflicht: true },
  { key: 'jahr', label: 'Jahr (falls getrennt)', pflicht: false },
  { key: 'brutto', label: 'Arbeitgeberbrutto', pflicht: false },
  { key: 'sv', label: 'SV-Arbeitgeberanteil / ZVK', pflicht: false },
  { key: 'gesamt', label: 'Arbeitgeberkosten gesamt', pflicht: false },
  { key: 'sachkosten', label: 'Sachkosten', pflicht: false },
];

export type LohnZuordnung = Partial<Record<LohnFeld, number>>;

const MUSTER: Record<LohnFeld, RegExp> = {
  mitarbeiter: /mitarbeiter|name|person|beschäftigt|beschaeftigt|angestellt/i,
  monat: /monat|zeitraum|periode|abrechnung|datum|month/i,
  jahr: /^\s*jahr\s*$|^year$/i,
  sv: /sozial|sv[-\s]?|ag[-\s]?anteil|arbeitgeberanteil|zvk|kzvk|vbl|0820/i,
  brutto: /brutto|gehalt|entgelt|lohn|0812|0817/i,
  gesamt: /gesamt|summe|ag[-\s]?kosten|arbeitgeberkosten|personalkosten|total/i,
  sachkosten: /sachkosten|0843|pauschale/i,
};

/** Findet die Spalten anhand der Überschriften. Reihenfolge verhindert Doppelbelegung. */
export function erkenneLohnSpalten(kopf: unknown[]): LohnZuordnung {
  const k = kopf.map((h) => String(h ?? '').trim());
  const out: LohnZuordnung = {};
  const belegt = new Set<number>();
  (['sachkosten', 'jahr', 'mitarbeiter', 'monat', 'sv', 'gesamt', 'brutto'] as LohnFeld[]).forEach((feld) => {
    const idx = k.findIndex((h, i) => h && !belegt.has(i) && MUSTER[feld].test(h));
    if (idx >= 0) {
      out[feld] = idx;
      belegt.add(idx);
    }
  });
  return out;
}

/** Sucht in den ersten Zeilen die Überschriftenzeile (die meisten erkannten Felder). */
export function findeKopfzeile(rows: unknown[][]): number {
  let best = 0;
  let bestScore = -1;
  rows.slice(0, 15).forEach((r, i) => {
    const z = erkenneLohnSpalten(r);
    const score = Object.keys(z).length + (z.mitarbeiter !== undefined ? 2 : 0);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

const MONATE = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];

/** Liest Monat/Jahr aus Excel-Seriennummer, Date, "07/2026", "2026-07", "Juli 2026" oder 7. */
export function parseMonat(v: unknown, jahrFallback?: number): { jahr: number; monat: number } | null {
  if (v instanceof Date && !isNaN(v.getTime())) return { jahr: v.getFullYear(), monat: v.getMonth() + 1 };
  if (typeof v === 'number') {
    if (v >= 1 && v <= 12 && jahrFallback) return { jahr: jahrFallback, monat: Math.round(v) };
    if (v > 30000 && v < 80000) {
      const d = new Date(Math.round((v - 25569) * 86400 * 1000));
      return { jahr: d.getUTCFullYear(), monat: d.getUTCMonth() + 1 };
    }
    return null;
  }
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})/);
  if (m) return { jahr: +m[1], monat: +m[2] };
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) return { jahr: +m[3], monat: +m[2] };
  m = s.match(/^(\d{1,2})[./-](\d{4})/);
  if (m) return { jahr: +m[2], monat: +m[1] };
  const mi = MONATE.findIndex((n) => s.replace('ae', 'ä').startsWith(n));
  if (mi >= 0) {
    const y = s.match(/(\d{4})/);
    const jahr = y ? +y[1] : jahrFallback;
    return jahr ? { jahr, monat: mi + 1 } : null;
  }
  if (/^\d{1,2}$/.test(s) && jahrFallback) return { jahr: jahrFallback, monat: +s };
  return null;
}

const zahl = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').replace(/[€\s]/g, '');
  if (!s) return 0;
  // deutsches Format 1.234,56 oder englisches 1,234.56
  const n = /,\d{1,2}$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export interface LohnZeile {
  mitarbeiter: string;
  jahr: number;
  monat: number;
  brutto: number;
  sv: number;
  gesamt: number;
  sachkosten: number;
}

export function parseLohnZeilen(rows: unknown[][], kopfIndex: number, z: LohnZuordnung, jahrFallback?: number): LohnZeile[] {
  if (z.mitarbeiter === undefined || z.monat === undefined) return [];
  const out: LohnZeile[] = [];
  rows.slice(kopfIndex + 1).forEach((r) => {
    const name = String(r[z.mitarbeiter!] ?? '').trim();
    if (!name || /summe|gesamt|total/i.test(name)) return;
    const jahrSpalte = z.jahr !== undefined ? Number(r[z.jahr]) || undefined : undefined;
    const pm = parseMonat(r[z.monat!], jahrSpalte ?? jahrFallback);
    if (!pm) return;
    const brutto = z.brutto !== undefined ? zahl(r[z.brutto]) : 0;
    const sv = z.sv !== undefined ? zahl(r[z.sv]) : 0;
    const gesamtRoh = z.gesamt !== undefined ? zahl(r[z.gesamt]) : 0;
    out.push({
      mitarbeiter: name,
      jahr: pm.jahr,
      monat: pm.monat,
      brutto: roundEuro(brutto),
      sv: roundEuro(sv),
      gesamt: roundEuro(gesamtRoh || brutto + sv),
      sachkosten: z.sachkosten !== undefined ? roundEuro(zahl(r[z.sachkosten])) : 0,
    });
  });
  // gleiche Person + Monat zusammenfassen (z. B. Einmalzahlungen in eigener Zeile)
  const map = new Map<string, LohnZeile>();
  out.forEach((l) => {
    const key = `${normName(l.mitarbeiter)}|${l.jahr}|${l.monat}`;
    const prev = map.get(key);
    if (!prev) map.set(key, { ...l });
    else {
      prev.brutto = addEuro(prev.brutto, l.brutto);
      prev.sv = addEuro(prev.sv, l.sv);
      prev.gesamt = addEuro(prev.gesamt, l.gesamt);
      prev.sachkosten = addEuro(prev.sachkosten, l.sachkosten);
    }
  });
  return [...map.values()];
}

export const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(/ö/g, 'oe')
    .replace(/ä/g, 'ae')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Gleicher Name, oder ein Name enthält den Nachnamen des anderen ("Guth, Lena" ↔ "Lena Guth"). */
export function gleichePerson(a: string, b: string): boolean {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const tx = new Set(x.split(/[\s-]+/).filter((t) => t.length > 2));
  const ty = y.split(/[\s-]+/).filter((t) => t.length > 2);
  const gemeinsam = ty.filter((t) => tx.has(t)).length;
  return gemeinsam >= Math.min(2, tx.size, ty.length) && gemeinsam > 0;
}

export type AbgleichStatus = 'ok' | 'abweichung' | 'fehlt_dashboard' | 'fehlt_lohn';

export interface AbgleichZeile {
  mitarbeiter: string;
  jahr: number;
  monat: number;
  lohnGesamt: number | null;
  lohnBrutto: number | null;
  lohnSv: number | null;
  dashGesamt: number | null;
  dashBrutto: number | null;
  dashSv: number | null;
  delta: number;
  status: AbgleichStatus;
  personalId?: number;
}

export function lohnAbgleich(params: {
  lohn: LohnZeile[];
  personal: PersonalEintrag[];
  stamm: MitarbeiterStamm[];
  toleranz?: number;
}): AbgleichZeile[] {
  const tol = params.toleranz ?? 1;
  const jahreMonate = new Set(params.lohn.map((l) => `${l.jahr}-${l.monat}`));
  const genutzt = new Set<number>();
  const out: AbgleichZeile[] = params.lohn.map((l) => {
    const p = params.personal.find(
      (e) => !genutzt.has(e.id) && e.jahr === l.jahr && e.monat === l.monat && gleichePerson(e.mitarbeiter, l.mitarbeiter)
    );
    if (!p) {
      return {
        mitarbeiter: l.mitarbeiter,
        jahr: l.jahr,
        monat: l.monat,
        lohnGesamt: l.gesamt,
        lohnBrutto: l.brutto || null,
        lohnSv: l.sv || null,
        dashGesamt: null,
        dashBrutto: null,
        dashSv: null,
        delta: l.gesamt,
        status: 'fehlt_dashboard',
      };
    }
    genutzt.add(p.id);
    const split = splitPersonalToProfi([p], 0.18, params.stamm);
    const dashBrutto = addEuro(split.pos0812, split.pos0817);
    const delta = subEuro(l.gesamt, p.agKosten || 0);
    return {
      mitarbeiter: l.mitarbeiter,
      jahr: l.jahr,
      monat: l.monat,
      lohnGesamt: l.gesamt,
      lohnBrutto: l.brutto || null,
      lohnSv: l.sv || null,
      dashGesamt: p.agKosten || 0,
      dashBrutto,
      dashSv: split.pos0820,
      delta,
      status: Math.abs(delta) <= tol ? 'ok' : 'abweichung',
      personalId: p.id,
    };
  });
  // Dashboard-Einträge in den importierten Monaten, die in der Lohnliste fehlen
  params.personal
    .filter((p) => !genutzt.has(p.id) && jahreMonate.has(`${p.jahr}-${p.monat}`))
    .forEach((p) => {
      out.push({
        mitarbeiter: p.mitarbeiter,
        jahr: p.jahr,
        monat: p.monat,
        lohnGesamt: null,
        lohnBrutto: null,
        lohnSv: null,
        dashGesamt: p.agKosten || 0,
        dashBrutto: null,
        dashSv: null,
        delta: -(p.agKosten || 0),
        status: 'fehlt_lohn',
        personalId: p.id,
      });
    });
  return out.sort((a, b) => a.jahr - b.jahr || a.monat - b.monat || a.mitarbeiter.localeCompare(b.mitarbeiter));
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. ZA-Prüfprotokoll
// ─────────────────────────────────────────────────────────────────────────────

export type PruefStatus = 'ok' | 'hinweis' | 'fehler';

export interface PruefZeile {
  label: string;
  wert: number;
  vergleich?: number;
  vergleichLabel?: string;
}

export interface PruefSchritt {
  nr: number;
  titel: string;
  beschreibung: string;
  zeilen: PruefZeile[];
  status: PruefStatus;
  befund: string;
}

export interface ZaPruefung {
  za: Zahlungsanforderung;
  schritte: PruefSchritt[];
  gesamtStatus: PruefStatus;
  dashboardIst: ProfiPositionAmounts;
  basis: 'kumuliert' | 'zeitraum';
}

export function pruefeZa(params: {
  za: Zahlungsanforderung;
  zas: Zahlungsanforderung[];
  personal: PersonalEintrag[];
  rechnungen: Rechnungsbeleg[];
  stamm: MitarbeiterStamm[];
  mittelabrufe: Mittelabruf[];
  vorsteuerabzugsberechtigt: boolean;
  basis?: 'kumuliert' | 'zeitraum';
  /** Toleranz in Euro für den Abgleich mit den Dashboard-Daten */
  toleranz?: number;
}): ZaPruefung {
  const { za } = params;
  const basis = params.basis ?? 'kumuliert';
  const tol = params.toleranz ?? 1;
  const v = validateZaChain(params.zas)[za.id];
  // profi-online kumuliert ab Beginn des ersten Abrechnungszeitraums
  const abrechnungsbeginn = [...params.zas.map((z) => z.zeitraumVon).filter(Boolean)].sort()[0] || za.zeitraumVon;
  const von = basis === 'zeitraum' ? za.zeitraumVon : abrechnungsbeginn;
  const bis = za.stichtagIst || za.datum;
  const ym = (j: number, m: number) => `${j}-${String(m).padStart(2, '0')}`;
  const pers = params.personal.filter((p) => ym(p.jahr, p.monat) >= von.slice(0, 7) && ym(p.jahr, p.monat) <= bis.slice(0, 7));
  const rech = params.rechnungen.filter((r) => {
    const d = r.zahlungsdatum || r.rechnungsdatum;
    return !!d && d >= von && d <= bis;
  });
  const dash = istJePosition(pers, rech, params.stamm, params.vorsteuerabzugsberechtigt);
  const quote = Math.round((za.bundesanteilQuote || 0.9) * 10000) / 100;

  const s1Zeilen: PruefZeile[] = POSITIONEN.map((c) => ({
    label: c,
    wert: za.istJePosition[c] || 0,
    vergleich: dash[c],
    vergleichLabel: 'Dashboard',
  }));
  const s1Abw = s1Zeilen.filter((z) => Math.abs(subEuro(z.wert, z.vergleich || 0)) > tol);
  const sumIst = sumEuro(s1Zeilen.map((z) => z.wert));

  // Vorschau-Plausibilität: Vorschau sollte nicht weit über dem Zweimonats-Durchschnitt des Ist liegen
  const monateIst = Math.max(1, monatsDifferenz(abrechnungsbeginn, bis));
  const sumVorschau = sumEuro(POSITIONEN.map((c) => za.vorschauJePosition[c] || 0));
  const durchschnitt2M = roundEuro((sumIst / monateIst) * 2);
  const vorschauHoch = durchschnitt2M > 0 && sumVorschau > durchschnitt2M * 1.5;

  const zeile19Gespeichert = roundEuro(za.zeile19Anforderung || 0);
  const delta19 = subEuro(zeile19Gespeichert, v?.zeile19Computed ?? 0);
  const abruf = params.mittelabrufe.find((m) => m.zaId === za.id);

  const schritte: PruefSchritt[] = [
    {
      nr: 1,
      titel: 'Kumulierte Ist-Ausgaben je Kostenposition',
      beschreibung: `Spalte 3 der ZA bis Stichtag ${datumDE(bis)} gegen die im Dashboard erfassten Personal- und Sachbelege (${basis === 'kumuliert' ? `kumuliert ab ${datumDE(abrechnungsbeginn)}` : `nur ZA-Zeitraum ab ${datumDE(za.zeitraumVon)}`}).`,
      zeilen: [...s1Zeilen, { label: 'Summe Ist', wert: sumIst, vergleich: sumEuro(Object.values(dash)), vergleichLabel: 'Dashboard' }],
      status: s1Abw.length === 0 ? 'ok' : 'hinweis',
      befund:
        s1Abw.length === 0
          ? 'Ist je Position stimmt mit den Dashboard-Daten überein.'
          : `Abweichung bei ${s1Abw.map((z) => z.label).join(', ')}. Belege im Dashboard vervollständigen oder ZA-Werte prüfen.`,
    },
    {
      nr: 2,
      titel: 'Zweimonats-Vorschau',
      beschreibung: 'Spalte 5: voraussichtliche Ausgaben der nächsten zwei Monate.',
      zeilen: [
        ...POSITIONEN.map((c) => ({ label: c, wert: za.vorschauJePosition[c] || 0 })),
        { label: 'Summe Vorschau', wert: sumVorschau, vergleich: durchschnitt2M, vergleichLabel: 'Ø 2 Monate Ist' },
      ],
      status: vorschauHoch ? 'hinweis' : 'ok',
      befund: vorschauHoch
        ? 'Vorschau liegt mehr als 50 % über dem bisherigen Zweimonats-Durchschnitt. Bitte begründen (z. B. Vergabe fällig), sonst droht ein positiver Kassenbestand.'
        : 'Vorschau ist im Verhältnis zum bisherigen Mittelabfluss plausibel.',
    },
    {
      nr: 3,
      titel: `Bundesanteil ${quote.toLocaleString('de-DE')} %`,
      beschreibung: 'Zeile 15 (Ist × Quote) und Zeile 18 (Vorschau × Quote).',
      zeilen: [
        { label: 'Zeile 15: Ist × Quote', wert: v?.zeile15Ist90 ?? 0 },
        { label: 'Zeile 18: Vorschau × Quote', wert: v?.zeile18Vorschau90 ?? 0 },
      ],
      status: Math.abs(quote - 90) < 0.001 ? 'ok' : 'fehler',
      befund: Math.abs(quote - 90) < 0.001 ? 'Quote entspricht dem Bescheid (90 % Bund).' : 'Quote weicht vom Bescheid (90 %) ab.',
    },
    {
      nr: 4,
      titel: 'Abzug erhaltener Bundesmittel → Zeile 19',
      beschreibung: 'Zeile 14 (bisher anzurechnen), Zeile 16 (Kassenbestand), Zeile 17 (zusätzlich zu verrechnen).',
      zeilen: [
        { label: 'Spalte 2: bisher geplant', wert: v?.actualSpalte2 ?? 0, vergleich: v?.expectedSpalte2, vergleichLabel: 'Vor-ZA Sp. 3 + 5' },
        { label: 'Zeile 14: bisher anzurechnen', wert: v?.zeile14Expected ?? 0 },
        { label: 'Zeile 16: Kassenbestand', wert: v?.zeile16Kassenbestand ?? 0 },
        { label: 'Zeile 17: zusätzlich zu verrechnen', wert: v?.zeile17Zusatz ?? 0 },
        { label: 'Zeile 19: Anforderung', wert: zeile19Gespeichert, vergleich: v?.zeile19Computed, vergleichLabel: 'nachgerechnet' },
      ],
      status: !v?.isChainValid || Math.abs(delta19) > 0.05 ? 'fehler' : v?.hasPositiveKassenbestand ? 'hinweis' : 'ok',
      befund: !v?.isChainValid
        ? 'Spalte 2 passt nicht zur Vor-ZA (Spalte 3 + Spalte 5). Kette prüfen.'
        : Math.abs(delta19) > 0.05
        ? `Zeile 19 weicht um ${euroDE(delta19)} von der Nachrechnung ab.`
        : v?.hasPositiveKassenbestand
        ? `Rechnung stimmt. Positiver Kassenbestand: Mittel bis ${datumDE(v.twoMonthDeadline)} verwenden (2-Monats-Frist).`
        : 'Rechnung stimmt; kein positiver Kassenbestand.',
    },
    {
      nr: 5,
      titel: 'Belege und Mittelabruf',
      beschreibung: 'Formale Vollständigkeit der Zahlungsanforderung.',
      zeilen: [
        { label: 'Belege vollständig', wert: za.belegVollstaendig ? 1 : 0 },
        { label: 'Mittelabruf eingegangen', wert: abruf?.eingegangen ?? 0, vergleich: abruf?.beantragt, vergleichLabel: 'beantragt' },
      ],
      status: !za.belegVollstaendig ? 'fehler' : za.manuelleKorrektur ? 'hinweis' : 'ok',
      befund: !za.belegVollstaendig
        ? 'Belegliste als unvollständig markiert.'
        : za.manuelleKorrektur
        ? 'Manuelle Korrektur vermerkt: Begründung in der Akte ablegen.'
        : 'Belege vollständig, keine manuelle Korrektur.',
    },
  ];
  const gesamtStatus: PruefStatus = schritte.some((s) => s.status === 'fehler')
    ? 'fehler'
    : schritte.some((s) => s.status === 'hinweis')
    ? 'hinweis'
    : 'ok';
  return { za, schritte, gesamtStatus, dashboardIst: dash, basis };
}

function monatsDifferenz(von: string, bis: string): number {
  const [y1, m1] = von.split('-').map(Number);
  const [y2, m2] = bis.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}

const STATUS_TEXT: Record<PruefStatus, string> = { ok: 'in Ordnung', hinweis: 'Hinweis', fehler: 'Fehler' };

export function zaPruefvermerkHtml(p: ZaPruefung, fkz: string, pruefer: string, heuteISO: string): string {
  const fmt = (z: PruefZeile, nr: number) =>
    nr === 5 && z.label === 'Belege vollständig' ? (z.wert ? 'ja' : 'nein') : euroDE(z.wert);
  return `
  <p class="muted">STARK · FKZ ${esc(fkz)} · Prüfvermerk vom ${datumDE(heuteISO)}</p>
  <h1>Prüfvermerk Zahlungsanforderung</h1>
  <p><b>${esc(p.za.bezeichnung)}</b>${p.za.kennung ? ` (Kennung ${esc(p.za.kennung)})` : ''}<br>
  ZA-Datum ${datumDE(p.za.datum)} · Zeitraum ${datumDE(p.za.zeitraumVon)} – ${datumDE(p.za.zeitraumBis)} · Stichtag Ist ${datumDE(p.za.stichtagIst)} · Status ${esc(p.za.status)}</p>
  <p>Gesamtergebnis: <b>${STATUS_TEXT[p.gesamtStatus]}</b></p>
  ${p.schritte
    .map(
      (s) => `
    <h2>${s.nr}. ${esc(s.titel)} – ${STATUS_TEXT[s.status]}</h2>
    <p class="muted">${esc(s.beschreibung)}</p>
    <table><tr><th>Position</th><th class="num">Wert</th><th class="num">Vergleich</th><th class="num">Differenz</th></tr>
    ${s.zeilen
      .map(
        (z) =>
          `<tr><td>${esc(z.label)}</td><td class="num">${fmt(z, s.nr)}</td><td class="num">${
            z.vergleich !== undefined ? `${euroDE(z.vergleich)}<div class="muted">${esc(z.vergleichLabel)}</div>` : '–'
          }</td><td class="num">${z.vergleich !== undefined ? euroDE(subEuro(z.wert, z.vergleich)) : '–'}</td></tr>`
      )
      .join('')}</table>
    <p>Befund: ${esc(s.befund)}</p>`
    )
    .join('')}
  <table class="sig"><tr><td>Geprüft: ${esc(pruefer || 'Name')} , Datum</td><td style="width:10%;border:none"></td><td>Freigabe Projektleitung</td></tr></table>`;
}
