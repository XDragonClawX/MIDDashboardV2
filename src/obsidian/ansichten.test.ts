import { describe, it, expect } from 'vitest';
import { parse } from 'yaml';
import { ansichtsDateien } from './ansichten';
import { NOTIZEN_ANFANG, NOTIZEN_ENDE } from './notiz';
import type { DashboardStand } from './abbildung';
import type { Task, UseCase, Vergabe } from '../types';

const uc = (id: number, o: Partial<UseCase> = {}) => ({ id, titel: `UC ${id}`, reifegrad: 'Prototyp', status: 'aktiv', deadline: null, ...o }) as UseCase;
const task = (id: number, o: Partial<Task> = {}) => ({ id, title: `T${id}`, dueDate: null, status: 'offen', ...o }) as Task;
const vergabe = (id: number, o: Partial<Vergabe> = {}) => ({ id, titel: `V${id}`, abgabeFrist: null, status: 'Angebotsphase', ...o }) as Vergabe;

const stand: DashboardStand = {
  usecases: [uc(1), uc(2, { reifegrad: 'Idee', deadline: '2026-12-01' }), uc(3, { deadline: '2026-11-01', status: 'abgeschlossen' })],
  tasks: [task(1, { dueDate: '2026-12-07' }), task(2, { dueDate: '2026-12-08' }), task(3, { dueDate: '2026-01-01', status: 'erledigt' }), task(4)],
  vergaben: [vergabe(1, { abgabeFrist: '2026-12-01' }), vergabe(2, { abgabeFrist: '2026-11-01', status: 'abgeschlossen' })],
  partners: [], meilensteine: [], oekoprofit: [], rechnungen: [], kontakte: [], ucNotes: {}, wirkung: {},
};
const JETZT = '2026-12-08T14:32:00Z';
const dateien = ansichtsDateien(stand, JETZT);
const datei = (pfad: string) => dateien.find((d) => d.pfad === pfad)!.inhalt;
const base = (name: string) => parse(datei(`_Ansichten/${name}.base`));
const namen = (name: string) => base(name).views.map((v: { name: string }) => v.name);

describe('ansichtsDateien', () => {
  it('liefert genau die vorgesehenen Pfade', () => {
    expect(dateien.map((d) => d.pfad).sort()).toEqual([
      '00 Übersicht.md', '_Ansichten/Aufgaben.base', '_Ansichten/Fristen.base', '_Ansichten/Partner.base',
      '_Ansichten/Rechnungen.base', '_Ansichten/Use Cases.base', '_Ansichten/Vergaben.base', '_Vorlagen/Neue Aufgabe.md',
    ]);
  });

  it('jede Base ist gültiges YAML mit den vorgesehenen Ansichten', () => {
    expect(namen('Use Cases')).toEqual(['Alle', 'Nach Reifegrad', 'Kritisch']);
    expect(namen('Aufgaben')).toEqual(['Offen', 'Überfällig', 'Nach Kategorie']);
    expect(namen('Vergaben')).toHaveLength(1);
    expect(namen('Partner')).toHaveLength(1);
    expect(namen('Fristen')).toEqual(['Nächste 60 Tage']);
    expect(namen('Rechnungen')).toEqual(['Nicht übergeben', 'Seit über 14 Tagen offen']);
    expect(base('Use Cases').views.map((v: { type: string }) => v.type)).toEqual(['table', 'cards', 'table']);
  });

  it('jede verwendete formula.X ist definiert', () => {
    for (const n of ['Use Cases', 'Aufgaben', 'Vergaben', 'Partner', 'Fristen', 'Rechnungen']) {
      const b = base(n);
      const verwendet = new Set([...datei(`_Ansichten/${n}.base`).matchAll(/formula\.(\w+)/g)].map((m) => m[1]));
      for (const f of verwendet) expect(Object.keys(b.formulas ?? {}), `${n}: ${f}`).toContain(f);
    }
    expect(Object.keys(base('Fristen').formulas)).toContain('termin');
  });

  it('Filter sind ordnerunabhängig (Tag) und schließen Archiv und Vorlagen aus', () => {
    for (const n of ['Use Cases', 'Aufgaben', 'Vergaben', 'Partner', 'Fristen', 'Rechnungen']) {
      const text = datei(`_Ansichten/${n}.base`);
      expect(text, n).not.toContain('inFolder("MiD-PCT');
      expect(text, n).not.toContain("inFolder('MiD-PCT");
      const filter = JSON.stringify(base(n).filters);
      expect(filter, n).toContain('hasTag');
      expect(filter, n).toContain('_Archiv');
      expect(filter, n).toContain('_Vorlagen');
    }
    expect(JSON.stringify(base('Aufgaben').filters)).toContain('mid-pct/aufgabe');
    expect(JSON.stringify(base('Fristen').filters)).not.toContain('mid-pct/rechnung');
  });

  it('Sortierrichtung groß, Formeln mit Anführungszeichen sind gültig', () => {
    const offen = base('Aufgaben').views[0];
    expect(offen.sort).toEqual([{ property: 'frist', direction: 'ASC' }]);
    expect(base('Fristen').views[0].sort[0]).toEqual({ property: 'formula.termin', direction: 'ASC' });
    expect(JSON.stringify(base('Fristen').views[0].filters)).toContain('60d');
  });

  it('Übersicht: Datum, Kennzahlen und Einbettungen', () => {
    const t = datei('00 Übersicht.md');
    expect(t).toContain('08.12.2026');
    expect(t).not.toContain('14:32');
    // offene Aufgaben: 3 (T1, T2, T4)
    expect(t).toMatch(/Offene Aufgaben:\*\* 3/);
    // überfällig: T1 + UC2 + V1 = 3 (UC3 abgeschlossen, V2 abgeschlossen, T2 heute)
    expect(t).toMatch(/Überfällige Fristen:\*\* 3/);
    expect(t).toContain('Prototyp: 2');
    expect(t).toContain('Idee: 1');
    expect(t).toContain('![[Aufgaben.base#Offen]]');
    expect(t).toContain('![[Fristen.base#Nächste 60 Tage]]');
    expect(t).toContain('![[Use Cases.base#Nach Reifegrad]]');
    expect(t).toContain('[[Aufgaben.base]]');
  });

  it('Vorlage hat Notizen-Marken, Aufgaben-Tag und keine mid_uid', () => {
    const t = datei('_Vorlagen/Neue Aufgabe.md');
    expect(t).not.toContain('mid_uid');
    expect(t).toContain(NOTIZEN_ANFANG);
    expect(t).toContain(NOTIZEN_ENDE);
    const fm = parse(t.split('---')[1]);
    expect(fm.tags).toEqual(['mid-pct/aufgabe']);
    expect(fm).toMatchObject({ status: 'offen', prioritaet: 'mittel', kategorien: [], bezuege: [] });
    expect(fm).toHaveProperty('titel');
    expect(fm).toHaveProperty('frist');
  });

  it('ist je Tag deterministisch', () => {
    expect(ansichtsDateien(stand, '2026-12-08T23:59:59Z')).toEqual(dateien);
    expect(ansichtsDateien(stand, '2026-12-08T00:00:01Z')).toEqual(dateien);
    expect(ansichtsDateien(stand, '2026-12-09T00:00:01Z')).not.toEqual(dateien);
  });
});
