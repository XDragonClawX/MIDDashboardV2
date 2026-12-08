import { describe, it, expect } from 'vitest';
import { baueNotiz, liesNotiz, type NotizTeile } from './notiz';
import {
  TYPEN, eintraegeVon, dateiname, renderNotiz, felderAusDashboard, felderAusNotiz, wendeFelderAn,
  type DashboardStand, type Eintrag, type MidTyp, type Verlinker,
} from './abbildung';
import type { OekoprofitCheckup, Partner, Rechnungsbeleg, Task, UseCase, Vergabe } from '../types';
import type { Meilenstein } from '../pmDaten';

const ALLE_TYPEN: MidTyp[] = ['usecase', 'aufgabe', 'vergabe', 'partner', 'meilenstein', 'oekoprofit', 'rechnung'];

const uc = (o: Partial<UseCase> = {}): UseCase => ({
  id: 3, uid: 'uc-uid', titel: 'Kreislauf-Fasern', unternehmen: 'Musterfirma GmbH', startupPartner: 'FaserTech',
  ansprechpartner: 'Frau Muster', branche: 'Papier', reifegrad: 'Prototyp', batch: 'Batch 2', thema: '', risiken: '',
  politischeRelevanz: 4, deadline: '2027-03-31', erfolgswahrscheinlichkeit: 60, status: 'aktiv',
  notizen: 'Erste Zeile\nZweite Zeile', sharepointUrl: '', websiteUrl: '', problemstellung: 'Abfall', loesungsansatz: 'Recycling',
  createdAt: '2026-01-01T10:00:00Z', updatedAt: '2026-12-08T14:32:00Z', ...o,
});
const aufgabe = (id: number, title: string, o: Partial<Task> = {}): Task => ({
  id, uid: `a-${id}`, title, description: 'Beschreibung', dueDate: '2026-12-12', status: 'offen', priority: 'hoch',
  kategorien: ['Gremien'], wiederholung: 'monatlich', bezuege: [{ typ: 'usecase', id: 3 }], createdAt: '2026-11-01T08:00:00Z', ...o,
});
const vergabe = (): Vergabe => ({
  id: 5, uid: 'v-uid', titel: 'Booster', auftragnehmer: 'X GmbH', vergabeart: 'Direktvergabe', auftragswert: 1000,
  ausschreibungsDatum: null, abgabeFrist: '2026-12-20', zuschlagsDatum: null, vertragsende: null, arbeitspaket: null,
  bafaFreigabe: false, useCaseId: 3, status: 'Angebotsphase', notizen: 'Vergabenotiz',
});
const partner = (o: Partial<Partner> = {}): Partner => ({
  id: 12, uid: 'p-uid', name: 'Musterfirma GmbH', typ: 'Industrieunternehmen', branche: 'Papier', status: 'aktiv', notizen: 'Partnernotiz', ...o,
});
const meilenstein = (): Meilenstein => ({ id: 7, uid: 'm-uid', titel: 'Kick-off', datum: '2026-12-01', budget: 0, erledigt: true });
const oeko = (): OekoprofitCheckup => ({
  id: 9, uid: 'o-uid', startupName: 'GreenCo', berater: 'B', branche: 'Chemie', verguetungBrutto: 5000, protokoll1Abgegeben: false,
  protokoll2Abgegeben: false, abschlussReportingAbgegeben: false, abschlag1Freigegeben: false, abschlag2Freigegeben: false,
  schlusszahlungFreigegeben: false, status: 'In Beratung', notizen: 'Ökonotiz', termin1Datum: '2026-10-01',
});
const rechnung = (): Rechnungsbeleg => ({
  id: 11, uid: 'r-uid', rechnungsnummer: 'RE-1', rechnungssteller: 'Lieferant AG', leistungsbeschreibung: 'Beratung',
  rechnungsdatum: '2026-11-05', zahlungsdatum: null, kostenkategorie: 'Sachkosten', foerderjahr: 2026, quartal: 4,
  arbeitspaket: 'AP1', betragNetto: 100, betragBrutto: 119, foerderfaehig: true, status: 'ENTWURF', useCaseId: 3,
  bezuege: [{ typ: 'usecase', id: 3 }],
});

const stand: DashboardStand = {
  usecases: [uc()], tasks: [aufgabe(42, 'Sachbericht')], vergaben: [vergabe()], partners: [partner()], meilensteine: [meilenstein()],
  oekoprofit: [oeko()], rechnungen: [rechnung()], kontakte: [], ucNotes: { 3: [{ id: 1, type: 'meeting', text: 'Treffen', date: '2026-11-03', author: 'a' }] },
  wirkung: { 3: { co2: 120, ressourcen: 300, arbeitsplaetze: 4, investition: 250000, quelle: 'Schätzung' } },
};

const beispiel = (typ: MidTyp): Eintrag => eintraegeVon(stand).find((e) => e.typ === typ)!;
const teileMit = (fm: Record<string, unknown>, notizen: string | null): NotizTeile => ({ fm, fmFehler: false, markenFehler: false, notizen });

describe('eintraegeVon', () => {
  it('liefert alle Typen und überspringt Einträge ohne uid', () => {
    const s = { ...stand, tasks: [aufgabe(1, 'a'), { ...aufgabe(2, 'b'), uid: undefined }] };
    const e = eintraegeVon(s);
    expect(e.filter((x) => x.typ === 'aufgabe').map((x) => x.id)).toEqual([1]);
    expect(new Set(e.map((x) => x.typ))).toEqual(new Set(ALLE_TYPEN));
    expect(e.find((x) => x.typ === 'partner')!.titel).toBe('Musterfirma GmbH');
  });
});

describe('TYPEN', () => {
  it('Tabelle', () => {
    expect(TYPEN.aufgabe).toMatchObject({ kuerzel: 'A', ordner: 'Aufgaben', tag: 'mid-pct/aufgabe' });
    expect(TYPEN.meilenstein.aenderbar).toEqual(['datum', 'erledigt']);
    expect(TYPEN.rechnung.aenderbar).toEqual([]);
    expect(TYPEN.aufgabe.leerbar).toEqual(['frist', 'kategorien', 'wiederholung']);
  });
});

describe('Hin- und Rückweg', () => {
  it.each(ALLE_TYPEN)('%s', (typ) => {
    const e = beispiel(typ);
    const r = renderNotiz(e, stand, () => null);
    const teile = liesNotiz(baueNotiz({ alt: null, ...r }));
    const { felder, hinweise, leer, ungueltig } = felderAusNotiz(typ, teile);
    expect(felder).toEqual(felderAusDashboard(e));
    expect(hinweise).toEqual([]);
    expect(leer).toEqual([]);
    expect(ungueltig).toEqual({});
  });
  it('leere Texte und leerer oder alter Reifegrad: Felder fehlen, leer/ungueltig melden', () => {
    const s = { ...stand, usecases: [uc({ notizen: '', reifegrad: '' })], partners: [partner({ notizen: undefined })], tasks: [aufgabe(1, 'x', { description: '' })] };
    const fall = (typ: MidTyp) => {
      const e = eintraegeVon(s).find((x) => x.typ === typ)!;
      const r = renderNotiz(e, s, () => null);
      return { e, res: felderAusNotiz(typ, liesNotiz(baueNotiz({ alt: null, ...r }))) };
    };
    const u = fall('usecase');
    const { notizen, reifegrad, ...restU } = felderAusDashboard(u.e);
    expect(u.res.felder).toEqual(restU);
    expect(u.res.leer.sort()).toEqual(['notizen', 'reifegrad']);
    expect(u.res.hinweise).toEqual([]);
    const p = fall('partner');
    expect(p.res.felder).toEqual({ status: 'aktiv' });
    expect(p.res.leer).toEqual(['notizen']);
    expect(fall('aufgabe').res.leer).toEqual(['notizen']);
    const alt = { ...stand, usecases: [uc({ reifegrad: 'Alpha' })] };
    const e = eintraegeVon(alt).find((x) => x.typ === 'usecase')!;
    const res = felderAusNotiz('usecase', liesNotiz(baueNotiz({ alt: null, ...renderNotiz(e, alt, () => null) })));
    expect('reifegrad' in res.felder).toBe(false);
    expect(res.ungueltig).toEqual({ reifegrad: 'Alpha' });
  });
  it('mit Verlinker und geleerten Feldern', () => {
    const e = eintraegeVon({ ...stand, tasks: [aufgabe(1, 'x', { dueDate: null, kategorien: [], wiederholung: undefined })] }).find((x) => x.typ === 'aufgabe')!;
    const r = renderNotiz(e, stand, (t, id) => `${TYPEN[t].kuerzel}-${id} Ziel`);
    const teile = liesNotiz(baueNotiz({ alt: null, ...r }));
    expect(felderAusNotiz('aufgabe', teile).felder).toEqual(felderAusDashboard(e));
    expect(felderAusDashboard(e)).toMatchObject({ frist: null, kategorien: null, wiederholung: null });
  });
});

describe('renderNotiz', () => {
  it('Grundfelder', () => {
    const r = renderNotiz(beispiel('usecase'), stand, () => null);
    expect(r.fm).toMatchObject({
      mid_typ: 'usecase', mid_uid: 'uc-uid', mid_id: 3, titel: 'Kreislauf-Fasern', aliases: ['Kreislauf-Fasern'],
      aktualisiert: '2026-12-08T14:32:00Z', tags: ['mid-pct/usecase'], politische_relevanz: 4,
    });
    expect(r.verwaltet).toEqual(expect.arrayContaining(['mid_typ', 'status', 'aktualisiert', 'tags']));
    expect(r.notizen).toBe('Erste Zeile\nZweite Zeile');
    expect(r.generiert).toContain('Problemstellung');
  });
  it('aktualisiert fällt auf createdAt zurück, fehlt ohne beides', () => {
    const s = { ...stand, usecases: [uc({ updatedAt: undefined })] };
    expect(renderNotiz(eintraegeVon(s).find((e) => e.typ === 'usecase')!, s, () => null).fm.aktualisiert).toBe('2026-01-01T10:00:00Z');
    expect('aktualisiert' in renderNotiz(beispiel('meilenstein'), stand, () => null).fm).toBe(false);
  });
  it('ist deterministisch', () => {
    const a = renderNotiz(beispiel('usecase'), stand, () => null);
    expect(renderNotiz(beispiel('usecase'), stand, () => null)).toEqual(a);
  });
  it('Meilenstein und Rechnung ohne Notizen-Bereich', () => {
    expect(renderNotiz(beispiel('meilenstein'), stand, () => null).notizen).toBeNull();
    expect(renderNotiz(beispiel('rechnung'), stand, () => null).notizen).toBeNull();
  });
  it('Partnerlink', () => {
    const link: Verlinker = (t, id) => (t === 'partner' && id === 12 ? 'P-12 Musterfirma GmbH' : null);
    const fm = renderNotiz(beispiel('usecase'), stand, link).fm;
    expect(fm.unternehmen).toBe('[[P-12 Musterfirma GmbH]]');
    expect(fm.startup).toBe('FaserTech');
    const s2 = { ...stand, usecases: [uc({ unternehmen: '  musterfirma gmbh ' })] };
    expect(renderNotiz(eintraegeVon(s2).find((e) => e.typ === 'usecase')!, s2, link).fm.unternehmen).toBe('[[P-12 Musterfirma GmbH]]');
  });
  it('Bezüge der Aufgabe als Links, unauflösbare entfallen; ucNotes ungültig ist egal', () => {
    const t = aufgabe(42, 'S', { bezuege: [{ typ: 'usecase', id: 3 }, { typ: 'vergabe', id: 99 }] });
    const s = { ...stand, tasks: [t], ucNotes: { 3: 'kaputt' as unknown as [] } };
    const link: Verlinker = (typ, id) => (typ === 'usecase' && id === 3 ? 'UC-3 Kreislauf-Fasern' : null);
    const fm = renderNotiz(eintraegeVon(s).find((e) => e.typ === 'aufgabe')!, s, link).fm;
    expect(fm.bezuege).toEqual(['[[UC-3 Kreislauf-Fasern]]']);
    expect(() => renderNotiz(beispiel('usecase'), s, link)).not.toThrow();
  });
  it('Use Case: Aufgaben, Vergaben, Wirkung, Verlauf', () => {
    const g = renderNotiz(beispiel('usecase'), stand, (t, id) => `${TYPEN[t].kuerzel}-${id}`).generiert;
    expect(g).toContain('[[A-42]]');
    expect(g).toContain('[[V-5]]');
    expect(g).toContain('[[R-11]]');
    expect(g).toContain('CO₂ 120');
    expect(g).toContain('03.11.2026');
  });
  it('Partner: Kontakthistorie', () => {
    const s = { ...stand, kontakte: [{ id: 1, partnerId: 12, datum: '2026-11-02', art: 'Termin' as const, notiz: 'Gespräch', naechsterSchritt: 'Angebot', faelligAm: '2026-12-01' }] };
    expect(renderNotiz(beispiel('partner'), s, () => null).generiert).toContain('Gespräch');
  });
  it.each(['x %% mid-pct:ende %% y', 'x %%% mid-pct:ende %%% y', '%%%%%'])('Marken im freien Text können den Block nicht beenden: %s', (text) => {
    const s = { ...stand, usecases: [uc({ problemstellung: text })] };
    const r = renderNotiz(eintraegeVon(s).find((e) => e.typ === 'usecase')!, s, () => null);
    const neu = baueNotiz({ alt: null, ...r });
    expect(liesNotiz(neu).markenFehler).toBe(false);
    expect(() => baueNotiz({ alt: neu, ...r })).not.toThrow();
  });
});

describe('felderAusNotiz', () => {
  it('Regel c', () => {
    const t = teileMit({ mid_typ: 'aufgabe', frist: null, status: '', kategorien: [] }, '');
    const { felder, leer } = felderAusNotiz('aufgabe', t);
    expect(felder.frist).toBeNull();
    expect(felder.kategorien).toBeNull();
    expect(felder.wiederholung).toBeNull();
    expect('status' in felder).toBe(false);
    expect('notizen' in felder).toBe(false);
    expect(leer).toEqual(['status', 'notizen']);
  });
  it('fehlende Felder: kein Hinweis bei nicht leerbaren', () => {
    const r = felderAusNotiz('vergabe', teileMit({}, null));
    expect(r.felder).toEqual({ abgabefrist: null });
    expect(r.hinweise).toEqual([]);
    expect(r.leer).toEqual([]);
  });
  it('ungültiger Wert', () => {
    const r = felderAusNotiz('aufgabe', teileMit({ prioritaet: 'dringend', frist: 'morgen', wiederholung: 'täglich' }, null));
    expect('prioritaet' in r.felder).toBe(false);
    expect('frist' in r.felder).toBe(false);
    expect('wiederholung' in r.felder).toBe(false);
    expect(r.ungueltig).toEqual({ prioritaet: 'dringend', frist: 'morgen', wiederholung: 'täglich' });
    expect(r.hinweise).toEqual([]);
  });
  it('Datum prüft Kalender, Wahrscheinlichkeit 0–100, Reifegrad', () => {
    const r = felderAusNotiz('usecase', teileMit({ deadline: '2026-02-30', erfolgswahrscheinlichkeit: 120, reifegrad: 'Alpha', status: 'aktiv' }, null));
    expect(r.felder).toEqual({ status: 'aktiv' });
    expect(Object.keys(r.ungueltig).sort()).toEqual(['deadline', 'erfolgswahrscheinlichkeit', 'reifegrad']);
    expect(felderAusNotiz('usecase', teileMit({ erfolgswahrscheinlichkeit: 0, reifegrad: 'Skalierung' }, null)).felder)
      .toMatchObject({ erfolgswahrscheinlichkeit: 0, reifegrad: 'Skalierung' });
  });
  it('Meilenstein: datum Pflicht, erledigt boolesch', () => {
    const r = felderAusNotiz('meilenstein', teileMit({ datum: null, erledigt: 'ja' }, null));
    expect(r.felder).toEqual({});
    expect(r.leer).toEqual(['datum']);
    expect(r.ungueltig).toEqual({ erledigt: 'ja' });
    expect(felderAusNotiz('meilenstein', teileMit({ datum: '2026-12-01', erledigt: false }, null)).felder).toEqual({ datum: '2026-12-01', erledigt: false });
  });
  it('Texte werden normalisiert', () => {
    expect(felderAusNotiz('partner', teileMit({}, 'a  \r\nb \n')).felder).toEqual({ notizen: 'a\nb' });
  });
  it('Eigenschaften fehlerhaft', () => {
    const t = { ...teileMit({ status: 'aktiv' }, 'x'), fmFehler: true };
    expect(felderAusNotiz('partner', t)).toEqual({ felder: {}, hinweise: ['Eigenschaften fehlerhaft – Notiz übersprungen'], leer: [], ungueltig: {} });
  });
  it('Markierungen beschädigt: Notizen ignoriert', () => {
    const t = { ...teileMit({ status: 'aktiv' }, 'x'), markenFehler: true };
    const r = felderAusNotiz('partner', t);
    expect(r.felder).toEqual({ status: 'aktiv' });
    expect(r.hinweise).toEqual(['Markierungen beschädigt – Notizen-Bereich ignoriert']);
  });
  it('Rechnung: nichts änderbar', () => {
    expect(felderAusNotiz('rechnung', teileMit({ status: 'ARCHIVIERT' }, 'x')).felder).toEqual({});
  });
  it('kategorien als Liste und Text', () => {
    expect(felderAusNotiz('aufgabe', teileMit({ kategorien: ['A', 'B'] }, null)).felder.kategorien).toEqual(['A', 'B']);
    expect(felderAusNotiz('aufgabe', teileMit({ kategorien: 'A, B' }, null)).felder.kategorien).toEqual(['A', 'B']);
  });
});

describe('wendeFelderAn', () => {
  it('Aufgabe: Namen zurückabgebildet, Rest unberührt, neues Objekt', () => {
    const t = aufgabe(1, 'Alt');
    const n = wendeFelderAn('aufgabe', t, { titel: 'Neu', notizen: 'N', prioritaet: 'niedrig', frist: '2027-01-01', status: 'erledigt' });
    expect(n).not.toBe(t);
    expect(n).toMatchObject({ title: 'Neu', description: 'N', priority: 'niedrig', dueDate: '2027-01-01', status: 'erledigt', id: 1, uid: 'a-1', kategorien: ['Gremien'] });
    expect(t.title).toBe('Alt');
  });
  it('Aufgabe: Leeren', () => {
    const n = wendeFelderAn('aufgabe', aufgabe(1, 'x'), { frist: null, kategorien: null, wiederholung: null });
    expect(n.dueDate).toBeNull();
    expect(n.kategorien).toEqual([]);
    expect(n.wiederholung).toBeUndefined();
  });
  it('Use Case: deadline leer = Leerstring; Vergabe: abgabefrist', () => {
    expect(wendeFelderAn('usecase', uc(), { deadline: null, erfolgswahrscheinlichkeit: 10 })).toMatchObject({ deadline: '', erfolgswahrscheinlichkeit: 10, notizen: 'Erste Zeile\nZweite Zeile' });
    expect(wendeFelderAn('vergabe', vergabe(), { abgabefrist: null, notizen: 'n' })).toMatchObject({ abgabeFrist: null, notizen: 'n' });
  });
  it('Meilenstein, Rechnung, unbekannte Felder', () => {
    expect(wendeFelderAn('meilenstein', meilenstein(), { datum: '2027-01-01', erledigt: false })).toMatchObject({ datum: '2027-01-01', erledigt: false });
    const r = rechnung();
    expect(wendeFelderAn('rechnung', r, { status: 'x' })).toEqual(r);
    expect(wendeFelderAn('partner', partner(), { name: 'X' } as never)).toEqual(partner());
  });
});

describe('dateiname', () => {
  it('bereinigt', () => {
    expect(dateiname({ typ: 'aufgabe', uid: 'u', id: 42, titel: 'Bericht: Q3/Q4 #wichtig [neu]?', quelle: {} })).toBe('A-42 Bericht Q3Q4 wichtig neu');
  });
  it('höchstens 80 Zeichen, ohne Endleerzeichen', () => {
    const n = dateiname({ typ: 'aufgabe', uid: 'u', id: 1, titel: 'x'.repeat(200), quelle: {} });
    expect(n.length).toBeLessThanOrEqual(80);
    expect(dateiname({ typ: 'aufgabe', uid: 'u', id: 1, titel: 'wort '.repeat(30), quelle: {} })).not.toMatch(/\s$/);
  });
  it('leerer Titel', () => {
    expect(dateiname({ typ: 'usecase', uid: 'u', id: 3, titel: ' ?? ', quelle: {} })).toBe('UC-3');
  });
});
