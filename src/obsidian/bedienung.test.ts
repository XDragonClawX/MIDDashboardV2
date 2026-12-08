import { describe, it, expect } from 'vitest';
import {
  behalteWahl, dashboardEntscheidungen, ohneEntschiedene, gruppiereVorschau, istUnveraendert, ladeAnzahl, ladeProtokoll, liesZuletzt, speicherSchritt, speicherText, statusZeile,
  uebernahmeAnzahl, vorschauFeld, zeigeWert, zeitDE,
} from './bedienung';
import type { Aenderung, Konflikt, LadePlan, Manifest, SpeicherPlan } from './abgleich';
import type { Task } from '../types';

const aend = (o: Partial<Aenderung> = {}): Aenderung => ({
  uid: 'a-42', typ: 'aufgabe', id: 42, titel: 'Sachbericht', pfad: 'Aufgaben/A-42 Sachbericht.md',
  feld: 'status', alt: 'offen', neu: 'erledigt', ...o,
});
const konflikt = (o: Partial<Konflikt> = {}): Konflikt => ({
  ...aend({ uid: 'v-7', typ: 'vergabe', id: 7, titel: 'Messtechnik', feld: 'status', alt: 'Angebotsphase', neu: 'Zuschlag' }),
  dashboard: 'Prüfung', ...o,
});
const neueAufgabe = { pfad: 'Aufgaben/Presse.md', task: { title: 'Pressetermin' } as Omit<Task, 'id' | 'createdAt'> };
const plan = (o: Partial<LadePlan> = {}): LadePlan => ({ aenderungen: [], konflikte: [], neu: [], hinweise: [], ...o });

describe('zeigeWert', () => {
  it('formatiert Datum, Wahrheitswert, Liste, leer, Prozent und Rhythmus', () => {
    expect(zeigeWert('frist', '2026-12-15')).toBe('15.12.2026');
    expect(zeigeWert('erledigt', true)).toBe('ja');
    expect(zeigeWert('erledigt', false)).toBe('nein');
    expect(zeigeWert('kategorien', ['Gremien', 'Presse'])).toBe('Gremien, Presse');
    expect(zeigeWert('frist', null)).toBe('—');
    expect(zeigeWert('kategorien', [])).toBe('—');
    expect(zeigeWert('erfolgswahrscheinlichkeit', 60)).toBe('60 %');
    expect(zeigeWert('wiederholung', 'monatlich')).toBe('monatlich');
    expect(zeigeWert('wiederholung', 'zweiwoechentlich')).toBe('alle 2 Wochen');
  });
  it('kürzt lange Texte und fasst Leerraum zusammen', () => {
    const w = zeigeWert('notizen', `Zeile\n\n${'x'.repeat(100)}`);
    expect(w.length).toBe(80);
    expect(w.startsWith('Zeile x')).toBe(true);
    expect(w.endsWith('…')).toBe(true);
  });
});

describe('Vorschau', () => {
  it('hebt Leeren als „wird geleert“ hervor', () => {
    expect(vorschauFeld(aend({ feld: 'frist', alt: '2026-12-12', neu: null }))).toEqual({
      feld: 'frist', label: 'Frist', alt: '12.12.2026', neu: 'wird geleert', geleert: true,
    });
    expect(vorschauFeld(aend()).geleert).toBe(false);
  });
  it('gruppiert je Kategorie in TYPEN-Reihenfolge, Felder je Eintrag, neue Aufgaben bei Aufgaben', () => {
    const g = gruppiereVorschau(plan({
      aenderungen: [
        aend({ feld: 'status' }), aend({ feld: 'frist', alt: '2026-12-12', neu: '2026-12-15' }),
        aend({ uid: 'uc-3', typ: 'usecase', id: 3, titel: 'Kreislauf-Fasern', feld: 'reifegrad', alt: 'Konzept', neu: 'Prototyp' }),
      ],
      neu: [neueAufgabe],
    }));
    expect(g.map((x) => x.label)).toEqual(['Use Cases', 'Aufgaben']);
    expect(g[1].eintraege).toHaveLength(1);
    expect(g[1].eintraege[0].name).toBe('A-42 „Sachbericht“');
    expect(g[1].eintraege[0].felder.map((f) => `${f.label}: ${f.alt} → ${f.neu}`)).toEqual([
      'Status: offen → erledigt', 'Frist: 12.12.2026 → 15.12.2026',
    ]);
    expect(g[1].neu).toEqual([neueAufgabe]);
  });
  it('nur neue Aufgaben ergeben die Gruppe Aufgaben', () => {
    expect(gruppiereVorschau(plan({ neu: [neueAufgabe] })).map((x) => x.typ)).toEqual(['aufgabe']);
  });
  it('zählt Angebot und Übernahme getrennt (Konflikte nur bei Wahl Obsidian)', () => {
    const p = plan({ aenderungen: [aend()], konflikte: [konflikt()], neu: [neueAufgabe] });
    expect(ladeAnzahl(p)).toBe(3);
    expect(uebernahmeAnzahl(p, {})).toBe(2);
    expect(uebernahmeAnzahl(p, { 'v-7:status': 'obsidian' })).toBe(3);
    expect(ladeProtokoll(p, { 'v-7:status': 'obsidian' })).toBe(
      '3 Änderungen aus Obsidian übernommen (2 Felder, 1 neue Aufgabe, 1 Konflikt, davon 1 für Obsidian entschieden)',
    );
    expect(ladeProtokoll(plan({ aenderungen: [aend()] }), {})).toBe('1 Änderung aus Obsidian übernommen (1 Feld, 0 neue Aufgaben)');
  });
});

describe('Entscheidungen beim Laden', () => {
  const k1 = konflikt();
  const k2 = konflikt({ uid: 'uc-3', typ: 'usecase', id: 3, titel: 'Kreislauf-Fasern', feld: 'reifegrad', neu: 'Pilot', dashboard: 'Konzept' });
  const p = plan({ aenderungen: [aend()], konflikte: [k1, k2], neu: [neueAufgabe] });

  it('merkt nur die für das Dashboard entschiedenen Konflikte (auch die Voreinstellung) mit Obsidian-Wert', () => {
    expect(dashboardEntscheidungen(p, { 'uc-3:reifegrad': 'obsidian' })).toEqual({ 'v-7:status': 'Zuschlag' });
    expect(dashboardEntscheidungen(p, {})).toEqual({ 'v-7:status': 'Zuschlag', 'uc-3:reifegrad': 'Pilot' });
  });
  it('blendet entschiedene Felder aus, solange der Obsidian-Wert gleich ist', () => {
    const rest = ohneEntschiedene(p, { 'v-7:status': 'Zuschlag' });
    expect(rest.konflikte).toEqual([k2]);
    expect(rest.aenderungen).toHaveLength(1);
    expect(rest.neu).toEqual([neueAufgabe]);
    expect(ladeAnzahl(ohneEntschiedene(plan({ konflikte: [k1] }), { 'v-7:status': 'Zuschlag' }))).toBe(0);
  });
  it('zählt ein entschiedenes Feld wieder, wenn es in Obsidian erneut geändert wurde', () => {
    const neu = plan({ konflikte: [konflikt({ neu: 'Abgeschlossen' })] });
    expect(ladeAnzahl(ohneEntschiedene(neu, { 'v-7:status': 'Zuschlag' }))).toBe(1);
  });
  it('Listenwerte werden nach Inhalt verglichen', () => {
    const a = aend({ feld: 'kategorien', alt: ['A'], neu: ['A', 'B'] });
    expect(ohneEntschiedene(plan({ aenderungen: [a] }), { 'a-42:kategorien': ['A', 'B'] }).aenderungen).toEqual([]);
  });
  it('behält die Auswahl nur für noch bestehende Konflikte', () => {
    expect(behalteWahl(plan({ konflikte: [k1] }), { 'v-7:status': 'obsidian', 'uc-3:reifegrad': 'obsidian' })).toEqual({ 'v-7:status': 'obsidian' });
  });
});

describe('Speichern', () => {
  const manifest: Manifest = { version: 1, gespeichertAm: 'alt', eintraege: { u: { typ: 'aufgabe', pfad: 'Aufgaben/x.md', basis: { status: 'offen' } } } };
  const sp = (o: Partial<SpeicherPlan> = {}): SpeicherPlan => ({
    schreiben: [{ pfad: '_System/abgleich.json', inhalt: '{}' }], verschieben: [],
    manifest: { ...manifest, gespeichertAm: 'neu' }, ungeladen: 0, zaehler: { neu: 0, aktualisiert: 0, archiviert: 0 }, hinweise: [], ...o,
  });
  it('Meldungstext', () => {
    expect(speicherText({ aktualisiert: 37, neu: 2, archiviert: 1 })).toBe('37 Notizen aktualisiert, 2 neu, 1 archiviert');
  });
  it('erkennt „nichts zu tun“ (nur Manifest mit gleichen Einträgen)', () => {
    expect(istUnveraendert(sp(), manifest)).toBe(true);
    expect(istUnveraendert(sp({ schreiben: [{ pfad: 'a.md', inhalt: '' }, { pfad: '_System/abgleich.json', inhalt: '' }] }), manifest)).toBe(false);
    expect(istUnveraendert(sp({ verschieben: [{ von: 'a.md', nach: '_Archiv/a.md' }] }), manifest)).toBe(false);
    expect(istUnveraendert(sp({ manifest: { ...manifest, eintraege: {} } }), manifest)).toBe(false);
  });
});

describe('Status', () => {
  const jetzt = new Date(2026, 11, 8, 15, 0);
  it('Uhrzeit am selben Tag, sonst mit Datum', () => {
    expect(zeitDE(new Date(2026, 11, 8, 14, 32).toISOString(), jetzt)).toBe('14:32');
    expect(zeitDE(new Date(2026, 11, 7, 9, 5).toISOString(), jetzt)).toBe('07.12. 09:05');
    expect(zeitDE('kaputt', jetzt)).toBe('');
  });
  it('Statuszeile je Zustand', () => {
    const g = { gespeichert: new Date(2026, 11, 8, 14, 32).toISOString() };
    expect(statusZeile('bereit', g, null, jetzt)).toBe('Obsidian · gespeichert 14:32');
    expect(statusZeile('bereit', {}, null, jetzt)).toBe('Obsidian · bereit');
    expect(statusZeile('bereit', g, 'archiv', jetzt)).toBe('Automatik pausiert – bitte manuell speichern');
    expect(statusZeile('bereit', g, 'abgleichsdatei', jetzt)).toBe('Automatik pausiert – Abgleichsdatei unlesbar');
    expect(statusZeile('freigabe-noetig', g, null, jetzt)).toBe('Obsidian · Freigabe nötig');
    expect(statusZeile('nicht-eingerichtet', {}, null, jetzt)).toBe('Obsidian · nicht eingerichtet');
    expect(statusZeile('nicht-unterstuetzt', {}, null, jetzt)).toBe('Obsidian-Abgleich geht in Chrome oder Edge');
  });
  it('liest gemerkte Zeitpunkte robust', () => {
    expect(liesZuletzt('{"gespeichert":"2026-12-08T14:32:00Z","geladen":5}')).toEqual({ gespeichert: '2026-12-08T14:32:00Z' });
    expect(liesZuletzt('kaputt')).toEqual({});
    expect(liesZuletzt(null)).toEqual({});
    expect(liesZuletzt('null')).toEqual({});
  });
});

describe('speicherSchritt', () => {
  const basis = { zustand: 'lesbar' as const, ungeladen: 0, archiviert: 0, unveraendert: false };
  it('Automatik: unlesbare Abgleichsdatei pausiert, vor allem anderen', () => {
    expect(speicherSchritt({ ...basis, zustand: 'unlesbar', ungeladen: 2 }, { automatisch: true })).toEqual({ art: 'pause', grund: 'abgleichsdatei' });
    expect(speicherSchritt({ ...basis, zustand: 'fehlt' }, { automatisch: true })).toEqual({ art: 'ausfuehren' });
  });
  it('Automatik: ungeladen → warten, archivieren → pausieren, unverändert → aktuell', () => {
    expect(speicherSchritt({ ...basis, ungeladen: 2, archiviert: 1 }, { automatisch: true })).toEqual({ art: 'warten', anzahl: 2 });
    expect(speicherSchritt({ ...basis, archiviert: 1 }, { automatisch: true })).toEqual({ art: 'pause', grund: 'archiv' });
    expect(speicherSchritt({ ...basis, unveraendert: true }, { automatisch: true })).toEqual({ art: 'aktuell' });
    // Automatik fragt nie, auch nicht nach Bestätigungen aus einem früheren Dialog
    expect(speicherSchritt({ ...basis, archiviert: 1 }, { automatisch: true, archivOk: 1 })).toEqual({ art: 'pause', grund: 'archiv' });
  });
  it('manuell: unlesbare Abgleichsdatei fragt zuerst, danach die übrigen Rückfragen', () => {
    const x = { ...basis, zustand: 'unlesbar' as const, ungeladen: 1, archiviert: 2 };
    expect(speicherSchritt(x, {})).toEqual({ art: 'rueckfrage', frage: { art: 'abgleichsdatei', anzahl: 0 } });
    expect(speicherSchritt(x, { abgleichsdateiOk: true })).toEqual({ art: 'rueckfrage', frage: { art: 'ungeladen', anzahl: 1 } });
    expect(speicherSchritt(x, { abgleichsdateiOk: true, pruefeUngeladen: false })).toEqual({ art: 'rueckfrage', frage: { art: 'archiv', anzahl: 2 } });
    expect(speicherSchritt(x, { abgleichsdateiOk: true, pruefeUngeladen: false, archivOk: 2 })).toEqual({ art: 'ausfuehren' });
  });
  it('manuell: fehlende Abgleichsdatei fragt nicht; unverändert → aktuell', () => {
    expect(speicherSchritt({ ...basis, zustand: 'fehlt' }, {})).toEqual({ art: 'ausfuehren' });
    expect(speicherSchritt({ ...basis, unveraendert: true }, {})).toEqual({ art: 'aktuell' });
    expect(speicherSchritt({ ...basis, archiviert: 3 }, { archivOk: 2 })).toEqual({ art: 'rueckfrage', frage: { art: 'archiv', anzahl: 3 } });
  });
});
