import { describe, it, expect } from 'vitest';
import { computeWirkung, sanitizeWirkung } from './wirkung';
import type { Partner, UseCase, Vergabe } from './types';

const uc = (id: number, over: Partial<UseCase>) => ({ id, titel: `UC${id}`, unternehmen: 'A', reifegrad: 'Idee', branche: 'Textil', ...over }) as UseCase;

describe('computeWirkung', () => {
  const usecases = [
    uc(1, { unternehmen: 'Firma A', startupPartner: 'Start X', reifegrad: 'Pilotbetrieb' }),
    uc(2, { unternehmen: 'firma a ', startupPartner: 'Start Y', reifegrad: 'Konzept', branche: 'Papier' }),
    uc(3, { unternehmen: 'Firma B', reifegrad: 'Skalierung' }),
  ];
  const vergaben = [
    { id: 1, titel: 'Transformations-Booster 1', status: 'Zuschlag', auftragswert: 37000 },
    { id: 2, titel: 'Transformations-Booster 2', status: 'Angebotsphase', auftragswert: 37000 },
    { id: 3, titel: 'Juristische Beratung', status: 'abgeschlossen', auftragswert: 15000 },
  ] as Vergabe[];
  const partners = [{ status: 'aktiv' }, { status: 'Pilot läuft' }, { status: 'in Kontakt' }] as Partner[];

  const k = computeWirkung({
    usecases,
    partners,
    vergaben,
    oekoprofitCheckups: [],
    wirkung: {
      1: { co2: 120, ressourcen: 40, arbeitsplaetze: 3, investition: 250000, quelle: 'Steckbrief' },
      99: { co2: 999, ressourcen: 0, arbeitsplaetze: 0, investition: 0, quelle: '' }, // gelöschter Use Case
    },
  });

  it('zählt Unternehmen ohne Dubletten (Groß-/Kleinschreibung, Leerzeichen)', () => {
    expect(k.unternehmen).toBe(2);
    expect(k.startups).toBe(2);
  });
  it('zählt Pilotprojekte ab Reifegrad Pilotbetrieb', () => {
    expect(k.pilotprojekte).toBe(2);
    expect(k.nachReifegrad.find((r) => r.reifegrad === 'Konzept')?.anzahl).toBe(1);
  });
  it('zählt nur bezuschlagte Booster', () => {
    expect(k.boosterVergeben).toBe(1);
    expect(k.boosterVolumen).toBe(37000);
  });
  it('summiert erfasste Wirkungen nur für vorhandene Use Cases', () => {
    expect(k.co2).toBe(120);
    expect(k.arbeitsplaetze).toBe(3);
    expect(k.useCasesMitWirkung).toBe(1);
    expect(k.partnerAktiv).toBe(2);
  });
});

describe('sanitizeWirkung', () => {
  it('ersetzt ungültige und negative Werte durch 0', () => {
    const s = sanitizeWirkung({ 5: { co2: -3, ressourcen: 'abc', arbeitsplaetze: 2.6, investition: 1000, quelle: 42 } });
    expect(s[5]).toEqual({ co2: 0, ressourcen: 0, arbeitsplaetze: 3, investition: 1000, quelle: '' });
    expect(sanitizeWirkung(null)).toEqual({});
  });
});
