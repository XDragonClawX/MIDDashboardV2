import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { baueSzene } from './index';
import { ANLAGEN_TYPEN, type AnlagenTyp } from '../anlagen';

const TYPEN: AnlagenTyp[] = ['papiermaschine', 'h2-kessel'];

function meshAnzahl(o: THREE.Object3D): number {
  let n = 0;
  o.traverse(k => {
    if (k instanceof THREE.Mesh) n++;
  });
  return n;
}

/** Positionen und Rotationen aller Objekte im Teilbaum als Zahlenfolge. */
function zustand(o: THREE.Object3D): number[] {
  const werte: number[] = [];
  o.traverse(k => {
    werte.push(k.position.x, k.position.y, k.position.z, k.rotation.x, k.rotation.y, k.rotation.z);
  });
  return werte;
}

describe.each(TYPEN)('Szene %s', typ => {
  it('enthält mindestens 5 Meshes', () => {
    const s = baueSzene(typ);
    expect(meshAnzahl(s.gruppe)).toBeGreaterThanOrEqual(5);
    s.dispose();
  });

  it('hat mindestens 3 Kamerastationen mit endlichen Zahlen', () => {
    const s = baueSzene(typ);
    expect(s.kamera.length).toBeGreaterThanOrEqual(3);
    for (const k of s.kamera) {
      for (const z of [...k.position, ...k.ziel]) expect(Number.isFinite(z)).toBe(true);
    }
    s.dispose();
  });

  it('tick wirft nicht', () => {
    const s = baueSzene(typ);
    expect(() => s.tick(0)).not.toThrow();
    expect(() => s.tick(12.5)).not.toThrow();
    s.dispose();
  });

  it('tick bewegt etwas', () => {
    const s = baueSzene(typ);
    s.tick(0.5);
    const a = zustand(s.gruppe);
    s.tick(3.7);
    const b = zustand(s.gruppe);
    expect(a.length).toBe(b.length);
    expect(a.some((w, i) => w !== b[i])).toBe(true);
    s.dispose();
  });

  it('tick ist über die absolute Zeit reproduzierbar', () => {
    const s = baueSzene(typ);
    s.tick(4.2);
    const a = zustand(s.gruppe);
    s.tick(9.1);
    s.tick(4.2);
    expect(zustand(s.gruppe)).toEqual(a);
    s.dispose();
  });

  it('dispose wirft nicht, auch zweimal nicht', () => {
    const s = baueSzene(typ);
    expect(() => s.dispose()).not.toThrow();
    expect(() => s.dispose()).not.toThrow();
  });

  it('Anlage steht auf dem Boden und ist etwa 10 Einheiten breit', () => {
    const s = baueSzene(typ);
    const box = new THREE.Box3().setFromObject(s.gruppe);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(box.min.y).toBeLessThan(0.5);
    const breite = box.max.x - box.min.x;
    expect(breite).toBeGreaterThan(8);
    expect(breite).toBeLessThan(12.5);
    s.dispose();
  });
});

describe('baueSzene', () => {
  it('liefert für jeden Typ eine Szene', () => {
    for (const typ of ANLAGEN_TYPEN) {
      const s = baueSzene(typ);
      expect(s.gruppe).toBeInstanceOf(THREE.Group);
      s.dispose();
    }
  });
});
