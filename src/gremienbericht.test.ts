import { describe, it, expect } from 'vitest';
import { buildGremienberichtHtml, computeBerichtDaten, BerichtEingabe } from './gremienbericht';
import { computeWirkung } from './wirkung';
import type { Rechnungsbeleg, Task, UseCase } from './types';

const basis = (over: Partial<BerichtEingabe> = {}): BerichtEingabe => ({
  heuteISO: '2026-06-10',
  fkz: '46SK0267X',
  vergaben: [],
  usecases: [],
  tasks: [
    { id: 1, title: 'A', status: 'offen', dueDate: '2026-06-01' } as Task,
    { id: 2, title: 'B', status: 'erledigt', dueDate: null } as Task,
  ],
  meilensteine: [{ id: 1, titel: 'Zwischennachweis <2026>', datum: '2026-09-30', budget: 0, erledigt: false }],
  rechnungen: [
    { id: 1, useCaseId: 3 } as Rechnungsbeleg,
    { id: 2, uebergebenAm: '2026-06-01' } as Rechnungsbeleg,
  ],
  fristen: [],
  gobdIntakt: true,
  wirkung: computeWirkung({ usecases: [], partners: [], vergaben: [], oekoprofitCheckups: [], wirkung: {} }),
  datenschutz: false,
  ...over,
});

describe('Gremienbericht (Light)', () => {
  it('zählt Aufgaben, Meilensteine und den Stand der Rechnungsablage', () => {
    const d = computeBerichtDaten(basis());
    expect(d.aufgabenOffen).toBe(1);
    expect(d.aufgabenUeberfaellig).toBe(1);
    expect(d.meilensteineGesamt).toBe(1);
    expect(d.belegeGesamt).toBe(2);
    expect(d.belegeOhneZuordnung).toBe(1);
    expect(d.belegeNichtUebergeben).toBe(1);
  });

  it('erzeugt zwei Druckseiten ohne Finanzkennzahlen und maskiert HTML', () => {
    const html = buildGremienberichtHtml(basis());
    expect(html.match(/<section class="page">/g)).toHaveLength(2);
    expect(html).toContain('Zwischennachweis &lt;2026&gt;');
    expect(html).not.toContain('Mittelabrufe</h2>');
    expect(html).not.toContain('Bundesmittel');
  });

  it('lässt Unternehmensnamen kritischer Use Cases bei Datenschutz weg', () => {
    const uc = { id: 1, titel: 'Pilot', unternehmen: 'Geheim GmbH', status: 'kritisch' } as UseCase;
    expect(buildGremienberichtHtml(basis({ usecases: [uc] }))).toContain('Geheim GmbH');
    expect(buildGremienberichtHtml(basis({ usecases: [uc], datenschutz: true }))).not.toContain('Geheim GmbH');
  });
});
