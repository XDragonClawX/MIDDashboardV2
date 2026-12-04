import { describe, it, expect } from 'vitest';
import { AZA_PLAN_VERSIONS, SEED_ZAHLUNGSANFORDERUNGEN } from './data';
import {
  aenderungsantragHtml,
  buildAenderungsantrag,
  erkenneLohnSpalten,
  findeKopfzeile,
  gleichePerson,
  lohnAbgleich,
  parseLohnZeilen,
  parseMonat,
  planJePosition,
  positionsAmpel,
  pruefeZa,
  zaPruefvermerkHtml,
} from './foerderrecht';
import type { PersonalEintrag, ProfiPositionAmounts } from './types';
import { sumEuro } from './utils';

const amounts = (o: Partial<ProfiPositionAmounts>): ProfiPositionAmounts => ({
  '0812': 0, '0817': 0, '0820': 0, '0831': 0, '0835': 0, '0843': 0, ...o,
});

describe('planJePosition', () => {
  it('ergibt in Summe das Gesamtvolumen des Plans', () => {
    const plan = AZA_PLAN_VERSIONS.aenderung_2025_12_personal;
    const p = planJePosition(plan);
    const gesamt = sumEuro(Object.values(plan.foerder).map((f) => f.gesamt));
    expect(Math.abs(sumEuro(Object.values(p)) - gesamt)).toBeLessThan(0.05);
  });
});

describe('positionsAmpel', () => {
  const plan = amounts({ '0812': 100000, '0831': 1000, '0835': 50000 });
  it('rot bei Ist über der 20-%-Grenze, gelb bei kritischer Hochrechnung', () => {
    const a = positionsAmpel({
      plan,
      ist: amounts({ '0812': 30000, '0831': 1300, '0835': 10000, '0843': 50 }),
      von: '2026-01-01', bis: '2026-12-31', heuteISO: '2026-04-01', schwellePct: 20,
    });
    const z = (c: string) => a.zeilen.find((x) => x.code === c)!;
    expect(z('0831').status).toBe('rot');
    expect(z('0812').status).toBe('gelb'); // 30k nach ~25 % → Hochrechnung ~121k > 120k
    expect(z('0835').status).toBe('gruen');
    expect(z('0843').status).toBe('rot'); // Ausgaben ohne Ansatz
    expect(z('0817').status).toBe('leer');
    expect(a.aenderungsantragEmpfohlen).toBe(true);
  });
  it('rechnet am Jahresende nicht hoch und erkennt Ausgleich', () => {
    const a = positionsAmpel({
      plan, ist: amounts({ '0812': 90000, '0831': 1100, '0835': 50000 }),
      von: '2026-01-01', bis: '2026-12-31', heuteISO: '2027-01-15', schwellePct: 20,
    });
    expect(a.zeitanteil).toBe(1);
    expect(a.zeilen.find((x) => x.code === '0831')!.status).toBe('gelb');
    expect(a.ausgleichMoeglich).toBe(true);
  });
});

describe('Änderungsantrag', () => {
  const e = {
    fkz: '46SK0267X', zuwendungsempfaenger: 'WIN.DN GmbH', datumISO: '2026-12-04',
    planA: AZA_PLAN_VERSIONS.aenderung_2025_12_personal, planALabel: 'Änderung 12/2025',
    planB: AZA_PLAN_VERSIONS.aenderung_2026_11_uebertrag, planBLabel: 'Übertrag 11/2026 <neu>',
    begruendungen: ['vergabe', 'uebertrag'] as const, freitext: '', istJeJahr: {},
  };
  it('erkennt kostenneutrale Verschiebung und übernimmt Begründungen', () => {
    const d = buildAenderungsantrag({ ...e, begruendungen: [...e.begruendungen] });
    expect(d.kostenneutral).toBe(true);
    expect(d.zeilen.length).toBe(4);
    expect(d.absaetze.join(' ')).toContain('Transformations-Booster');
    expect(d.absaetze.join(' ')).toContain('kostenneutral');
  });
  it('maskiert Freitexte im Dokument', () => {
    const html = aenderungsantragHtml({ ...e, begruendungen: [] });
    expect(html).toContain('Übertrag 11/2026 &lt;neu&gt;');
  });
});

describe('Lohnabgleich', () => {
  it('erkennt Spalten, Kopfzeile und Monatsformate', () => {
    const rows = [
      ['Arbeitgeberkosten Q3 2026'],
      [],
      ['Mitarbeiter', 'Monat', 'AG-Brutto', 'SV-AG-Anteil', 'Gesamtkosten AG'],
      ['Guth, Lena', 'Juli 2026', '4.000,00', '740,00', '4.740,00'],
      ['Guth, Lena', '08/2026', 4000, 740, 4740],
      ['Neue Person', '2026-08', 1000, 180, ''],
      ['Summe', '', 9000, 1660, 10660],
    ];
    const k = findeKopfzeile(rows);
    expect(k).toBe(2);
    const z = erkenneLohnSpalten(rows[k]);
    expect(z).toMatchObject({ mitarbeiter: 0, monat: 1, brutto: 2, sv: 3, gesamt: 4 });
    const lohn = parseLohnZeilen(rows, k, z);
    expect(lohn).toHaveLength(3);
    expect(lohn[0]).toMatchObject({ jahr: 2026, monat: 7, gesamt: 4740 });
    expect(lohn[2].gesamt).toBe(1180);
    expect(parseMonat(46204)).toEqual({ jahr: 2026, monat: 7 });
    expect(parseMonat(9, 2026)).toEqual({ jahr: 2026, monat: 9 });
  });
  it('vergleicht mit Personalbuchungen und findet Lücken', () => {
    const personal = [
      { id: 1, mitarbeiter: 'Lena Guth', jahr: 2026, monat: 7, agKosten: 4740 },
      { id: 2, mitarbeiter: 'Lena Guth', jahr: 2026, monat: 8, agKosten: 4700 },
      { id: 3, mitarbeiter: 'Lea Fischöder', jahr: 2026, monat: 8, agKosten: 1100 },
    ] as PersonalEintrag[];
    const lohn = [
      { mitarbeiter: 'Guth, Lena', jahr: 2026, monat: 7, brutto: 4000, sv: 740, gesamt: 4740, sachkosten: 0 },
      { mitarbeiter: 'Guth, Lena', jahr: 2026, monat: 8, brutto: 4000, sv: 740, gesamt: 4740, sachkosten: 0 },
      { mitarbeiter: 'Neue Person', jahr: 2026, monat: 8, brutto: 1000, sv: 180, gesamt: 1180, sachkosten: 0 },
    ];
    const r = lohnAbgleich({ lohn, personal, stamm: [] });
    expect(r.map((x) => x.status).sort()).toEqual(['abweichung', 'fehlt_dashboard', 'fehlt_lohn', 'ok']);
    expect(r.find((x) => x.status === 'abweichung')!.delta).toBe(40);
  });
  it('ordnet Namen tolerant zu', () => {
    expect(gleichePerson('Guth, Lena', 'Lena Guth')).toBe(true);
    expect(gleichePerson('Lea Müller', 'Lena Müller')).toBe(false);
    expect(gleichePerson('Christian von Styp-Rekowski', 'von Styp-Rekowski')).toBe(true);
  });
});

describe('ZA-Prüfprotokoll', () => {
  it('rechnet Zeile 19 der Seed-ZAs nach und erzeugt einen Vermerk', () => {
    const za = SEED_ZAHLUNGSANFORDERUNGEN[0];
    const p = pruefeZa({
      za, zas: SEED_ZAHLUNGSANFORDERUNGEN, personal: [], rechnungen: [], stamm: [], mittelabrufe: [],
      vorsteuerabzugsberechtigt: false,
    });
    expect(p.schritte).toHaveLength(5);
    expect(p.schritte[2].status).toBe('ok');
    expect(p.schritte[0].status).toBe('hinweis'); // keine Dashboard-Belege
    const html = zaPruefvermerkHtml(p, '46SK0267X', 'A. Prüfer', '2026-12-04');
    expect(html).toContain('Prüfvermerk');
    expect(html.match(/<h2>/g)).toHaveLength(5);
  });
});

describe('Unterausschöpfung', () => {
  it('warnt bei geringem Abfluss nach einem Viertel der Laufzeit', () => {
    const a = positionsAmpel({
      plan: { '0812': 100000, '0817': 0, '0820': 0, '0831': 0, '0835': 0, '0843': 0 },
      ist: { '0812': 10000, '0817': 0, '0820': 0, '0831': 0, '0835': 0, '0843': 0 },
      von: '2026-01-01', bis: '2026-12-31', heuteISO: '2026-07-01',
    });
    expect(a.zeilen[0].status).toBe('gelb');
    expect(a.unterausschoepfung).toBe(1);
    expect(a.aenderungsantragEmpfohlen).toBe(false);
  });
});
