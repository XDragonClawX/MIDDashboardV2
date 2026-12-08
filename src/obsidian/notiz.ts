import { parse, stringify } from 'yaml';

// Marken im Notiztext (Obsidian-Kommentare, im Lesemodus unsichtbar)
export const MARKE_ANFANG = '%% mid-pct:anfang – Dieser Bereich wird vom Dashboard geschrieben. Änderungen hier gehen verloren. %%';
export const MARKE_ENDE = '%% mid-pct:ende %%';
export const NOTIZEN_ANFANG = '%% mid-pct:notizen-anfang %%';
export const NOTIZEN_ENDE = '%% mid-pct:notizen-ende %%';

export interface NotizTeile {
  fm: Record<string, unknown>;
  fmFehler: boolean;
  /** Markenpaar nur halb vorhanden, doppelt oder in falscher Reihenfolge */
  markenFehler: boolean;
  notizen: string | null;
}

/** CRLF→LF, Leerzeichen am Zeilenende weg, getrimmt. */
export function normalisiereText(s: string): string {
  return s.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
}

// BOM weg, Zeilenenden vereinheitlichen
function vorbereiten(text: string): string {
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

interface Zerlegt {
  fm: Record<string, unknown>;
  fmFehler: boolean;
  /** Text nach dem Frontmatter (ohne Frontmatter: der ganze Text) */
  rumpf: string;
}

function zerlege(text: string): Zerlegt {
  const t = vorbereiten(text);
  if (!t.startsWith('---\n') && t !== '---') return { fm: {}, fmFehler: false, rumpf: t };
  // Schlusszeile `---` suchen, ab dem Zeilenumbruch hinter der ersten
  const ende = /\n---[ \t]*(?=\n|$)/g;
  ende.lastIndex = 3;
  const m = ende.exec(t);
  if (!m) return { fm: {}, fmFehler: true, rumpf: t };
  const yamlText = t.slice(4, m.index);
  const rest = t.slice(m.index + m[0].length);
  const rumpf = rest.startsWith('\n') ? rest.slice(1) : rest;
  try {
    // core-Schema: Datumswerte bleiben Zeichenketten
    const wert: unknown = parse(yamlText, { schema: 'core' });
    if (wert === null || wert === undefined) return { fm: {}, fmFehler: false, rumpf };
    if (typeof wert !== 'object' || Array.isArray(wert)) return { fm: {}, fmFehler: true, rumpf };
    return { fm: wert as Record<string, unknown>, fmFehler: false, rumpf };
  } catch {
    return { fm: {}, fmFehler: true, rumpf };
  }
}

function zaehle(text: string, marke: string): number {
  return text.split(marke).length - 1;
}

// 'fehlt' = keine Marke, 'ok' = genau ein Paar in richtiger Reihenfolge, sonst 'defekt'
function pruefePaar(text: string, anfang: string, ende: string): 'fehlt' | 'ok' | 'defekt' {
  const na = zaehle(text, anfang);
  const ne = zaehle(text, ende);
  if (na === 0 && ne === 0) return 'fehlt';
  if (na !== 1 || ne !== 1) return 'defekt';
  return text.indexOf(anfang) < text.indexOf(ende) ? 'ok' : 'defekt';
}

// Bereich zwischen zwei Marken: [Start der Anfangsmarke, Ende der Endmarke) oder null
function findeBereich(text: string, anfang: string, ende: string): [number, number] | null {
  if (pruefePaar(text, anfang, ende) !== 'ok') return null;
  return [text.indexOf(anfang), text.indexOf(ende) + ende.length];
}

export function liesNotiz(text: string): NotizTeile {
  const { fm, fmFehler, rumpf } = zerlege(text);
  const markenFehler =
    pruefePaar(rumpf, MARKE_ANFANG, MARKE_ENDE) === 'defekt' ||
    pruefePaar(rumpf, NOTIZEN_ANFANG, NOTIZEN_ENDE) === 'defekt';
  const b = findeBereich(rumpf, NOTIZEN_ANFANG, NOTIZEN_ENDE);
  const notizen = b ? rumpf.slice(b[0] + NOTIZEN_ANFANG.length, b[1] - NOTIZEN_ENDE.length).trim() : null;
  return { fm, fmFehler, markenFehler, notizen };
}

// Bereich ersetzen oder – ohne Marken – ans Ende hängen; übriger Text bleibt unberührt
function setzeBereich(rumpf: string, anfang: string, ende: string, inhalt: string, kopf = ''): string {
  const block = `${anfang}\n${inhalt}\n${ende}`;
  const b = findeBereich(rumpf, anfang, ende);
  if (b) return rumpf.slice(0, b[0]) + block + rumpf.slice(b[1]);
  const trenner = rumpf === '' ? '' : rumpf.endsWith('\n\n') ? '' : rumpf.endsWith('\n') ? '\n' : '\n\n';
  return rumpf + trenner + kopf + block;
}

// Wert als Liste: Liste bleibt, Text wird ein Eintrag (Tags: an Komma/Leerzeichen getrennt), leer → []
function alsListe(w: unknown, trennen: boolean): string[] {
  const roh = Array.isArray(w) ? w : w === null || w === undefined ? [] : [w];
  return roh
    .filter((x) => x !== null && x !== undefined && typeof x !== 'object')
    .flatMap((x) => (trennen ? String(x).split(/[\s,]+/) : [String(x)]))
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Vorhandene Werte zuerst (Reihenfolge bleibt), dann neue; ohne Doppelte. */
function vereinige(alt: unknown, neu: unknown, trennen: boolean): string[] {
  return [...new Set([...alsListe(alt, trennen), ...alsListe(neu, trennen)])];
}

export function baueNotiz(a: {
  alt: string | null;
  fm: Record<string, unknown>;
  verwaltet: string[];
  /** verwaltete Listen, deren Werte aus Obsidian erhalten bleiben (aliases, tags) */
  vereinigen?: string[];
  generiert: string;
  notizen: string | null;
}): string {
  const alt = a.alt === null ? { fm: {} as Record<string, unknown>, fmFehler: false, rumpf: '' } : zerlege(a.alt);
  // Kaputte Eigenschaften nie still überschreiben; der Abgleich überspringt solche Notizen
  if (alt.fmFehler) throw new Error('Eigenschaften fehlerhaft');

  // Reihenfolge: verwaltete zuerst, dann fremde aus alt, dann übrige aus fm
  const fm: Record<string, unknown> = {};
  const vereinigen = a.vereinigen ?? [];
  for (const k of a.verwaltet) {
    if (vereinigen.includes(k)) fm[k] = vereinige(alt.fm[k], a.fm[k], k === 'tags');
    else if (a.fm[k] !== undefined) fm[k] = a.fm[k];
  }
  for (const k of Object.keys(alt.fm)) if (!a.verwaltet.includes(k)) fm[k] = alt.fm[k];
  for (const k of Object.keys(a.fm)) if (!(k in fm) && !a.verwaltet.includes(k) && a.fm[k] !== undefined) fm[k] = a.fm[k];

  const yamlText = Object.keys(fm).length ? stringify(fm, { lineWidth: 0, nullStr: '' }) : '';
  let rumpf = alt.rumpf;
  // Beschädigte Marken nie überschreiben, sonst gehen Texte dazwischen verloren
  if (
    pruefePaar(rumpf, MARKE_ANFANG, MARKE_ENDE) === 'defekt' ||
    pruefePaar(rumpf, NOTIZEN_ANFANG, NOTIZEN_ENDE) === 'defekt'
  ) throw new Error('Markierungen beschädigt');
  rumpf = setzeBereich(rumpf, MARKE_ANFANG, MARKE_ENDE, a.generiert);
  if (a.notizen !== null) rumpf = setzeBereich(rumpf, NOTIZEN_ANFANG, NOTIZEN_ENDE, a.notizen, '## Notizen\n\n');

  const text = `---\n${yamlText}---\n${rumpf}`;
  return text.replace(/\n*$/, '') + '\n';
}
