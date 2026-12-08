import { describe, it, expect } from 'vitest';
import {
  MARKE_ANFANG, MARKE_ENDE, NOTIZEN_ANFANG, NOTIZEN_ENDE,
  liesNotiz, baueNotiz, normalisiereText,
} from './notiz';

const verw = ['mid_uid', 'status'];

describe('liesNotiz', () => {
  it('CRLF und BOM', () => {
    const t = '﻿---\r\nstatus: aktiv\r\n---\r\n' + NOTIZEN_ANFANG + '\r\nx\r\n' + NOTIZEN_ENDE;
    const r = liesNotiz(t);
    expect(r.notizen).toBe('x');
    expect(r.fm).toEqual({ status: 'aktiv' });
    expect(r.fmFehler).toBe(false);
  });
  it('kaputtes YAML', () => {
    const r = liesNotiz('---\nstatus: [offen\n---\n');
    expect(r.fmFehler).toBe(true);
    expect(r.fm).toEqual({});
  });
  it('Frontmatter, das kein Objekt ist, ist ein Fehler', () => {
    expect(liesNotiz('---\njust text\n---\n').fmFehler).toBe(true);
    expect(liesNotiz('---\n- a\n- b\n---\n').fmFehler).toBe(true);
  });
  it('nicht geschlossenes Frontmatter ist ein Fehler', () => {
    expect(liesNotiz('---\nstatus: aktiv\n').fmFehler).toBe(true);
  });
  it('ohne Frontmatter: leer, kein Fehler', () => {
    const r = liesNotiz('Nur Text\n');
    expect(r).toEqual({ fm: {}, fmFehler: false, markenFehler: false, notizen: null });
  });
  it('leeres Frontmatter', () => {
    expect(liesNotiz('---\n---\nText')).toEqual({ fm: {}, fmFehler: false, markenFehler: false, notizen: null });
  });
  it('Datum bleibt Zeichenkette', () => {
    expect(liesNotiz('---\nfrist: 2026-12-12\n---\n').fm.frist).toBe('2026-12-12');
  });
  it('geleerter Wert ist null', () => {
    expect(liesNotiz('---\nfrist:\n---\n').fm.frist).toBeNull();
  });
  it('Notizen werden getrimmt; fehlende Marken ergeben null', () => {
    expect(liesNotiz(`${NOTIZEN_ANFANG}\n\n  a\n\n${NOTIZEN_ENDE}`).notizen).toBe('a');
    expect(liesNotiz(`${NOTIZEN_ANFANG}\nohne Ende`).notizen).toBeNull();
  });
});

describe('baueNotiz', () => {
  it('neue Notiz hat Frontmatter, generierten Bereich und Notizen', () => {
    const t = baueNotiz({ alt: null, fm: { mid_uid: 'u', status: 'aktiv' }, verwaltet: verw, generiert: 'GEN', notizen: 'n' });
    expect(t).toBe(
      `---\nmid_uid: u\nstatus: aktiv\n---\n${MARKE_ANFANG}\nGEN\n${MARKE_ENDE}\n\n## Notizen\n\n${NOTIZEN_ANFANG}\nn\n${NOTIZEN_ENDE}\n`,
    );
  });
  it('notizen null: kein Notizen-Bereich', () => {
    const t = baueNotiz({ alt: null, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'GEN', notizen: null });
    expect(t).not.toContain('## Notizen');
    expect(t).not.toContain(NOTIZEN_ANFANG);
    expect(t.endsWith(`${MARKE_ENDE}\n`)).toBe(true);
  });
  it('erhält freien Text und fremde Eigenschaften', () => {
    const alt = baueNotiz({ alt: null, fm: { mid_uid: 'u', status: 'aktiv' }, verwaltet: verw, generiert: 'ALT', notizen: 'n' })
      .replace('---\n', '---\neigene: ja\n') + '\n\nMein Text\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u', status: 'kritisch' }, verwaltet: verw, generiert: 'NEU', notizen: 'n2' });
    expect(neu).toContain('Mein Text');
    expect(neu).toContain('NEU');
    expect(neu).not.toContain('ALT');
    expect(liesNotiz(neu).fm).toMatchObject({ status: 'kritisch', eigene: 'ja' });
    expect(liesNotiz(neu).notizen).toBe('n2');
  });
  it('vereinigte Schlüssel: vorhandene Werte bleiben (Reihenfolge, ohne Doppelte), neue kommen dazu', () => {
    const v = ['mid_uid', 'aliases', 'tags'];
    const alt = '---\nmid_uid: u\naliases:\n  - Alter Titel\n  - Mein Alias\ntags:\n  - projekt/wichtig\n  - mid-pct/aufgabe\n---\n';
    const fm = { mid_uid: 'u', aliases: ['Neuer Titel'], tags: ['mid-pct/aufgabe'] };
    const neu = liesNotiz(baueNotiz({ alt, fm, verwaltet: v, vereinigen: ['aliases', 'tags'], generiert: 'G', notizen: null })).fm;
    expect(neu.aliases).toEqual(['Alter Titel', 'Mein Alias', 'Neuer Titel']);
    expect(neu.tags).toEqual(['projekt/wichtig', 'mid-pct/aufgabe']);
    // Tags als Text (auch mit Komma/Leerzeichen), Alias als Text, leere Werte
    const alt2 = '---\nmid_uid: u\naliases: Mein Alias\ntags: projekt, wichtig mid-pct/aufgabe\n---\n';
    const neu2 = liesNotiz(baueNotiz({ alt: alt2, fm, verwaltet: v, vereinigen: ['aliases', 'tags'], generiert: 'G', notizen: null })).fm;
    expect(neu2.aliases).toEqual(['Mein Alias', 'Neuer Titel']);
    expect(neu2.tags).toEqual(['projekt', 'wichtig', 'mid-pct/aufgabe']);
    const neu3 = liesNotiz(baueNotiz({ alt: '---\nmid_uid: u\ntags:\naliases:\n---\n', fm, verwaltet: v, vereinigen: ['aliases', 'tags'], generiert: 'G', notizen: null })).fm;
    expect(neu3).toMatchObject({ aliases: ['Neuer Titel'], tags: ['mid-pct/aufgabe'] });
  });
  it('verwaltete Schlüssel stehen zuerst', () => {
    const alt = '---\neigene: ja\nstatus: alt\n---\nText\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u', status: 'neu' }, verwaltet: verw, generiert: 'G', notizen: null });
    expect(neu.startsWith('---\nmid_uid: u\nstatus: neu\neigene: ja\n---\n')).toBe(true);
  });
  it('verwalteter Schlüssel ohne Wert wird entfernt, undefined ausgelassen', () => {
    const alt = '---\nstatus: alt\neigene: ja\n---\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u', status: undefined }, verwaltet: verw, generiert: 'G', notizen: null });
    expect(liesNotiz(neu).fm).toEqual({ mid_uid: 'u', eigene: 'ja' });
  });
  it('null wird als leerer Wert geschrieben', () => {
    const neu = baueNotiz({ alt: null, fm: { mid_uid: 'u', frist: null }, verwaltet: ['mid_uid', 'frist'], generiert: 'G', notizen: null });
    expect(neu).toContain('\nfrist:\n');
    expect(liesNotiz(neu).fm.frist).toBeNull();
  });
  it('Datum und Text mit Doppelpunkt überstehen die Runde', () => {
    const fm = { mid_uid: 'u', frist: '2026-12-12', titel: 'A: B #1', lang: 'x'.repeat(200) };
    const neu = baueNotiz({ alt: null, fm, verwaltet: Object.keys(fm), generiert: 'G', notizen: null });
    expect(liesNotiz(neu).fm).toEqual(fm);
    expect(neu).not.toMatch(/lang: >|lang:\n/);
  });
  it('fehlende Marken: Bereiche werden angefügt, Text bleibt', () => {
    const alt = '---\neigene: ja\n---\nMein Text\nzweite Zeile\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'G', notizen: 'n' });
    expect(neu).toContain('Mein Text\nzweite Zeile\n');
    const rest = neu.slice(neu.indexOf('Mein Text'));
    expect(rest.startsWith('Mein Text\nzweite Zeile\n\n' + MARKE_ANFANG)).toBe(true);
    expect(liesNotiz(neu).notizen).toBe('n');
    expect(neu.indexOf(MARKE_ANFANG)).toBeLessThan(neu.indexOf(NOTIZEN_ANFANG));
  });
  it('alt ohne Frontmatter: Frontmatter wird davorgesetzt', () => {
    const neu = baueNotiz({ alt: 'Freier Text\n', fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'G', notizen: null });
    expect(neu.startsWith('---\nmid_uid: u\n---\nFreier Text\n')).toBe(true);
  });
  it('Text zwischen und um die Bereiche bleibt zeichengleich', () => {
    const alt = `---\nmid_uid: u\n---\nVorher  \n${MARKE_ANFANG}\nALT\n${MARKE_ENDE}\nMitte\t\n## Notizen\n${NOTIZEN_ANFANG}\nx\n${NOTIZEN_ENDE}\nNachher  \n`;
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: '$& NEU', notizen: 'y' });
    expect(neu).toBe(`---\nmid_uid: u\n---\nVorher  \n${MARKE_ANFANG}\n$& NEU\n${MARKE_ENDE}\nMitte\t\n## Notizen\n${NOTIZEN_ANFANG}\ny\n${NOTIZEN_ENDE}\nNachher  \n`);
  });
  it('notizen null lässt vorhandenen Notizen-Bereich unberührt', () => {
    const alt = `---\nmid_uid: u\n---\n${MARKE_ANFANG}\nA\n${MARKE_ENDE}\n${NOTIZEN_ANFANG}\nmeins\n${NOTIZEN_ENDE}\n`;
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'B', notizen: null });
    expect(liesNotiz(neu).notizen).toBe('meins');
  });
  it('endet mit genau einem Zeilenumbruch', () => {
    const alt = '---\nmid_uid: u\n---\nText\n\n\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'G', notizen: null });
    expect(neu).toMatch(/[^\n]\n$/);
  });
  it('idempotent', () => {
    const a = { fm: { mid_uid: 'u', status: 'aktiv' }, verwaltet: verw, generiert: 'G', notizen: 'n' };
    const eins = baueNotiz({ alt: null, ...a });
    expect(baueNotiz({ alt: eins, ...a })).toBe(eins);
  });
  it('fehlerhafte Eigenschaften in alt: Fehler statt stillem Verlust', () => {
    const alt = '---\nstatus: [offen\n---\nText\n';
    expect(() => baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'G', notizen: null }))
      .toThrow('Eigenschaften fehlerhaft');
  });
  it('CRLF in alt wird normalisiert', () => {
    const alt = '---\r\nmid_uid: u\r\n---\r\nText\r\n';
    const neu = baueNotiz({ alt, fm: { mid_uid: 'u' }, verwaltet: verw, generiert: 'G', notizen: null });
    expect(neu).not.toContain('\r');
    expect(neu).toContain('Text');
  });
});

describe('beschädigte Marken', () => {
  const F = { mid_uid: 'u' };
  const bau = (alt: string) => () => baueNotiz({ alt, fm: F, verwaltet: verw, generiert: 'G', notizen: 'n' });
  const fall: [string, string][] = [
    ['generiertes Paar einseitig', `Text\n${MARKE_ANFANG}\nalt\nMehr Text\n`],
    ['Notizen-Paar einseitig', `Text\n${NOTIZEN_ANFANG}\nmeins\n`],
    ['Paar doppelt', `${MARKE_ANFANG}\na\n${MARKE_ENDE}\nT\n${MARKE_ANFANG}\nb\n${MARKE_ENDE}\n`],
    ['Notizen-Paar doppelt', `${NOTIZEN_ANFANG}\na\n${NOTIZEN_ENDE}\n${NOTIZEN_ANFANG}\nb\n${NOTIZEN_ENDE}\n`],
    ['generiertes Paar vertauscht', `${MARKE_ENDE}\nx\n${MARKE_ANFANG}\n`],
    ['Notizen-Paar vertauscht', `${NOTIZEN_ENDE}\nx\n${NOTIZEN_ANFANG}\n`],
  ];
  it.each(fall)('baueNotiz wirft: %s', (_n, rumpf) => {
    expect(bau('---\nmid_uid: u\n---\n' + rumpf)).toThrow('Markierungen beschädigt');
  });
  it.each(fall)('liesNotiz meldet markenFehler ohne Fehler: %s', (_n, rumpf) => {
    const r = liesNotiz('---\nmid_uid: u\n---\n' + rumpf);
    expect(r.markenFehler).toBe(true);
    expect(r.fmFehler).toBe(false);
  });
  it('liesNotiz: Notizen null bei beschädigtem Notizen-Paar', () => {
    expect(liesNotiz(`${NOTIZEN_ANFANG}\nmeins\n`).notizen).toBeNull();
  });
  it('intakte Marken: kein markenFehler', () => {
    const t = baueNotiz({ alt: null, fm: F, verwaltet: verw, generiert: 'G', notizen: 'n' });
    expect(liesNotiz(t).markenFehler).toBe(false);
    expect(liesNotiz('Nur Text').markenFehler).toBe(false);
  });
});

describe('normalisiereText', () => {
  it('CRLF, Zeilenende-Leerzeichen, Trim', () => {
    expect(normalisiereText('  a  \r\nb\t\r\n\r\n')).toBe('a\nb');
  });
});
