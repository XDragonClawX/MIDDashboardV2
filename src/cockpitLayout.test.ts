import { describe, it, expect } from 'vitest';
import { ersetzeSichtbare, normalisiere, rasterLayout, verschiebe, verschiebeAuf, zielVon, type Breite } from './cockpitLayout';

const breiten: Record<string, Breite> = { K: 'voll', a: 'halb', b: 'halb', c: 'halb', d: 'halb', M: 'voll' };
const br = (id: string) => breiten[id];
const kurz = (l: ReturnType<typeof rasterLayout>) => l.map((p) => `${p.id}:${p.zeile}/${p.spalte}/${p.span}`);

describe('rasterLayout', () => {
  it('füllt zeilenweise von links nach rechts', () => {
    expect(kurz(rasterLayout(['K', 'a', 'b', 'c', 'd', 'M'], br, 2))).toEqual(['K:0/0/2', 'a:1/0/1', 'b:1/1/1', 'c:2/0/1', 'd:2/1/1', 'M:3/0/2']);
  });
  it('zieht ein halbes Fenster ohne Partner auf volle Breite', () => {
    expect(kurz(rasterLayout(['a', 'K', 'b', 'c', 'd'], br, 2))).toEqual(['a:0/0/2', 'K:1/0/2', 'b:2/0/1', 'c:2/1/1', 'd:3/0/2']);
  });
  it('einspaltig: ein Fenster je Zeile', () => {
    expect(kurz(rasterLayout(['a', 'K'], br, 1))).toEqual(['a:0/0/1', 'K:1/0/1']);
  });
});

describe('verschiebe', () => {
  const r = ['K', 'a', 'b', 'c', 'd', 'M'];
  const l = rasterLayout(r, br, 2);
  it('links/rechts tauscht mit dem Nachbarn – auch über die Zeilengrenze', () => {
    expect(verschiebe(r, l, 'c', 'links')).toEqual(['K', 'a', 'c', 'b', 'd', 'M']);
    expect(verschiebe(r, l, 'b', 'rechts')).toEqual(['K', 'a', 'c', 'b', 'd', 'M']);
  });
  it('hoch/runter tauscht mit dem Fenster derselben Spalte in der Nachbarzeile', () => {
    expect(verschiebe(r, l, 'd', 'hoch')).toEqual(['K', 'a', 'd', 'c', 'b', 'M']);
    expect(verschiebe(r, l, 'a', 'runter')).toEqual(['K', 'c', 'b', 'a', 'd', 'M']);
    expect(verschiebe(r, l, 'a', 'hoch')).toEqual(['a', 'K', 'b', 'c', 'd', 'M']);
  });
  it('am Rand passiert nichts', () => {
    expect(zielVon(r, l, 'K', 'hoch')).toBeNull();
    expect(zielVon(r, l, 'K', 'links')).toBeNull();
    expect(zielVon(r, l, 'M', 'runter')).toBeNull();
    expect(verschiebe(r, l, 'M', 'rechts')).toBe(r);
  });
});

describe('verschiebeAuf', () => {
  it('nimmt den Platz des Ziels ein', () => {
    expect(verschiebeAuf(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(verschiebeAuf(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
  });
});

describe('normalisiere / ersetzeSichtbare', () => {
  it('verwirft Unbekanntes und ergänzt neue Fenster hinter ihrem Vorgänger', () => {
    expect(normalisiere(['c', 'x', 'a', 'a'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd', 'a', 'b']);
    expect(normalisiere(null, ['a', 'b'])).toEqual(['a', 'b']);
  });
  it('lässt ausgeblendete Fenster an ihrem Platz', () => {
    expect(ersetzeSichtbare(['a', 'S', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'S', 'a', 'b']);
  });
});
