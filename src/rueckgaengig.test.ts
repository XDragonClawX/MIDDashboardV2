import { describe, expect, it } from 'vitest';
import { wiederEinfuegen } from './components/ui/Rueckgaengig';

describe('wiederEinfuegen', () => {
  const liste = [{ id: 1 }, { id: 3 }];

  it('setzt das Element an seine alte Stelle', () => {
    expect(wiederEinfuegen(liste, { id: 2 }, 1).map((x) => x.id)).toEqual([1, 2, 3]);
  });

  it('hängt an, wenn die Liste inzwischen kürzer ist', () => {
    expect(wiederEinfuegen([{ id: 1 }], { id: 9 }, 5).map((x) => x.id)).toEqual([1, 9]);
  });

  it('fügt nichts doppelt ein', () => {
    const r = wiederEinfuegen(liste, { id: 3 }, 0);
    expect(r).toBe(liste);
  });

  it('funktioniert mit Text-Kennungen', () => {
    expect(wiederEinfuegen([{ id: 'a' }], { id: 'b' }, 0).map((x) => x.id)).toEqual(['b', 'a']);
  });
});
