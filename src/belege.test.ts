import { describe, expect, it } from 'vitest';
import type { Rechnungsbeleg } from './types';
import { ausDateiname, baueBeleg, belegBezuege, belegeHandlungsbedarf, filterBelege, liegtZuLange, mitBelegBezuegen, uebergabeZeilen } from './belege';
import type { AufgabenQuellen } from './aufgaben';

const q = {
  usecases: [{ id: 3, titel: 'Prozessdaten Papier', unternehmen: 'Sihl' }],
  vergaben: [{ id: 7, titel: 'Booster 2' }],
  zas: [], rechnungen: [], partners: [{ id: 4, name: 'GKD' }], oekoprofitCheckups: [], mitarbeiterStamm: [], meilensteine: [],
} as unknown as AufgabenQuellen;

const eingabe = { rechnungssteller: ' Druckerei Kopp ', rechnungsnummer: 'RE-114', rechnungsdatum: '2026-11-03', betragBrutto: 119.004, leistungsbeschreibung: 'Flyer', notiz: '', bezuege: [{ typ: 'usecase' as const, id: 3 }, { typ: 'partner' as const, id: 4 }] };

describe('Rechnungsablage', () => {
  it('baut einen Datensatz ohne Förderlogik und spiegelt die Zuordnung', () => {
    const r = baueBeleg(eingabe, { id: 1 }, '2026-12-05');
    expect(r).toMatchObject({ rechnungssteller: 'Druckerei Kopp', betragBrutto: 119, foerderjahr: 2026, quartal: 4, useCaseId: 3, vergabeId: null, foerderfaehig: false, kostenkategorie: '' });
    expect(r.notiz).toBeUndefined();
  });
  it('vereint Zuordnungen und Einzelfelder und lässt fremde Typen weg', () => {
    expect(belegBezuege({ bezuege: [{ typ: 'za', id: 1 }], useCaseId: 3, vergabeId: 7 })).toEqual([
      { typ: 'usecase', id: 3 },
      { typ: 'vergabe', id: 7 },
    ]);
    expect(mitBelegBezuegen({} as Partial<Rechnungsbeleg>, [{ typ: 'vergabe', id: 7 }]).vergabeId).toBe(7);
  });
  it('liest Datum, Nummer und Absender aus dem Dateinamen', () => {
    expect(ausDateiname('2026-11-03_Druckerei-Kopp_RE-2026-114.pdf')).toEqual({ rechnungsdatum: '2026-11-03', rechnungsnummer: 'RE-2026-114', rechnungssteller: 'Druckerei Kopp' });
    expect(ausDateiname('Rechnung 03.11.2026 Muster Consult.pdf')).toMatchObject({ rechnungsdatum: '2026-11-03', rechnungssteller: 'Muster Consult' });
    expect(ausDateiname('scan.pdf')).toEqual({});
  });
  it('filtert nach Zuordnung, Übergabe und Suchtext', () => {
    const a = baueBeleg(eingabe, { id: 1 }, '2026-12-05');
    const b = { ...baueBeleg({ ...eingabe, rechnungssteller: 'Muster', bezuege: [] }, { id: 2 }, '2026-12-05'), uebergebenAm: '2026-12-05' } as Rechnungsbeleg;
    expect(filterBelege([a, b], 'ohne', '', q).map((r) => r.id)).toEqual([2]);
    expect(filterBelege([a, b], 'offen', '', q).map((r) => r.id)).toEqual([1]);
    expect(filterBelege([a, b], 'typ:partner', '', q).map((r) => r.id)).toEqual([1]);
    expect(filterBelege([a, b], 'alle', 'papier', q).map((r) => r.id)).toEqual([1]);
  });
  it('erstellt Übergabezeilen mit lesbarer Zuordnung', () => {
    const z = uebergabeZeilen([baueBeleg(eingabe, { id: 1 }, '2026-12-05')], q)[0];
    expect(z.Zuordnung).toBe('Use Case: Prozessdaten Papier; Partner: GKD');
    expect(z['Betrag brutto (EUR)']).toBe(119);
  });
});

describe('belegeHandlungsbedarf', () => {
  const r = (id: number, createdAt: string, uebergebenAm?: string, zugeordnet = true) =>
    ({ id, createdAt, uebergebenAm, rechnungsdatum: createdAt, bezuege: zugeordnet ? [{ typ: 'usecase', id: 1 }] : [] }) as unknown as Rechnungsbeleg;
  const liste = [r(1, '2026-11-20'), r(2, '2026-11-21'), r(3, '2026-11-01', '2026-11-02'), r(4, '2026-12-01', undefined, false), r(5, '2026-11-10', undefined, false)];
  it('zählt ohne Zuordnung und seit über 14 Tagen nicht übergeben, jede Rechnung einmal', () => {
    expect(liegtZuLange(liste[0], '2026-12-05')).toBe(true); // 15 Tage
    expect(liegtZuLange(liste[1], '2026-12-05')).toBe(false); // 14 Tage
    expect(belegeHandlungsbedarf(liste, '2026-12-05')).toEqual({ ohne: 2, liegend: 2, gesamt: 3 });
    expect(filterBelege(liste, 'liegend', '', {} as never, '2026-12-05').map((x) => x.id).sort()).toEqual([1, 5]);
  });
});
