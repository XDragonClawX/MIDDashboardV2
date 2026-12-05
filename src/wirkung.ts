/**
 * Wirkungs-Kennzahlen für den STARK-Verwendungsnachweis: Was hat das Projekt
 * in der Region bewirkt? Strukturdaten kommen aus Use Cases, Partnern,
 * Vergaben und Ökoprofit; quantitative Wirkungen (CO₂, Ressourcen,
 * Arbeitsplätze, Investitionen) werden je Use Case manuell erfasst.
 */
import type { OekoprofitCheckup, Partner, UseCase, Vergabe } from './types';
import { sumEuro } from './utils';

export const WIRKUNG_STORAGE_KEY = 'midlight_wirkung';

export interface WirkungEintrag {
  /** CO₂-Einsparung in Tonnen pro Jahr */
  co2: number;
  /** eingesparte bzw. im Kreislauf gehaltene Ressourcen in Tonnen pro Jahr */
  ressourcen: number;
  /** gesicherte oder neu geschaffene Arbeitsplätze */
  arbeitsplaetze: number;
  /** ausgelöste Folgeinvestitionen in Euro */
  investition: number;
  /** Quelle bzw. Annahme der Werte (Prüfpfad) */
  quelle: string;
}

export type WirkungDaten = Record<number, WirkungEintrag>;

export const LEERE_WIRKUNG: WirkungEintrag = { co2: 0, ressourcen: 0, arbeitsplaetze: 0, investition: 0, quelle: '' };

export const REIFEGRADE = ['Idee', 'Konzept', 'Prototyp', 'Pilotbetrieb', 'Produktiv', 'Skalierung'];

export interface WirkungsKennzahlen {
  useCasesGesamt: number;
  pilotprojekte: number; // ab Pilotbetrieb
  unternehmen: number;
  startups: number;
  partnerAktiv: number;
  boosterVergeben: number;
  boosterVolumen: number;
  oekoprofitCheckups: number;
  oekoprofitAbgeschlossen: number;
  nachReifegrad: { reifegrad: string; anzahl: number }[];
  nachBranche: { branche: string; anzahl: number }[];
  co2: number;
  ressourcen: number;
  arbeitsplaetze: number;
  investition: number;
  useCasesMitWirkung: number;
}

const PILOT_AB = REIFEGRADE.indexOf('Pilotbetrieb');

export function computeWirkung(params: {
  usecases: UseCase[];
  partners: Partner[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  wirkung: WirkungDaten;
}): WirkungsKennzahlen {
  const { usecases, partners, vergaben, oekoprofitCheckups, wirkung } = params;
  const norm = (s: string | undefined) => (s || '').trim().toLowerCase();

  const unternehmen = new Set(usecases.map((u) => norm(u.unternehmen)).filter(Boolean));
  const startups = new Set(usecases.map((u) => norm(u.startupPartner)).filter(Boolean));

  const zaehle = (werte: string[]) => {
    const m = new Map<string, number>();
    werte.forEach((w) => m.set(w, (m.get(w) || 0) + 1));
    return m;
  };
  const reife = zaehle(usecases.map((u) => u.reifegrad || 'Idee'));
  const branchen = zaehle(usecases.map((u) => u.branche || 'Übergreifend'));

  const booster = vergaben.filter((v) => /booster/i.test(v.titel) && ['Zuschlag', 'abgeschlossen'].includes(v.status));

  const ids = new Set(usecases.map((u) => u.id));
  const eintraege = Object.entries(wirkung)
    .filter(([id]) => ids.has(Number(id)))
    .map(([, w]) => w);
  const mitWerten = eintraege.filter((w) => w.co2 || w.ressourcen || w.arbeitsplaetze || w.investition);

  return {
    useCasesGesamt: usecases.length,
    pilotprojekte: usecases.filter((u) => REIFEGRADE.indexOf(u.reifegrad) >= PILOT_AB).length,
    unternehmen: unternehmen.size,
    startups: startups.size,
    partnerAktiv: partners.filter((p) => ['aktiv', 'Pilot läuft'].includes(p.status)).length,
    boosterVergeben: booster.length,
    boosterVolumen: sumEuro(booster.map((v) => v.auftragswert || 0)),
    oekoprofitCheckups: oekoprofitCheckups.length,
    oekoprofitAbgeschlossen: oekoprofitCheckups.filter((c) => c.status === 'Abgeschlossen').length,
    nachReifegrad: REIFEGRADE.map((r) => ({ reifegrad: r, anzahl: reife.get(r) || 0 })),
    nachBranche: [...branchen.entries()].map(([branche, anzahl]) => ({ branche, anzahl })).sort((a, b) => b.anzahl - a.anzahl),
    co2: eintraege.reduce((s, w) => s + (w.co2 || 0), 0),
    ressourcen: eintraege.reduce((s, w) => s + (w.ressourcen || 0), 0),
    arbeitsplaetze: eintraege.reduce((s, w) => s + (w.arbeitsplaetze || 0), 0),
    investition: sumEuro(eintraege.map((w) => w.investition || 0)),
    useCasesMitWirkung: mitWerten.length,
  };
}

/** Eingaben säubern: negative oder ungültige Zahlen werden 0. */
export function sanitizeWirkung(raw: unknown): WirkungDaten {
  if (!raw || typeof raw !== 'object') return {};
  const out: WirkungDaten = {};
  Object.entries(raw as Record<string, Partial<WirkungEintrag>>).forEach(([id, w]) => {
    if (!w || typeof w !== 'object' || !Number.isFinite(Number(id))) return;
    const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
    out[Number(id)] = {
      co2: num(w.co2),
      ressourcen: num(w.ressourcen),
      arbeitsplaetze: Math.round(num(w.arbeitsplaetze)),
      investition: num(w.investition),
      quelle: typeof w.quelle === 'string' ? w.quelle.slice(0, 300) : '',
    };
  });
  return out;
}
