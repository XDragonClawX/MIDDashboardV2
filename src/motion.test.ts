import { describe, expect, it } from 'vitest';
import { easeOutCubic, interpolate, prefersReducedMotion } from './hooks/useAnimatedNumber';

describe('Bewegungs-Hilfen', () => {
  it('easeOutCubic beginnt bei 0, endet bei 1 und steigt gleichmäßig', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    let previous = 0;
    for (let t = 0.1; t <= 1; t += 0.1) {
      const v = easeOutCubic(t);
      expect(v).toBeGreaterThan(previous);
      previous = v;
    }
  });

  it('easeOutCubic ist am Anfang schneller als linear (weiches Ausrollen)', () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });

  it('easeOutCubic begrenzt Werte außerhalb von 0 bis 1', () => {
    expect(easeOutCubic(-3)).toBe(0);
    expect(easeOutCubic(9)).toBe(1);
  });

  it('interpolate läuft von Start- zu Zielwert, auch abwärts', () => {
    expect(interpolate(100, 300, 0)).toBe(100);
    expect(interpolate(100, 300, 1)).toBe(300);
    expect(interpolate(300, 100, 1)).toBe(100);
    expect(interpolate(300, 100, 0.5)).toBeLessThan(200);
  });

  it('prefersReducedMotion fällt ohne Browser auf false zurück', () => {
    expect(prefersReducedMotion()).toBe(false);
  });
});
