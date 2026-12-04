import { describe, it, expect } from 'vitest';
import { AZA_PLAN_VERSIONS } from './data';
import { vergleicheZeilen, vergleicheJahre, planZeilen } from './szenario';

const v1 = AZA_PLAN_VERSIONS.aenderung_2025_12_personal;
const v2 = AZA_PLAN_VERSIONS.aenderung_2026_11_uebertrag;

describe('Szenario-Vergleich', () => {
  it('liest alle Planzeilen eines Planstands', () => {
    const z = planZeilen(v1);
    expect(z.length).toBe(v1.personal.length + v1.auftraege.length + 4);
    expect(z.find((x) => x.pos === 'Transformations-Booster 4')?.werte['2026']).toBe(37000);
  });

  it('findet nur die verschobenen Zeilen (Übertrag 2026 → 2027)', () => {
    const z = vergleicheZeilen(v1, v2);
    expect(z.map((x) => x.pos).sort()).toEqual(
      ['Marketing & Öffentlichkeitsarbeit', 'Transformations-Booster 4', 'Veranstaltungen', 'Ökoprofit-Checkup'].sort()
    );
    const booster = z.find((x) => x.pos === 'Transformations-Booster 4')!;
    expect(booster.delta['2026']).toBe(-37000);
    expect(booster.delta['2027']).toBe(37000);
    expect(booster.deltaSumme).toBe(0);
  });

  it('vergleicht Jahressummen und Rest gegen das Ist', () => {
    const j = vergleicheJahre(v1, v2, { '2026': 100000 });
    const y26 = j.find((x) => x.key === '2026')!;
    expect(y26.delta).toBe(-70000);
    expect(y26.restA - y26.restB).toBe(70000);
    const summeDelta = j.reduce((s, x) => s + x.delta, 0);
    expect(Math.abs(summeDelta)).toBeLessThan(0.01); // Übertrag ist kostenneutral
  });

  it('meldet keine Änderungen beim Vergleich eines Plans mit sich selbst', () => {
    expect(vergleicheZeilen(v2, v2)).toEqual([]);
  });
});
