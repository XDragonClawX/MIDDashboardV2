import { describe, it, expect } from 'vitest';
import { achsenStriche, aufgabenNachFaelligkeit, fristenJeMonat, rechnungenAusserhalb, rechnungenJeMonat, summe } from './diagramme';
import type { Frist } from './fristen';
import type { Rechnungsbeleg, Task } from './types';

const frist = (datum: string, kategorie: Frist['kategorie'], erledigt = false): Frist => ({
  id: datum + kategorie,
  datum,
  titel: 't',
  detail: '',
  kategorie,
  erledigt,
  targetPage: 'fristen',
});

describe('fristenJeMonat', () => {
  const s = fristenJeMonat(
    [
      frist('2025-01-10', 'Aufgabe'), // älter als Fenster → „früher“
      frist('2026-10-03', 'Vergabe'),
      frist('2026-12-20', 'Use Case'),
      frist('2026-12-21', 'Use Case', true), // erledigt → nicht gezählt
      frist('2027-06-01', 'Kontakt'),
      frist('2027-07-01', 'Kontakt'), // jenseits des Fensters
      frist('2026-12-01', 'ZA-Verwendung'), // keine Light-Kategorie
    ],
    '2026-12-05'
  );
  it('baut früher + 5 zurück + laufender Monat + 6 voraus', () => {
    expect(s).toHaveLength(13);
    expect(s[0].key).toBe('frueher');
    expect(s.find((x) => x.aktuell)!.key).toBe('2026-12');
    expect(s[s.length - 1].key).toBe('2027-06');
  });
  it('zählt offene Fristen je Kategorie und Monat', () => {
    expect(s[0].werte.Aufgabe).toBe(1);
    expect(s.find((x) => x.key === '2026-10')!.werte.Vergabe).toBe(1);
    expect(s.find((x) => x.key === '2026-12')!.werte['Use Case']).toBe(1);
    expect(s.reduce((a, x) => a + summe(x), 0)).toBe(4);
  });
  it('beschriftet den Jahreswechsel mit Jahr', () => {
    expect(s.find((x) => x.key === '2027-01')!.label).toBe('Jan 27');
  });
});

describe('aufgabenNachFaelligkeit', () => {
  const t = (id: number, dueDate: string | null, priority: Task['priority'], status: Task['status'] = 'offen') =>
    ({ id, title: '', description: '', dueDate, priority, status, createdAt: '2026-01-01' }) as Task;
  it('ordnet nach Fälligkeit und Priorität, ohne erledigte', () => {
    const s = aufgabenNachFaelligkeit(
      [t(1, '2026-12-01', 'hoch'), t(2, '2026-12-05', 'mittel'), t(3, '2026-12-20', 'niedrig'), t(4, '2027-03-01', 'hoch'), t(5, null, 'mittel'), t(6, '2026-11-01', 'hoch', 'erledigt')],
      '2026-12-05'
    );
    expect(s.map((x) => summe(x))).toEqual([1, 1, 1, 1, 1]);
    expect(s[0].werte.hoch).toBe(1);
    expect(s[1].werte.mittel).toBe(1);
    expect(s[4].key).toBe('ohne');
  });
});

describe('rechnungenJeMonat', () => {
  const r = (rechnungsdatum: string, betragBrutto: number, uebergebenAm?: string) => ({ rechnungsdatum, betragBrutto, uebergebenAm }) as Rechnungsbeleg;
  const liste = [r('2026-11-03', 100), r('2026-11-20', 50, '2026-12-01'), r('2025-01-01', 10)];
  it('zählt offen und übergeben je Monat und summiert brutto', () => {
    const s = rechnungenJeMonat(liste, '2026-12-05');
    expect(s).toHaveLength(12);
    const nov = s.find((x) => x.key === '2026-11')!;
    expect(nov.werte).toEqual({ offen: 1, uebergeben: 1 });
    expect(nov.zusatz).toContain('150');
    expect(rechnungenAusserhalb(liste, '2026-12-05')).toBe(1);
  });
});

describe('achsenStriche', () => {
  it('liefert glatte ganze Schritte', () => {
    expect(achsenStriche(0)).toEqual([0, 1]);
    expect(achsenStriche(3)).toEqual([0, 1, 2, 3]);
    expect(achsenStriche(29)).toEqual([0, 10, 20, 30]);
    expect(achsenStriche(7)).toEqual([0, 2, 4, 6, 8]);
  });
});
