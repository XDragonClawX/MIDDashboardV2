import { describe, it, expect } from 'vitest';
import { AZA_PLAN_VERSIONS } from './data';
import { buildGremienberichtHtml, computeBerichtDaten, BerichtEingabe } from './gremienbericht';
import { computeWirkung } from './wirkung';
import type { PersonalEintrag, Rechnungsbeleg, UseCase } from './types';

const basis = (over: Partial<BerichtEingabe> = {}): BerichtEingabe => ({
  heuteISO: '2026-06-10',
  planstandLabel: 'Änderung 12/2025',
  fkz: '46SK0267X',
  plan: AZA_PLAN_VERSIONS.aenderung_2025_12_personal,
  personal: [{ foerderjahr: 2026, jahr: 2026, monat: 1, foerderfaehig: 5000 } as PersonalEintrag],
  rechnungen: [
    { foerderjahr: 2026, rechnungsdatum: '2026-02-03', betragNetto: 1000, betragBrutto: 1190, foerderfaehig: true } as Rechnungsbeleg,
  ],
  mittelabrufe: [],
  vergaben: [],
  usecases: [],
  vorsteuerabzugsberechtigt: false,
  fristen: [],
  compliance: { score: 86, quests: [{ title: 'Frist <prüfen>', detail: 'Zeile 16' }] },
  gobdIntakt: true,
  wirkung: computeWirkung({ usecases: [], partners: [], vergaben: [], oekoprofitCheckups: [], wirkung: {} }),
  datenschutz: false,
  ...over,
});

describe('Gremienbericht', () => {
  it('summiert Ist je Förderjahr und kumuliert den Monatsverlauf', () => {
    const d = computeBerichtDaten(basis());
    const j26 = d.jahre.find((j) => j.label === '2026')!;
    expect(j26.ist).toBeGreaterThan(5000);
    expect(d.verlauf).toHaveLength(2);
    expect(d.verlauf[1]).toBe(d.istGesamt);
  });

  it('erzeugt zwei Druckseiten und maskiert HTML in Freitexten', () => {
    const html = buildGremienberichtHtml(basis());
    expect(html.match(/<section class="page">/g)).toHaveLength(2);
    expect(html).toContain('Frist &lt;prüfen&gt;');
    expect(html).not.toContain('<prüfen>');
  });

  it('lässt Unternehmensnamen kritischer Use Cases bei Datenschutz weg', () => {
    const uc = { id: 1, titel: 'Pilot', unternehmen: 'Geheim GmbH', status: 'kritisch' } as UseCase;
    expect(buildGremienberichtHtml(basis({ usecases: [uc] }))).toContain('Geheim GmbH');
    expect(buildGremienberichtHtml(basis({ usecases: [uc], datenschutz: true }))).not.toContain('Geheim GmbH');
  });
});
