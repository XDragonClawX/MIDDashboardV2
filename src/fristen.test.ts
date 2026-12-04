import { describe, it, expect } from 'vitest';
import { collectFristen, fristLage, tageBis, buildIcs, buildDigest, Frist } from './fristen';
import type { OekoprofitCheckup, Task, UseCase, Vergabe } from './types';

const vergabe = (over: Partial<Vergabe>): Vergabe => ({
  id: 1,
  titel: 'Beratung',
  auftragnehmer: 'Muster GmbH',
  vergabeart: 'freihändige Vergabe',
  auftragswert: 10000,
  ausschreibungsDatum: null,
  abgabeFrist: null,
  zuschlagsDatum: null,
  vertragsende: null,
  arbeitspaket: null,
  bafaFreigabe: true,
  status: 'Angebotsphase',
  notizen: '',
  ...over,
});

const leer = { zas: [], vergaben: [], oekoprofitCheckups: [], tasks: [], usecases: [], kassenschlussJahre: [], heuteISO: '2026-06-10' };

describe('collectFristen', () => {
  it('legt den Kassenschluss am 15.11. je Förderjahr an', () => {
    const f = collectFristen({ ...leer, kassenschlussJahre: [2026, 2027] });
    expect(f.map((x) => x.datum)).toEqual(['2026-11-15', '2027-11-15']);
    expect(f.every((x) => x.kategorie === 'Kassenschluss')).toBe(true);
  });

  it('wertet einen vergangenen Kassenschluss als vorbei, nicht als überfällig', () => {
    const f = collectFristen({ ...leer, kassenschlussJahre: [2025, 2026] });
    expect(f.map((x) => x.erledigt)).toEqual([true, false]);
  });

  it('markiert die Angebotsfrist als erledigt, sobald die Vergabe in der Prüfung ist', () => {
    const offen = collectFristen({ ...leer, vergaben: [vergabe({ abgabeFrist: '2026-03-01' })] });
    const geprueft = collectFristen({ ...leer, vergaben: [vergabe({ abgabeFrist: '2026-03-01', status: 'Prüfung' })] });
    expect(offen[0].erledigt).toBe(false);
    expect(geprueft[0].erledigt).toBe(true);
  });

  it('berechnet Ökoprofit-Fristen: 5 Werktage nach T1, 4 Wochen nach T3', () => {
    const c = {
      id: 7,
      startupName: 'Start',
      berater: 'B',
      branche: 'Textil',
      verguetungBrutto: 5000,
      termin1Datum: '2026-01-09', // Freitag
      protokoll1Abgegeben: false,
      protokoll2Abgegeben: false,
      termin3Datum: '2026-02-02',
      abschlussReportingAbgegeben: true,
      abschlag1Freigegeben: false,
      abschlag2Freigegeben: false,
      schlusszahlungFreigegeben: false,
      status: 'In Beratung',
    } as OekoprofitCheckup;
    const f = collectFristen({ ...leer, oekoprofitCheckups: [c] });
    expect(f.find((x) => x.id === 'oeko-7-1')?.datum).toBe('2026-01-16');
    expect(f.find((x) => x.id === 'oeko-7-3')).toMatchObject({ datum: '2026-03-02', erledigt: true });
    expect(f.find((x) => x.id === 'oeko-7-2')).toBeUndefined();
  });

  it('übernimmt Aufgaben und Use Cases und sortiert nach Datum', () => {
    const t = { id: 1, title: 'B', description: '', dueDate: '2026-05-02', status: 'erledigt', priority: 'hoch', createdAt: '' } as Task;
    const u = { id: 2, titel: 'A', unternehmen: 'X', reifegrad: 'Idee', batch: 'Batch 1', deadline: '2026-05-01', status: 'aktiv' } as UseCase;
    const f = collectFristen({ ...leer, tasks: [t], usecases: [u] });
    expect(f.map((x) => x.id)).toEqual(['usecase-2', 'task-1']);
    expect(f[1].erledigt).toBe(true);
  });
});

describe('Lage und Abstand', () => {
  const f = (datum: string, erledigt = false): Frist => ({ id: datum, datum, titel: 't', detail: '', kategorie: 'Aufgabe', erledigt, targetPage: 'aufgaben' });
  it('zählt Tage kalendarisch, auch über Monatsgrenzen', () => {
    expect(tageBis('2026-03-01', '2026-02-27')).toBe(2);
    expect(tageBis('2026-02-26', '2026-02-27')).toBe(-1);
  });
  it('ordnet Fristen den Zeitfenstern zu', () => {
    const h = '2026-06-10';
    expect(fristLage(f('2026-06-09'), h)).toBe('ueberfaellig');
    expect(fristLage(f('2026-06-10'), h)).toBe('heute');
    expect(fristLage(f('2026-06-17'), h)).toBe('woche');
    expect(fristLage(f('2026-07-10'), h)).toBe('monat');
    expect(fristLage(f('2026-07-11'), h)).toBe('spaeter');
    expect(fristLage(f('2026-06-01', true), h)).toBe('erledigt');
  });
});

describe('buildIcs', () => {
  const fristen: Frist[] = [
    { id: 'a', datum: '2026-11-15', titel: 'Kassenschluss 2026', detail: 'Mittel; übertragen, prüfen', kategorie: 'Kassenschluss', erledigt: false, targetPage: 'budget' },
    { id: 'b', datum: '2026-01-01', titel: 'Erledigt', detail: '', kategorie: 'Aufgabe', erledigt: true, targetPage: 'aufgaben' },
  ];
  const ics = buildIcs(fristen, new Date('2026-12-04T10:00:00Z'));
  it('erzeugt ganztägige Termine mit Erinnerung und lässt erledigte weg', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261115');
    expect(ics).toContain('DTEND;VALUE=DATE:20261116');
    expect(ics).toContain('TRIGGER:-P3D');
    expect(ics).not.toContain('Erledigt');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });
  it('maskiert Sonderzeichen und nutzt CRLF', () => {
    expect(ics).toContain('Mittel\\; übertragen\\, prüfen');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
  it('faltet lange Zeilen auf höchstens 75 Oktette', () => {
    const lang = buildIcs([{ ...fristen[0], titel: 'Ä'.repeat(80) }]);
    const enc = new TextEncoder();
    expect(lang.split('\r\n').every((l) => enc.encode(l).length <= 75)).toBe(true);
  });
});

describe('buildDigest', () => {
  it('listet Überfälliges und die nächsten 14 Tage', () => {
    const f = (id: string, datum: string): Frist => ({ id, datum, titel: id, detail: '', kategorie: 'Aufgabe', erledigt: false, targetPage: 'aufgaben' });
    const d = buildDigest([f('alt', '2026-06-01'), f('bald', '2026-06-12'), f('fern', '2026-08-01')], '2026-06-10');
    expect(d).toContain('Überfällig (1)');
    expect(d).toContain('seit 9 Tagen überfällig');
    expect(d).toContain('in 2 Tagen');
    expect(d).not.toContain('fern');
  });
});
