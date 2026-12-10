import { describe, it, expect } from 'vitest';
import { SEED_USECASES } from '../data';
import type { UseCase } from '../types';
import { getUseCaseSteckbrief } from '../utils';
import { erzaehlAbschnitte, hatPartnerAbschnitt, scrollFortschritt } from './abschnitte';

/**
 * Platzhalter aus `getUseCaseSteckbrief` (src/utils.ts): Die Funktion füllt leere Felder
 * mit erzeugten Ersatztexten auf. Diese Platzhalter zählen für die Erzählabschnitte als leer.
 */
const PLATZHALTER_STARTUP = 'In Matchmaking-Abstimmung';
const PLATZHALTER_LOESUNG = 'Pilotierung und technische Validierung gemeinsam mit dem Lösungspartner.';
/** Das Bearbeiten-Formular (UseCasePage) speichert ein leeres Unternehmen als diesen Text. */
const PLATZHALTER_UNTERNEHMEN = 'Noch nicht definiert';

function nurTitel(titel = 'Nur ein Titel'): UseCase {
  return {
    id: 999,
    titel,
    unternehmen: '',
    ansprechpartner: '',
    branche: '',
    reifegrad: '',
    batch: '',
    thema: '',
    risiken: '',
    politischeRelevanz: 1,
    deadline: '',
    erfolgswahrscheinlichkeit: 0,
    status: 'Pipeline',
    notizen: '',
    sharepointUrl: '',
    websiteUrl: '',
    projektbeschreibung: '',
    problemstellung: '',
    loesungsansatz: '',
    statusNextSteps: '',
    standortMehrwert: '',
  };
}

const voll = (s?: string) => !!s && s.trim().length > 0;

describe('erzaehlAbschnitte', () => {
  it('Seed „Wasserstoffbasierte …“: jeder Schlüssel genau dann, wenn sein Feld gefüllt ist', () => {
    const uc = SEED_USECASES.find(u => u.titel.startsWith('Wasserstoffbasierte'));
    expect(uc).toBeDefined();
    const erwartet = [
      voll(uc!.problemstellung) && 'problem',
      (voll(uc!.loesungsansatz) || voll(uc!.projektbeschreibung)) && 'loesung',
      (voll(uc!.unternehmen) || voll(uc!.startupPartner) || voll(uc!.loesung)) && 'partner',
      voll(uc!.statusNextSteps) && 'stand',
      voll(uc!.standortMehrwert) && 'standort',
    ].filter(Boolean);
    // Im Seed sind alle Felder gefüllt.
    expect(erwartet).toEqual(['problem', 'loesung', 'partner', 'stand', 'standort']);
    expect(erzaehlAbschnitte(uc!).map(a => a.schluessel)).toEqual(erwartet);
  });

  it('Titel und Texte stimmen, Partner ohne Text', () => {
    const uc = SEED_USECASES.find(u => u.titel.startsWith('Wasserstoffbasierte'))!;
    const sb = getUseCaseSteckbrief(uc);
    const a = erzaehlAbschnitte(uc);
    expect(a.map(x => x.titel)).toEqual([
      'Problemstellung',
      'Lösungsansatz',
      'Partner',
      'Stand & nächste Schritte',
      'Standort-Mehrwert',
    ]);
    expect(a[0].text).toBe(sb.problemstellung);
    expect(a[1].text).toBe(sb.loesungsansatz);
    expect(a[2].text).toBeUndefined();
    expect(a[3].text).toBe(sb.statusNextSteps);
    expect(a[4].text).toBe(sb.standortMehrwert);
  });

  it('alle elf Seeds liefern nur nicht-leere Texte', () => {
    for (const uc of SEED_USECASES) {
      for (const a of erzaehlAbschnitte(uc)) {
        if (a.schluessel === 'partner') expect(a.text).toBeUndefined();
        else expect(a.text?.trim().length, `${uc.titel} / ${a.schluessel}`).toBeGreaterThan(0);
      }
    }
  });

  it('Use Case nur mit Titel → keine Abschnitte, obwohl der Steckbrief Platzhalter liefert', () => {
    const uc = nurTitel();
    const sb = getUseCaseSteckbrief(uc);
    // Voraussetzung dokumentieren: getUseCaseSteckbrief liefert Platzhalter statt leerer Strings.
    expect(sb.loesungsansatz).toBe(PLATZHALTER_LOESUNG);
    expect(sb.partner).toContain(PLATZHALTER_STARTUP);
    expect(sb.problemstellung.length).toBeGreaterThan(0);
    expect(sb.statusNextSteps.length).toBeGreaterThan(0);
    expect(sb.standortMehrwert.length).toBeGreaterThan(0);
    expect(erzaehlAbschnitte(uc)).toEqual([]);
  });

  it("Text aus Leerzeichen ('   ') → Abschnitt entfällt", () => {
    const uc = { ...nurTitel(), problemstellung: '   ', standortMehrwert: 'Mehrwert für Düren' };
    expect(erzaehlAbschnitte(uc).map(a => a.schluessel)).toEqual(['standort']);
    const nurStartup = { ...nurTitel(), unternehmen: '   ', startupPartner: '  ', loesung: '  ' };
    expect(erzaehlAbschnitte(nurStartup)).toEqual([]);
  });

  it('gespeicherte Platzhalter (Bearbeiten-Formular übernimmt sie) zählen als leer', () => {
    // Das Formular füllt leere Felder mit den Steckbrief-Platzhaltern vor; Speichern schreibt sie in den Use Case.
    // So legt das Formular einen Use Case nur mit Titel an:
    const leer = { ...nurTitel(), unternehmen: PLATZHALTER_UNTERNEHMEN };
    const sb = getUseCaseSteckbrief(leer);
    const gespeichert: UseCase = {
      ...leer,
      problemstellung: sb.problemstellung,
      loesungsansatz: sb.loesungsansatz,
      statusNextSteps: sb.statusNextSteps,
      standortMehrwert: sb.standortMehrwert,
    };
    expect(gespeichert.loesungsansatz).toBe(PLATZHALTER_LOESUNG);
    expect(erzaehlAbschnitte(gespeichert)).toEqual([]);
    // Ein echter Text daneben bleibt erhalten.
    expect(erzaehlAbschnitte({ ...gespeichert, standortMehrwert: 'Echter Mehrwert' }).map(a => a.schluessel)).toEqual(['standort']);
  });

  it('Lösungsansatz fällt auf die Projektbeschreibung zurück', () => {
    const uc = { ...nurTitel(), loesungsansatz: '  ', projektbeschreibung: 'Beschreibung' };
    expect(erzaehlAbschnitte(uc)).toEqual([{ schluessel: 'loesung', titel: 'Lösungsansatz', text: 'Beschreibung' }]);
  });

  it('Partner erscheint auch nur mit Startup oder Lösung', () => {
    expect(erzaehlAbschnitte({ ...nurTitel(), startupPartner: 'S' }).map(a => a.schluessel)).toEqual(['partner']);
    expect(erzaehlAbschnitte({ ...nurTitel(), loesung: 'L' }).map(a => a.schluessel)).toEqual(['partner']);
    expect(erzaehlAbschnitte({ ...nurTitel(), unternehmen: 'U' }).map(a => a.schluessel)).toEqual(['partner']);
  });
});

describe('hatPartnerAbschnitt', () => {
  it('stimmt mit den Erzählabschnitten überein (sonst zeigt der Arbeitsbereich die Partnerboxen)', () => {
    for (const uc of SEED_USECASES) {
      expect(hatPartnerAbschnitt(uc), uc.titel).toBe(erzaehlAbschnitte(uc).some(a => a.schluessel === 'partner'));
    }
    expect(hatPartnerAbschnitt(nurTitel())).toBe(false);
    expect(hatPartnerAbschnitt({ ...nurTitel(), unternehmen: PLATZHALTER_UNTERNEHMEN, loesungWebsite: 'https://x.de' })).toBe(false);
    expect(hatPartnerAbschnitt({ ...nurTitel(), unternehmen: 'U GmbH' })).toBe(true);
  });
});

describe('scrollFortschritt', () => {
  it('liefert Werte in [0,1]', () => {
    const faelle: [number, number, number, number][] = [
      [0, 0, 1000, 0],
      [500, 0, 1000, 0.5],
      [2000, 0, 1000, 1],
      [-10, 0, 1000, 0],
      [0, 0, 0, 0],
      [5, 0, 0, 1],
    ];
    for (const [top, start, ende, soll] of faelle) {
      const ist = scrollFortschritt(top, start, ende);
      expect(Number.isFinite(ist), `${top},${start},${ende}`).toBe(true);
      expect(ist, `${top},${start},${ende}`).toBe(soll);
    }
  });

  it('Ende nicht hinter Start: bis zum Start 0, dahinter 1', () => {
    expect(scrollFortschritt(10, 100, 50)).toBe(0);
    expect(scrollFortschritt(100, 100, 50)).toBe(0);
    expect(scrollFortschritt(101, 100, 50)).toBe(1);
  });
});
