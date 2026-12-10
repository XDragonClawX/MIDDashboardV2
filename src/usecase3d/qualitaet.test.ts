import { describe, expect, it } from 'vitest';
import { qualitaet, sollRendern } from './qualitaet';

describe('qualitaet', () => {
  it('Desktop mit hoher Pixeldichte: Pixeldichte 2, Schatten, kein Sparmodus', () => {
    expect(qualitaet({ breite: 1440, grobZeiger: false, dpr: 3 })).toEqual({
      pixelRatio: 2,
      schatten: true,
      sparmodus: false,
    });
  });

  it('schmaler Bildschirm: Sparmodus mit Pixeldichte 1,5 und ohne Schatten', () => {
    expect(qualitaet({ breite: 767, grobZeiger: false, dpr: 3 })).toEqual({
      pixelRatio: 1.5,
      schatten: false,
      sparmodus: true,
    });
  });

  it('grober Zeiger: Sparmodus auch bei großer Breite', () => {
    expect(qualitaet({ breite: 1440, grobZeiger: true, dpr: 1 })).toEqual({
      pixelRatio: 1,
      schatten: false,
      sparmodus: true,
    });
  });

  it('Breite 768 ist kein Sparmodus mehr', () => {
    expect(qualitaet({ breite: 768, grobZeiger: false, dpr: 1 }).sparmodus).toBe(false);
  });
});

describe('sollRendern', () => {
  const basis = { offen: true, sichtbar: true, reduziert: false, bildGezeichnet: false };

  it('offen, sichtbar, nicht reduziert: rendern', () => {
    expect(sollRendern(basis)).toBe(true);
    expect(sollRendern({ ...basis, bildGezeichnet: true })).toBe(true);
  });

  it('Tab verborgen: nicht rendern', () => {
    expect(sollRendern({ ...basis, sichtbar: false })).toBe(false);
  });

  it('Seite geschlossen: nicht rendern', () => {
    expect(sollRendern({ ...basis, offen: false })).toBe(false);
  });

  it('reduziert und noch kein Bild: einmal rendern', () => {
    expect(sollRendern({ ...basis, reduziert: true, bildGezeichnet: false })).toBe(true);
  });

  it('reduziert und Bild gezeichnet: nicht rendern', () => {
    expect(sollRendern({ ...basis, reduziert: true, bildGezeichnet: true })).toBe(false);
  });
});
