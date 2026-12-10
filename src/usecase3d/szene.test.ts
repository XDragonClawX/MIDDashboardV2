import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import {
  BEZUG_SEITENVERHAELTNIS,
  KAMERA_FOV,
  festeBox,
  kameraAnpassung,
  kameraBei,
  gibFrei,
  markiereFluechtig,
  mitKiAkzent,
  mattMaterial,
  rundKoerper,
  schattenAusschnitt,
  type AnlagenSzene,
  type KameraPunkt,
} from './szene';

const STATIONEN: KameraPunkt[] = [
  { position: [0, 5, 12], ziel: [0, 1, 0] },
  { position: [3, 2, 4], ziel: [3, 1, 0] },
  { position: [-8, 6, 8], ziel: [1, 1, -1] },
];

function endlich(v: THREE.Vector3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function erwarteNahe(v: THREE.Vector3, w: [number, number, number]) {
  expect(v.x).toBeCloseTo(w[0], 6);
  expect(v.y).toBeCloseTo(w[1], 6);
  expect(v.z).toBeCloseTo(w[2], 6);
}

describe('kameraBei', () => {
  it('t=0 ergibt die erste Station', () => {
    const k = kameraBei(STATIONEN, 0);
    erwarteNahe(k.position, STATIONEN[0].position);
    erwarteNahe(k.ziel, STATIONEN[0].ziel);
  });

  it('t=1 ergibt die letzte Station', () => {
    const k = kameraBei(STATIONEN, 1);
    erwarteNahe(k.position, STATIONEN[2].position);
    erwarteNahe(k.ziel, STATIONEN[2].ziel);
  });

  it('t außerhalb [0,1] wird begrenzt', () => {
    erwarteNahe(kameraBei(STATIONEN, -5).position, STATIONEN[0].position);
    erwarteNahe(kameraBei(STATIONEN, 7).position, STATIONEN[2].position);
    erwarteNahe(kameraBei(STATIONEN, 7).ziel, STATIONEN[2].ziel);
  });

  it('t=NaN ergibt die erste Station', () => {
    const k = kameraBei(STATIONEN, NaN);
    erwarteNahe(k.position, STATIONEN[0].position);
    erwarteNahe(k.ziel, STATIONEN[0].ziel);
  });

  it('alle Komponenten sind endlich, auch zwischen den Stationen', () => {
    for (const t of [-5, 0, 0.1, 0.25, 0.5, 0.75, 0.99, 1, 7, NaN, Infinity, -Infinity]) {
      const k = kameraBei(STATIONEN, t);
      expect(endlich(k.position), `position bei ${t}`).toBe(true);
      expect(endlich(k.ziel), `ziel bei ${t}`).toBe(true);
    }
  });

  it('wiederholte Aufrufe liefern gleiche Werte und eigene Vektoren', () => {
    const a = kameraBei(STATIONEN, 0.4);
    const erwartet: [number, number, number] = [a.position.x, a.position.y, a.position.z];
    a.position.set(99, 99, 99);
    a.ziel.set(99, 99, 99);
    const b = kameraBei(STATIONEN, 0.4);
    erwarteNahe(b.position, erwartet);
    expect(b.position).not.toBe(a.position);
    expect(b.ziel.x).not.toBe(99);
  });

  it('bei genau einer Station deren Werte', () => {
    const k = kameraBei([STATIONEN[1]], 0.6);
    erwarteNahe(k.position, STATIONEN[1].position);
    erwarteNahe(k.ziel, STATIONEN[1].ziel);
  });
});

describe('gibFrei', () => {
  it('ruft dispose jeder Geometrie und jedes Materials genau einmal auf', () => {
    const geoA = new THREE.BoxGeometry();
    const geoB = new THREE.SphereGeometry();
    const matA = new THREE.MeshStandardMaterial();
    const matB1 = new THREE.MeshStandardMaterial();
    const matB2 = new THREE.MeshStandardMaterial();
    const gruppe = new THREE.Group();
    const innen = new THREE.Group();
    gruppe.add(new THREE.Mesh(geoA, matA));
    innen.add(new THREE.Mesh(geoB, [matB1, matB2]));
    gruppe.add(innen);

    const spione = [geoA, geoB, matA, matB1, matB2].map(o => vi.spyOn(o, 'dispose'));
    gibFrei(gruppe);
    for (const s of spione) expect(s).toHaveBeenCalledTimes(1);

    // idempotent: ein zweiter Aufruf gibt nichts erneut frei
    gibFrei(gruppe);
    for (const s of spione) expect(s).toHaveBeenCalledTimes(1);
  });

  it('gemeinsam genutztes Material wird nur einmal freigegeben', () => {
    const mat = mattMaterial(0x0e5a63);
    const gruppe = new THREE.Group();
    gruppe.add(rundKoerper(1, 1, 1, 0.2, mat), rundKoerper(2, 1, 1, 0.2, mat));
    const spion = vi.spyOn(mat, 'dispose');
    gibFrei(gruppe);
    expect(spion).toHaveBeenCalledTimes(1);
  });
});

function testSzene(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.add(rundKoerper(10, 1, 3, 0.2, mattMaterial(0x0e5a63)));
  return {
    gruppe,
    kamera: STATIONEN,
    tick: () => {},
    dispose: () => gibFrei(gruppe),
  };
}

describe('mitKiAkzent', () => {
  it('fügt der Gruppe mindestens ein Kind hinzu', () => {
    const basis = testSzene();
    const vorher = basis.gruppe.children.length;
    const szene = mitKiAkzent(basis);
    expect(szene.gruppe.children.length).toBeGreaterThanOrEqual(vorher + 1);
    expect(szene.kamera).toBe(basis.kamera);
  });

  it('tick wirft nicht und lässt die Scheibe schweben', () => {
    const basis = testSzene();
    const vorher = new Set(basis.gruppe.children);
    const szene = mitKiAkzent(basis);
    const scheibe = szene.gruppe.children.find(c => !vorher.has(c))!;
    expect(() => szene.tick(1)).not.toThrow();
    const y1 = scheibe.position.y;
    szene.tick(2.3);
    expect(scheibe.position.y).not.toBe(y1);
  });

  it('ruft das tick der Szene weiter auf', () => {
    const basis = testSzene();
    const tick = vi.fn();
    basis.tick = tick;
    mitKiAkzent(basis).tick(3);
    expect(tick).toHaveBeenCalledWith(3);
  });

  it('Dampf über der Anlage hebt die Scheibe nicht an', () => {
    const ohne = mitKiAkzent(testSzene());
    const yOhne = ohne.gruppe.getObjectByName('ki-akzent')!.position.y;
    const basis = testSzene();
    const dampf = markiereFluechtig(new THREE.Mesh(new THREE.SphereGeometry(0.5), mattMaterial(0xf6f5f2)));
    dampf.castShadow = true;
    dampf.position.set(0, 6, 0);
    basis.gruppe.add(dampf);
    const mit = mitKiAkzent(basis);
    expect(mit.gruppe.getObjectByName('ki-akzent')!.position.y).toBeCloseTo(yOhne, 6);
  });

  it('dispose gibt die Glasscheibe frei', () => {
    const basis = testSzene();
    const vorher = new Set(basis.gruppe.children);
    const szene = mitKiAkzent(basis);
    const neu = szene.gruppe.children.filter(c => !vorher.has(c));
    const ressourcen = new Set<{ dispose(): void }>();
    for (const kind of neu) {
      kind.traverse(o => {
        if (o instanceof THREE.Mesh) {
          ressourcen.add(o.geometry);
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) ressourcen.add(m);
        }
      });
    }
    const spione = [...ressourcen].map(r => vi.spyOn(r, 'dispose'));
    expect(spione.length).toBeGreaterThan(0);
    szene.dispose();
    for (const s of spione) expect(s).toHaveBeenCalled();
    expect(() => szene.dispose()).not.toThrow();
  });
});

describe('festeBox', () => {
  it('zählt nur feste, schattenwerfende Teile', () => {
    const gruppe = new THREE.Group();
    const fest = rundKoerper(4, 2, 2, 0.2, mattMaterial(0x0e5a63));
    fest.position.y = 1;
    const dampf = markiereFluechtig(rundKoerper(1, 1, 1, 0.2, mattMaterial(0xf6f5f2)));
    dampf.position.y = 9;
    const schein = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    schein.position.y = 7;
    gruppe.add(fest, dampf, schein);
    const box = festeBox(gruppe);
    expect(box.max.y).toBeCloseTo(2, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(new THREE.Box3().setFromObject(gruppe).max.y).toBeGreaterThan(9);
  });

  it('ist leer ohne feste Teile', () => {
    const gruppe = new THREE.Group();
    gruppe.add(markiereFluechtig(rundKoerper(1, 1, 1, 0.2, mattMaterial(0xf6f5f2))));
    expect(festeBox(gruppe).isEmpty()).toBe(true);
  });
});

describe('schattenAusschnitt', () => {
  it('umschließt die Box und ihren Schattenwurf, auch bei schrägem Licht', () => {
    const box = new THREE.Box3(new THREE.Vector3(-5.3, 0, -2.1), new THREE.Vector3(5.3, 4.6, 2.1));
    const ziel = new THREE.Vector3(0, 0, 0);
    const licht = new THREE.DirectionalLight();
    licht.position.set(-7, 10, 2.5).normalize().multiplyScalar(22);
    licht.target.position.copy(ziel);
    const a = schattenAusschnitt(licht.position, ziel, box);
    const sk = licht.shadow.camera;
    Object.assign(sk, a);
    sk.updateProjectionMatrix();
    licht.updateMatrixWorld();
    licht.target.updateMatrixWorld();
    licht.shadow.updateMatrices(licht);

    const richtung = ziel.clone().sub(licht.position).normalize();
    const punkte: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          const p = new THREE.Vector3(x, y, z);
          punkte.push(p, p.clone().addScaledVector(richtung, -y / richtung.y));
        }
      }
    }
    for (const p of punkte) {
      const ndc = p.clone().project(sk);
      expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(ndc.z)).toBeLessThanOrEqual(1);
    }
    // Knapp: deutlich kleiner als der alte, symmetrische Ausschnitt mit 2 · (max/2 + 1,5).
    expect(a.right - a.left).toBeLessThan(2 * (10.6 / 2 + 1.5));
  });
});

describe('kameraAnpassung', () => {
  it('ändert bei Querformat nichts', () => {
    expect(kameraAnpassung(BEZUG_SEITENVERHAELTNIS)).toEqual({ fov: KAMERA_FOV, abstand: 1 });
    expect(kameraAnpassung(2.4)).toEqual({ fov: KAMERA_FOV, abstand: 1 });
    expect(kameraAnpassung(NaN)).toEqual({ fov: KAMERA_FOV, abstand: 1 });
  });

  it('zeigt im Hochformat mehr Breite, mit begrenztem Öffnungswinkel', () => {
    const sichtbareBreite = (a: number) => {
      const k = kameraAnpassung(a);
      return Math.tan(((k.fov / 2) * Math.PI) / 180) * a * k.abstand;
    };
    const bezug = sichtbareBreite(BEZUG_SEITENVERHAELTNIS);
    const telefon = kameraAnpassung(390 / 844);
    expect(telefon.fov).toBeGreaterThan(KAMERA_FOV);
    expect(telefon.fov).toBeLessThanOrEqual(46.0001);
    expect(telefon.abstand).toBeGreaterThan(1);
    expect(sichtbareBreite(390 / 844)).toBeGreaterThan(0.75 * bezug);
    // Je schmaler, desto weiter zurück.
    expect(kameraAnpassung(0.5).abstand).toBeGreaterThan(kameraAnpassung(1).abstand);
  });
});
