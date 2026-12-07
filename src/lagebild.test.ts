import { describe, it, expect } from 'vitest';
import { begruessung, datumskopf, jahresmarken, kalenderwoche, projektuhr } from './lagebild';

describe('Datumskopf', () => {
  it('nennt Wochentag, Datum und ISO-Kalenderwoche', () => {
    expect(datumskopf('2026-12-07')).toBe('Montag, 7. Dezember 2026 · KW 50');
    expect(kalenderwoche('2027-01-01')).toBe(53); // Fr, gehört zur KW 53/2026
    expect(kalenderwoche('2027-01-04')).toBe(1);
  });
  it('begrüßt nach Tageszeit', () => {
    expect(begruessung(8)).toBe('Guten Morgen');
    expect(begruessung(14)).toBe('Guten Tag');
    expect(begruessung(20)).toBe('Guten Abend');
  });
});

describe('projektuhr', () => {
  it('zählt Projektmonate der Laufzeit 04/2025 – 03/2029', () => {
    const u = projektuhr('2026-12-07');
    expect(u.gesamt).toBe(48);
    expect(u.monat).toBe(21);
    expect(u.restMonate).toBe(27);
    expect(u.restText).toBe('2 Jahre, 3 Monate');
    expect(u.prozent).toBeGreaterThan(42);
    expect(u.prozent).toBeLessThan(42.5);
  });
  it('klemmt vor Beginn und nach Ende', () => {
    expect(projektuhr('2025-01-10')).toMatchObject({ monat: 1, vorBeginn: true, prozent: 0 });
    expect(projektuhr('2029-06-01')).toMatchObject({ monat: 48, beendet: true, prozent: 100, restText: 'letzter Monat' });
  });
  it('setzt Jahresmarken', () => {
    expect(jahresmarken().map((m) => m.jahr)).toEqual([2026, 2027, 2028, 2029]);
  });
});
