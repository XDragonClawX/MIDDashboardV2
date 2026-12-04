/**
 * Szenario-Vergleich zweier AZA-Planstände: welche Planzeilen sich je Jahr
 * verschieben und was das für den Rest je Förderjahr bedeutet.
 */
import type { AzaPlanType } from './data';
import { sumEuro, subEuro } from './utils';

export const PLAN_JAHRE = [
  { key: 'gesamt25', label: '2025' },
  { key: '2026', label: '2026' },
  { key: '2027', label: '2027' },
  { key: '2028', label: '2028' },
  { key: 'mrz29', label: '2029' },
] as const;

export type PlanJahrKey = (typeof PLAN_JAHRE)[number]['key'];

export interface PlanZeile {
  pos: string;
  kat: string;
  werte: Record<PlanJahrKey, number>;
}

export interface ZeilenVergleich {
  pos: string;
  kat: string;
  a: Record<PlanJahrKey, number>;
  b: Record<PlanJahrKey, number>;
  delta: Record<PlanJahrKey, number>;
  deltaSumme: number;
}

export interface JahresVergleich {
  key: PlanJahrKey;
  label: string;
  planA: number;
  planB: number;
  delta: number;
  ist: number;
  restA: number;
  restB: number;
}

type Line = { pos: string; kat: string } & Partial<Record<PlanJahrKey, number>>;

export function planZeilen(plan: AzaPlanType): PlanZeile[] {
  const lines: Line[] = [
    ...(plan.personal as Line[]),
    plan.overhead as Line,
    ...(plan.auftraege as Line[]),
    plan.miete as Line,
    plan.gegenst as Line,
    plan.reisen as Line,
  ];
  return lines.map((l) => ({
    pos: l.pos,
    kat: l.kat,
    werte: Object.fromEntries(PLAN_JAHRE.map((y) => [y.key, l[y.key] || 0])) as Record<PlanJahrKey, number>,
  }));
}

/** Zeilen, die sich zwischen A und B unterscheiden (auf den Cent genau). */
export function vergleicheZeilen(a: AzaPlanType, b: AzaPlanType): ZeilenVergleich[] {
  const za = planZeilen(a);
  const zb = new Map(planZeilen(b).map((z) => [z.pos, z]));
  const leer = Object.fromEntries(PLAN_JAHRE.map((y) => [y.key, 0])) as Record<PlanJahrKey, number>;
  const posAlle = [...new Set([...za.map((z) => z.pos), ...zb.keys()])];
  const mapA = new Map(za.map((z) => [z.pos, z]));
  return posAlle
    .map((pos) => {
      const ra = mapA.get(pos);
      const rb = zb.get(pos);
      const av = ra?.werte ?? leer;
      const bv = rb?.werte ?? leer;
      const delta = Object.fromEntries(PLAN_JAHRE.map((y) => [y.key, subEuro(bv[y.key], av[y.key])])) as Record<PlanJahrKey, number>;
      return {
        pos,
        kat: ra?.kat ?? rb?.kat ?? '',
        a: av,
        b: bv,
        delta,
        deltaSumme: sumEuro(Object.values(delta)),
      };
    })
    .filter((z) => PLAN_JAHRE.some((y) => Math.abs(z.delta[y.key]) >= 0.01));
}

export function vergleicheJahre(
  a: AzaPlanType,
  b: AzaPlanType,
  istJeJahr: Partial<Record<PlanJahrKey, number>>
): JahresVergleich[] {
  const fa = a.foerder as Record<string, { gesamt: number }>;
  const fb = b.foerder as Record<string, { gesamt: number }>;
  return PLAN_JAHRE.map((y) => {
    const planA = fa[y.key]?.gesamt || 0;
    const planB = fb[y.key]?.gesamt || 0;
    const ist = istJeJahr[y.key] || 0;
    return {
      key: y.key,
      label: y.label,
      planA,
      planB,
      delta: subEuro(planB, planA),
      ist,
      restA: subEuro(planA, ist),
      restB: subEuro(planB, ist),
    };
  });
}
