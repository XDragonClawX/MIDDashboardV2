import { describe, expect, it } from 'vitest';
import type { Task } from './types';
import { aufgabenAbzeichen, levelAus, levelSchwelle, punkteFuer, spielstand, stempeln, stempleAlle, werktage } from './aufgabenSpiel';

const task = (p: Partial<Task>): Task =>
  ({ id: 1, title: 'x', description: '', dueDate: null, status: 'offen', priority: 'mittel', createdAt: '2026-11-01', ...p }) as Task;
const erledigt = (id: number, am: string, p: Partial<Task> = {}) => task({ id, status: 'erledigt', erledigtAm: am, ...p });

describe('Zeitstempel', () => {
  it('stempelt Erledigen und entfernt den Stempel beim Wiederöffnen', () => {
    const a = task({});
    const b = stempeln(a, { ...a, status: 'erledigt' }, '2026-12-04');
    expect(b.erledigtAm).toBe('2026-12-04');
    expect(stempeln(b, { ...b, title: 'neu' }, '2026-12-05').erledigtAm).toBe('2026-12-04');
    expect(stempeln(b, { ...b, status: 'offen' }, '2026-12-05').erledigtAm).toBeUndefined();
  });
  it('stempelt das erste Zuordnen aus dem Eingang, nicht bei Neuanlage oder weiteren Bezügen', () => {
    const a = task({});
    const b = stempeln(a, { ...a, kategorien: ['Gremien'] }, '2026-12-04');
    expect(b.zugeordnetAm).toBe('2026-12-04');
    expect(stempeln(undefined, task({ useCaseId: 3 }), '2026-12-04').zugeordnetAm).toBeUndefined();
    const c = task({ useCaseId: 3 });
    expect(stempeln(c, { ...c, vergabeId: 7 }, '2026-12-04').zugeordnetAm).toBeUndefined();
  });
  it('stempelt Listen nach id', () => {
    const r = stempleAlle([task({ id: 1 }), task({ id: 2 })], [task({ id: 1, status: 'erledigt' }), task({ id: 2 })], '2026-12-04');
    expect(r.map((t) => t.erledigtAm)).toEqual(['2026-12-04', undefined]);
  });
});

describe('Punkte & Level', () => {
  it('gewichtet Priorität, Fristtreue und Einsortieren', () => {
    expect(punkteFuer(erledigt(1, '2026-12-04', { priority: 'hoch', dueDate: '2026-12-04', zugeordnetAm: '2026-12-01' }))).toEqual({ gesamt: 35, basis: 20, fristBonus: 10, sortierBonus: 5 });
    expect(punkteFuer(erledigt(1, '2026-12-04', { priority: 'niedrig', dueDate: '2026-12-01' })).gesamt).toBe(5);
    expect(punkteFuer(task({ status: 'erledigt' })).gesamt).toBe(0); // Altbestand ohne Stempel
  });
  it('steigt in wachsenden Stufen', () => {
    expect([1, 2, 3, 4].map(levelSchwelle)).toEqual([0, 50, 150, 300]);
    expect(levelAus(0)).toMatchObject({ level: 1, titel: 'Einsteiger:in' });
    expect(levelAus(149)).toMatchObject({ level: 2, abSchwelle: 50, bisSchwelle: 150 });
    expect(levelAus(150).level).toBe(3);
    expect(levelAus(levelSchwelle(10)).titel).toBe('Zukunftsstoff-Meister:in 3');
  });
});

describe('Tagesziel & Serie', () => {
  it('zählt nur Werktage', () => {
    expect(werktage('2026-12-04', '2026-12-08')).toEqual(['2026-12-04', '2026-12-07', '2026-12-08']);
  });
  it('berechnet Serie über Werktage, Wochenende unterbricht nicht, heute erst nach Zielerreichung', () => {
    // Do 03.12., Fr 04.12., Mo 07.12. je 2 erledigt (Ziel 2), heute Di 08.12. erst 1
    const tasks = [
      erledigt(1, '2026-12-03'), erledigt(2, '2026-12-03'),
      erledigt(3, '2026-12-04'), erledigt(4, '2026-12-04'),
      erledigt(5, '2026-12-07'), erledigt(6, '2026-12-07'),
      erledigt(7, '2026-12-08'),
    ];
    const s = spielstand(tasks, '2026-12-08', 2);
    expect(s.heute).toBe(1);
    expect(s.zielErreicht).toBe(false);
    expect(s.serie.current).toBe(3);
    const s2 = spielstand([...tasks, erledigt(8, '2026-12-08')], '2026-12-08', 2);
    expect(s2.serie.current).toBe(4);
    expect(s2.verlauf.at(-1)).toEqual({ datum: '2026-12-08', anzahl: 2, erreicht: true });
  });
  it('verzeiht einen verpassten Tag (Joker), zwei brechen die Serie', () => {
    const t = (am: string[]) => am.map((d, i) => erledigt(i + 1, d));
    expect(spielstand(t(['2026-12-01', '2026-12-03']), '2026-12-03', 1).serie).toMatchObject({ current: 2, jokerUsed: true });
    expect(spielstand(t(['2026-11-30', '2026-12-03']), '2026-12-03', 1).serie.current).toBe(1);
  });
  it('liefert Abzeichen mit Stufen', () => {
    const tasks = Array.from({ length: 12 }, (_, i) => erledigt(i + 1, '2026-12-04', { dueDate: '2026-12-10', zugeordnetAm: '2026-12-01' }));
    const a = aufgabenAbzeichen(spielstand(tasks, '2026-12-04', 3));
    const byId = Object.fromEntries(a.map((x) => [x.id, x]));
    expect(byId['aufgaben-fristtreu'].tier).toBe('bronze');
    expect(byId['aufgaben-sortierprofi'].tier).toBe('bronze');
    expect(byId['aufgaben-altlasten'].unlocked).toBe(false);
    expect(byId['aufgaben-serie'].progressLabel).toContain('aktuell 1');
  });
});
