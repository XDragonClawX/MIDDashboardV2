import { describe, it, expect } from 'vitest';
import { AZA_PLAN_VERSIONS, SEED_MITARBEITER_STAMM, SEED_PERSONAL, SEED_USECASES, SEED_VERGABEN, SEED_ZAHLUNGSANFORDERUNGEN } from './data';
import { achsenPosition, budgetJeQuartal, buildGantt, buildSachbericht, leerstandBegruendung, projektMonate, sachberichtHtml, stellenbesetzung } from './steuerung';
import { computeWirkung } from './wirkung';

const plan = AZA_PLAN_VERSIONS.aenderung_2025_12_personal;

describe('Stellenbesetzung', () => {
  it('hat 48 Projektmonate', () => {
    const m = projektMonate();
    expect(m).toHaveLength(48);
    expect(m[0].iso).toBe('2025-04');
    expect(m[47].iso).toBe('2029-03');
  });
  it('ordnet Personal über den Stamm zu und erkennt die unbesetzte Vergabe-Stelle', () => {
    const e = stellenbesetzung({ plan, personal: SEED_PERSONAL, stamm: SEED_MITARBEITER_STAMM, sollVzae: {}, heuteISO: '2026-01-15' });
    const pl = e.zeilen.find((z) => z.pos.startsWith('Innovations'))!;
    const vg = e.zeilen.find((z) => z.pos.startsWith('Vergabe'))!;
    const shk = e.zeilen.find((z) => z.pos.includes('Hilfskraft'))!;
    expect(pl.mitarbeiter).toEqual(['von Styp-Rekowski']);
    expect(pl.ersterIstMonat).toBe('2025-07');
    expect(shk.mitarbeiter).toEqual(['Lea Fischöder']);
    expect(shk.sollVzae).toBe(0.5);
    expect(vg.istBisher).toBe(0);
    expect(vg.minderausgabe).toBeCloseTo(10406.62, 1);
    expect(e.nichtZugeordnet).toEqual([]);
    expect(leerstandBegruendung(e)).toContain('bisher nicht besetzt');
  });
});

describe('Meilensteinplan', () => {
  const g = buildGantt({
    plan, usecases: SEED_USECASES, vergaben: SEED_VERGABEN, oekoprofitCheckups: [], zas: SEED_ZAHLUNGSANFORDERUNGEN,
    meilensteine: [{ id: 1, titel: 'Zwischennachweis 2026', datum: '2027-04-30', budget: 0, erledigt: false }], heuteISO: '2026-12-04',
  });
  it('enthält Booster laut Plan, ZAs und eigene Meilensteine', () => {
    expect(g.filter((e) => e.gruppe === 'Transformations-Booster')).toHaveLength(12);
    expect(g.filter((e) => e.id.startsWith('za-'))).toHaveLength(3);
    expect(g.find((e) => e.id === 'ms-1')!.meilenstein).toBe(true);
    expect(g.every((e) => e.bis >= e.von)).toBe(true);
  });
  it('markiert nicht vergebene Booster vergangener Jahre als kritisch nicht vor Jahresende', () => {
    expect(g.find((e) => e.id === 'booster-Transformations-Booster 1-2026')!.status).not.toBe('kritisch');
    expect(achsenPosition('2025-04-01')).toBe(0);
    expect(achsenPosition('2030-01-01')).toBe(100);
    expect(budgetJeQuartal(g).length).toBeGreaterThan(0);
  });
});

describe('Sachbericht', () => {
  it('erzeugt acht Abschnitte, den Finanzteil als Platzhalter für das Finanzteam', () => {
    const a = buildSachbericht({
      typ: 'zwischen', jahr: 2026, heuteISO: '2026-12-04', fkz: '46SK0267X', usecases: SEED_USECASES, partners: [], vergaben: [],
      oekoprofitCheckups: [], wirkung: computeWirkung({ usecases: SEED_USECASES, partners: [], vergaben: [], oekoprofitCheckups: [], wirkung: {} }),
      plan: 400000, ist: 100000, abrufeEingegangen: 50000, abweichungen: ['0831 über Ansatz'], leerstandText: '',
    });
    expect(a).toHaveLength(8);
    expect(a[2].text).toContain('Standort-Mehrwert');
    expect(a[6].text).toContain('Finanzteam');
    expect(a[6].text).not.toContain('25 %');
    const html = sachberichtHtml('Sachbericht <2026>', a);
    expect(html).toContain('&lt;2026&gt;');
  });
});
