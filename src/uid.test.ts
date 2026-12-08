import { describe, it, expect } from 'vitest';
import { ergaenzeUids, neueUid } from './uid';

describe('uid', () => {
  it('vergibt fehlende uids und lässt vorhandene stehen', () => {
    const r = ergaenzeUids([{ id: 1, uid: 'a' }, { id: 2 } as { id: number; uid?: string }]);
    expect(r[0].uid).toBe('a');
    expect(r[1].uid).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('doppelte uid: der erste behält sie, der zweite bekommt eine neue', () => {
    const r = ergaenzeUids([{ id: 1, uid: 'a' }, { id: 2, uid: 'a' }]);
    expect(r[0].uid).toBe('a');
    expect(r[1].uid).not.toBe('a');
  });
  it('unverändert → gleiche Referenz', () => {
    const l = [{ uid: 'a' }];
    expect(ergaenzeUids(l)).toBe(l);
  });
  it('neueUid liefert eindeutige Werte', () => {
    expect(neueUid()).not.toBe(neueUid());
  });
});
