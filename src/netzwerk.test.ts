import { describe, it, expect } from 'vitest';
import { SEED_PARTNER, SEED_USECASES } from './data';
import { checkupFortschritt, empfehlungenAlsAufgaben, kontaktStatus, matchVorschlaege, pipelineTrichter, stichworte } from './netzwerk';
import type { OekoprofitCheckup, Partner } from './types';

const checkup = (over: Partial<OekoprofitCheckup>): OekoprofitCheckup => ({
  id: 1, startupName: 're.solution GmbH', berater: 'B', branche: 'Chemie', verguetungBrutto: 5000,
  protokoll1Abgegeben: false, protokoll2Abgegeben: false, abschlussReportingAbgegeben: false,
  abschlag1Freigegeben: false, abschlag2Freigegeben: false, schlusszahlungFreigegeben: false, status: 'Geplant', ...over,
});

describe('Kohorten-Pipeline', () => {
  it('erkennt Stufen über Partner, Matches und Use Cases', () => {
    const f = checkupFortschritt({
      checkups: [
        checkup({ id: 1, termin1Datum: '2026-04-10', status: 'Abgeschlossen', pitchEvent: 'DN POWER UP' }),
        checkup({ id: 2, startupName: 'Neues Startup', status: 'Geplant' }),
      ],
      partners: SEED_PARTNER, usecases: SEED_USECASES, matches: [{ industryId: 1, providerId: 4, type: 'POTENTIAL' }],
    });
    expect(f[0].kohorte).toBe('2026-Q2');
    expect(f[0].kooperation?.name).toBe('GKD Group');
    expect(f[0].useCase).not.toBeNull();
    expect(f[0].stufe).toBe('usecase');
    expect(f[1].stufe).toBe('netzwerk');
    const t = pipelineTrichter({ fortschritt: f, partners: SEED_PARTNER });
    expect(t.map((x) => x.anzahl)).toEqual([11, 1, 1, 1, 1, 1]);
  });
  it('macht aus Empfehlungen Aufgaben mit gestaffelter Frist', () => {
    const a = empfehlungenAlsAufgaben(checkup({ empfehlungen: ['Pilot mit KMU', '', 'Förderantrag prüfen'] }), '2026-12-01');
    expect(a).toHaveLength(2);
    expect(a[0].dueDate).toBe('2026-12-31');
    expect(a[0].priority).toBe('hoch');
  });
});

describe('Matching', () => {
  it('schlägt Paare nach Branche und Stichworten vor und lässt bestehende weg', () => {
    const v = matchVorschlaege({ partners: SEED_PARTNER, usecases: SEED_USECASES, matches: [] });
    expect(v.length).toBeGreaterThan(0);
    expect(v.every((x) => x.score >= 25 && x.industrie.typ === 'Industrieunternehmen')).toBe(true);
    const gkd = v.filter((x) => x.industrie.id === 1);
    expect(gkd.length).toBeLessThanOrEqual(3);
    const ohne = matchVorschlaege({ partners: SEED_PARTNER, usecases: SEED_USECASES, matches: [{ industryId: v[0].industrie.id, providerId: v[0].startup.id, type: 'POTENTIAL' }] });
    expect(ohne.some((x) => x.industrie.id === v[0].industrie.id && x.startup.id === v[0].startup.id)).toBe(false);
    expect(stichworte('Recycling von Polyester-Geweben und Recycling').has('recycl')).toBe(true);
  });
});

describe('Kontakthistorie', () => {
  it('markiert Partner ohne Kontakt seit über 60 Tagen', () => {
    const partners = [
      { id: 1, name: 'A', typ: 'Industrieunternehmen', branche: 'Papier', status: 'aktiv', datum: '2026-01-01' },
      { id: 2, name: 'B', typ: 'Industrieunternehmen', branche: 'Papier', status: 'aktiv' },
      { id: 3, name: 'C', typ: 'Industrieunternehmen', branche: 'Papier', status: 'abgelehnt' },
    ] as Partner[];
    const s = kontaktStatus({
      partners, heuteISO: '2026-12-04',
      kontakte: [{ id: 1, partnerId: 1, datum: '2026-11-20', art: 'Termin', notiz: '', naechsterSchritt: 'Angebot', faelligAm: '2026-12-10' }],
    });
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.partner.id === 1)!).toMatchObject({ tageSeit: 14, ungepflegt: false, anzahl: 1 });
    expect(s.find((x) => x.partner.id === 1)!.naechsterSchritt?.naechsterSchritt).toBe('Angebot');
    expect(s.find((x) => x.partner.id === 2)!.ungepflegt).toBe(true);
  });
});

describe('Fristen aus Kontakten', () => {
  it('übernimmt fällige nächste Schritte in die Fristenliste', async () => {
    const { collectFristen } = await import('./fristen');
    const f = collectFristen({
      zas: [], vergaben: [], oekoprofitCheckups: [], tasks: [], usecases: [], kassenschlussJahre: [], heuteISO: '2026-12-04',
      kontakte: [{ id: 7, partnerId: 1, naechsterSchritt: 'Angebot schicken', faelligAm: '2026-12-10' }], partnerNamen: { 1: 'GKD Group' },
    });
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kategorie: 'Kontakt', detail: 'Kontakt: GKD Group', targetPage: 'netzwerk' });
  });
});
