import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Eine Kamerastation: wo die Kamera steht und wohin sie schaut. */
export interface KameraPunkt {
  position: [number, number, number];
  ziel: [number, number, number];
}

/**
 * Eine Anlage als Szene: Ursprung auf dem Boden, etwa 10 Einheiten breit, Y nach oben.
 * `tick` bewegt nur über die absolute Zeit, damit Zeit und Bild reproduzierbar sind.
 */
export interface AnlagenSzene {
  gruppe: THREE.Group;
  kamera: KameraPunkt[];
  tick(sekunden: number): void;
  dispose(): void;
}

/** Palette laut Global Constraints. Signalgelb nur punktuell einsetzen. */
export const FARBE = {
  beige: 0xf5f2ec,
  canvas: 0xf6f5f2,
  petrol: 0x0e5a63,
  deepTeal: 0x0a2b32,
  mist: 0xecedef,
  slate: 0x3a3f45,
  textilGruen: 0x58b49d,
  papierBraun: 0xba8b68,
  chemieViolett: 0x7f6dba,
  cyan: 0x00b4d8,
  signalGelb: 0xf9ff00,
} as const;

/** Mattes, nicht metallisches Material: der weiche Spielzeug-Look. */
export function mattMaterial(farbe: number, rauheit = 0.85): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: farbe, roughness: rauheit, metalness: 0 });
}

function mitSchatten<T extends THREE.Mesh>(m: T): T {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Abgerundeter Quader, Breite × Höhe × Tiefe, mittig um den Ursprung. */
export function rundKoerper(b: number, h: number, t: number, radius: number, mat: THREE.Material): THREE.Mesh {
  return mitSchatten(new THREE.Mesh(new RoundedBoxGeometry(b, h, t, 4, radius), mat));
}

/** Stehender Zylinder (Achse Y), mittig um den Ursprung. */
export function zylinder(r: number, h: number, mat: THREE.Material, segmente = 40): THREE.Mesh {
  return mitSchatten(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segmente), mat));
}

/** Walze mit Achse entlang Z; eine Markierungsleiste macht das Drehen sichtbar. */
export function walze(r: number, laenge: number, mat: THREE.Material, markierung: THREE.Material): THREE.Mesh {
  const w = zylinder(r, laenge, mat);
  w.rotation.x = Math.PI / 2;
  const leiste = new THREE.Mesh(new THREE.BoxGeometry(r * 0.32, laenge * 1.002, r * 0.18), markierung);
  leiste.position.x = r * 0.93;
  w.add(leiste);
  return w;
}

/** Rohr als weiche Kurve durch die Punkte. */
export function rohr(punkte: [number, number, number][], r: number, mat: THREE.Material): THREE.Mesh {
  const kurve = new THREE.CatmullRomCurve3(
    punkte.map(p => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
  const abschnitte = Math.max(24, punkte.length * 16);
  return mitSchatten(new THREE.Mesh(new THREE.TubeGeometry(kurve, abschnitte, r, 14, false), mat));
}

/** Bereits freigegebene Ressourcen; macht `gibFrei` idempotent. */
const freigegeben = new WeakSet<object>();

function freigeben(r: { dispose(): void }) {
  if (freigegeben.has(r)) return;
  freigegeben.add(r);
  r.dispose();
}

/**
 * Gibt alle Geometrien und Materialien (auch Material-Arrays und deren Texturen)
 * im Teilbaum frei, jede Ressource genau einmal, auch bei wiederholtem Aufruf.
 */
export function gibFrei(o: THREE.Object3D): void {
  o.traverse(k => {
    const m = k as Partial<THREE.Mesh>;
    if (m.geometry instanceof THREE.BufferGeometry) freigeben(m.geometry);
    if (m.material) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        for (const wert of Object.values(mat)) {
          if (wert instanceof THREE.Texture) freigeben(wert);
        }
        freigeben(mat);
      }
    }
  });
}

interface KameraKurven {
  anzahl: number;
  position: THREE.CatmullRomCurve3;
  ziel: THREE.CatmullRomCurve3;
}

/**
 * Kurven je Stationsliste. `kameraBei` läuft in jedem Frame; so entstehen die beiden
 * Kurven nur einmal je Szene. Stationslisten gelten als unveränderlich; ändert sich
 * die Länge doch, wird neu gebaut.
 */
const kameraKurven = new WeakMap<KameraPunkt[], KameraKurven>();

function kurvenFuer(punkte: KameraPunkt[]): KameraKurven {
  const vorhanden = kameraKurven.get(punkte);
  if (vorhanden && vorhanden.anzahl === punkte.length) return vorhanden;
  const kurve = (werte: [number, number, number][]) =>
    new THREE.CatmullRomCurve3(werte.map(w => new THREE.Vector3(...w)), false, 'centripetal');
  const neu: KameraKurven = {
    anzahl: punkte.length,
    position: kurve(punkte.map(p => p.position)),
    ziel: kurve(punkte.map(p => p.ziel)),
  };
  kameraKurven.set(punkte, neu);
  return neu;
}

/**
 * Kameraposition und -ziel entlang der Stationen (Catmull-Rom).
 * `t` wird auf [0,1] begrenzt; `NaN` gilt als 0. Station i liegt bei t = i / (n − 1).
 */
export function kameraBei(punkte: KameraPunkt[], t: number): { position: THREE.Vector3; ziel: THREE.Vector3 } {
  if (punkte.length === 0) {
    return { position: new THREE.Vector3(0, 5, 12), ziel: new THREE.Vector3(0, 1, 0) };
  }
  if (punkte.length === 1) {
    return { position: new THREE.Vector3(...punkte[0].position), ziel: new THREE.Vector3(...punkte[0].ziel) };
  }
  const u = Number.isNaN(t) ? 0 : Math.min(1, Math.max(0, t));
  const kurven = kurvenFuer(punkte);
  return {
    position: kurven.position.getPoint(u),
    ziel: kurven.ziel.getPoint(u),
  };
}

/** Schwebendes Assistenz-Panel aus Glas mit leichtem Cyan-Leuchten. */
function baueKiScheibe(): THREE.Group {
  const scheibe = new THREE.Group();
  scheibe.name = 'ki-akzent';

  const glas = new THREE.MeshPhysicalMaterial({
    color: FARBE.mist,
    emissive: FARBE.cyan,
    emissiveIntensity: 0.18,
    roughness: 0.12,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const platte = rundKoerper(3.2, 1.9, 0.08, 0.04, glas);
  platte.castShadow = false;
  scheibe.add(platte);

  const leucht = new THREE.MeshStandardMaterial({
    color: FARBE.cyan,
    emissive: FARBE.cyan,
    emissiveIntensity: 0.9,
    roughness: 0.6,
    metalness: 0,
  });
  // Angedeutete Inhaltszeilen: ein Titelbalken und drei kurze Zeilen.
  const zeilen: [number, number, number][] = [
    [-0.55, 0.55, 1.6],
    [-0.75, 0.2, 1.2],
    [-0.55, -0.1, 1.6],
    [-0.9, -0.4, 0.9],
  ];
  for (const [x, y, laenge] of zeilen) {
    const zeile = rundKoerper(laenge, 0.09, 0.03, 0.04, leucht);
    zeile.position.set(x + laenge / 2 - 0.6, y, 0.06);
    zeile.castShadow = false;
    scheibe.add(zeile);
  }
  const punkt = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), leucht);
  punkt.position.set(1.15, 0.55, 0.07);
  scheibe.add(punkt);

  scheibe.rotation.x = -0.12;
  return scheibe;
}

/**
 * Ergänzt eine Szene um den KI-Akzent: eine Glasscheibe, die über der Anlage
 * schwebt. Die Szene behält ihre Kamerastationen; `dispose` gibt die Scheibe mit frei.
 */
export function mitKiAkzent(szene: AnlagenSzene): AnlagenSzene {
  const box = new THREE.Box3().setFromObject(szene.gruppe);
  const leer = box.isEmpty();
  const mitteX = leer ? 0 : (box.min.x + box.max.x) / 2;
  const mitteZ = leer ? 0 : (box.min.z + box.max.z) / 2;
  const basisY = (leer ? 0 : box.max.y) + 1.6;

  const scheibe = baueKiScheibe();
  scheibe.position.set(mitteX, basisY, mitteZ);
  szene.gruppe.add(scheibe);

  return {
    gruppe: szene.gruppe,
    kamera: szene.kamera,
    tick(sekunden: number) {
      szene.tick(sekunden);
      scheibe.position.y = basisY + Math.sin(sekunden * 0.9) * 0.14;
      scheibe.rotation.y = Math.sin(sekunden * 0.35) * 0.12;
    },
    dispose() {
      scheibe.removeFromParent();
      gibFrei(scheibe);
      szene.dispose();
    },
  };
}
