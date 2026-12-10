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

/** Maße der KI-Scheibe (Breite, Höhe) und ihr Schwebe-Hub. */
const SCHEIBE_B = 3.2;
const SCHEIBE_H = 1.9;
const SCHEIBE_HUB = 0.14;
const SCHEIBE_ABSTAND = 0.45;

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
  const platte = rundKoerper(SCHEIBE_B, SCHEIBE_H, 0.08, 0.04, glas);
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

/** Senkrechter Öffnungswinkel der Bühnenkamera in Grad (bei Querformat). */
export const KAMERA_FOV = 35;

/**
 * Bezugs-Seitenverhältnis der Kamerastationen (1440 × 900). Schmalere Bilder
 * zeigen durch `kameraAnpassung` mindestens dieselbe Breite.
 */
export const BEZUG_SEITENVERHAELTNIS = 1.6;

/** Markiert einen Teilbaum als nicht fest (Dampf, Rauch, Lichtschein, KI-Scheibe). */
export function markiereFluechtig<T extends THREE.Object3D>(o: T): T {
  o.userData.fluechtig = true;
  return o;
}

/**
 * Bounding-Box der festen Teile in Weltkoordinaten: nur sichtbare, schattenwerfende
 * Meshes außerhalb von Teilbäumen mit `userData.fluechtig`. Dampf, Rauch und
 * Glas blähen sie so nicht auf. Ist `auswahl` gesetzt, zählen nur Teile, deren
 * Box sie erfüllt.
 */
export function festeBox(wurzel: THREE.Object3D, auswahl?: (teil: THREE.Box3) => boolean): THREE.Box3 {
  wurzel.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  const teil = new THREE.Box3();
  const besuche = (o: THREE.Object3D) => {
    if (!o.visible || o.userData.fluechtig) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.castShadow && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      teil.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      if (!auswahl || auswahl(teil)) box.union(teil);
    }
    for (const k of o.children) besuche(k);
  };
  besuche(wurzel);
  return box;
}

/**
 * Ausschnitt einer gerichteten Schattenkamera (Licht an `lichtPos`, blickt auf `ziel`),
 * der die feste Box und ihren Schattenwurf auf den Boden (y = 0) knapp umschließt:
 * Die Ecken der Box und ihre Projektion entlang des Lichts auf den Boden werden in
 * den Lichtraum abgebildet; `rand` kommt rundum dazu (für den weichen Rand).
 */
export function schattenAusschnitt(
  lichtPos: THREE.Vector3,
  ziel: THREE.Vector3,
  box: THREE.Box3,
  rand = 0.6,
): { left: number; right: number; top: number; bottom: number; near: number; far: number } {
  // Eine Kamera (blickt entlang −Z), genau wie die Schattenkamera des Lichts.
  const blick = new THREE.OrthographicCamera();
  blick.position.copy(lichtPos);
  blick.lookAt(ziel);
  blick.updateMatrixWorld(true);
  const inLicht = blick.matrixWorld.clone().invert();
  const richtung = ziel.clone().sub(lichtPos).normalize();

  const punkte: THREE.Vector3[] = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const ecke = new THREE.Vector3(x, y, z);
        punkte.push(ecke);
        // Wohin der Schatten dieser Ecke auf den Boden fällt.
        if (richtung.y < -1e-3 && y > 0) {
          punkte.push(ecke.clone().addScaledVector(richtung, -y / richtung.y));
        }
      }
    }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of punkte) {
    p.applyMatrix4(inLicht);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  // Die Kamera blickt entlang −Z: Abstand = −z.
  return {
    left: minX - rand,
    right: maxX + rand,
    bottom: minY - rand,
    top: maxY + rand,
    near: Math.max(0.1, -maxZ - rand),
    far: -minZ + rand,
  };
}

/**
 * Anpassung der Kamera an schmale Bilder (Hochformat): Unterhalb des Bezugs-Seitenverhältnisses
 * weitet sich zuerst der Öffnungswinkel (bis 46°), dann rückt die Kamera entlang ihrer
 * Blickachse zurück, sodass die Anlage nicht seitlich abgeschnitten wird.
 */
export function kameraAnpassung(seitenverhaeltnis: number): { fov: number; abstand: number } {
  const a = Number.isFinite(seitenverhaeltnis) && seitenverhaeltnis > 0 ? seitenverhaeltnis : BEZUG_SEITENVERHAELTNIS;
  if (a >= BEZUG_SEITENVERHAELTNIS) return { fov: KAMERA_FOV, abstand: 1 };
  // Gewünschte Vergrößerung der sichtbaren Breite; leicht gedämpft, damit die Anlage auf dem Telefon nicht winzig wird.
  const noetig = Math.pow(BEZUG_SEITENVERHAELTNIS / a, 0.88);
  const halb = (KAMERA_FOV / 2) * (Math.PI / 180);
  const maxHalb = (46 / 2) * (Math.PI / 180);
  const fovGewinn = Math.min(noetig, Math.tan(maxHalb) / Math.tan(halb));
  const fov = (2 * Math.atan(Math.tan(halb) * fovGewinn) * 180) / Math.PI;
  return { fov, abstand: noetig / fovGewinn };
}

/** Liegt eine Box (mit Randabstand) bei Station `k` im Bezugsbild? */
function imBild(k: KameraPunkt, box: THREE.Box3, rand = 0.06): boolean {
  const kamera = new THREE.PerspectiveCamera(KAMERA_FOV, BEZUG_SEITENVERHAELTNIS, 0.1, 200);
  kamera.position.set(...k.position);
  kamera.lookAt(new THREE.Vector3(...k.ziel));
  kamera.updateMatrixWorld(true);
  const grenze = 1 - rand;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z);
        const vorn = p.clone().applyMatrix4(kamera.matrixWorldInverse).z < -0.1;
        p.project(kamera);
        if (!vorn || Math.abs(p.x) > grenze || Math.abs(p.y) > grenze) return false;
      }
    }
  }
  return true;
}

/**
 * Platz der KI-Scheibe: über einem Abschnitt der Anlage, knapp über dessen festen Teilen.
 * Geprüft werden mehrere Stellen entlang X; gewählt wird die, an der die Scheibe in Station 0
 * (reduzierter Modus) und in möglichst vielen weiteren Stationen ganz im Bild liegt.
 * Bei Gleichstand gewinnt die Stelle näher an der Mitte.
 */
export function kiScheibenPlatz(gruppe: THREE.Object3D, kamera: KameraPunkt[]): THREE.Vector3 {
  const fest = festeBox(gruppe);
  if (fest.isEmpty()) return new THREE.Vector3(0, SCHEIBE_ABSTAND + SCHEIBE_H / 2, 0);
  const mitteX = (fest.min.x + fest.max.x) / 2;
  const mitteZ = (fest.min.z + fest.max.z) / 2;
  const halbB = SCHEIBE_B / 2 + 0.15;
  const vonX = Math.min(mitteX, fest.min.x + halbB);
  const bisX = Math.max(mitteX, fest.max.x - halbB);

  let bester = new THREE.Vector3(mitteX, fest.max.y + SCHEIBE_ABSTAND + SCHEIBE_H / 2, mitteZ);
  let besteWertung = -Infinity;
  const STELLEN = 11;
  for (let i = 0; i < STELLEN; i++) {
    const x = vonX + ((bisX - vonX) * i) / (STELLEN - 1);
    const darunter = festeBox(gruppe, t => t.max.x > x - halbB && t.min.x < x + halbB);
    const y = (darunter.isEmpty() ? 0 : darunter.max.y) + SCHEIBE_ABSTAND + SCHEIBE_H / 2;
    // Box der Scheibe samt Schwebehub und leichter Drehung.
    const huelle = new THREE.Box3(
      new THREE.Vector3(x - SCHEIBE_B / 2, y - SCHEIBE_H / 2 - SCHEIBE_HUB, mitteZ - 0.3),
      new THREE.Vector3(x + SCHEIBE_B / 2, y + SCHEIBE_H / 2 + SCHEIBE_HUB, mitteZ + 0.3),
    );
    let wertung = 0;
    kamera.forEach((k, j) => {
      if (imBild(k, huelle)) wertung += j === 0 ? 100 : 10;
    });
    wertung -= Math.abs(x - mitteX) * 0.5;
    if (wertung > besteWertung) {
      besteWertung = wertung;
      bester = new THREE.Vector3(x, y, mitteZ);
    }
  }
  return bester;
}

/**
 * Ergänzt eine Szene um den KI-Akzent: eine Glasscheibe, die über der Anlage
 * schwebt (Platz aus `kiScheibenPlatz`, nur aus festen Teilen abgeleitet). Die Szene
 * behält ihre Kamerastationen; `dispose` gibt die Scheibe mit frei.
 */
export function mitKiAkzent(szene: AnlagenSzene): AnlagenSzene {
  const platz = kiScheibenPlatz(szene.gruppe, szene.kamera);
  const basisY = platz.y;

  const scheibe = markiereFluechtig(baueKiScheibe());
  scheibe.position.copy(platz);
  szene.gruppe.add(scheibe);

  return {
    gruppe: szene.gruppe,
    kamera: szene.kamera,
    tick(sekunden: number) {
      szene.tick(sekunden);
      scheibe.position.y = basisY + Math.sin(sekunden * 0.9) * SCHEIBE_HUB;
      scheibe.rotation.y = Math.sin(sekunden * 0.35) * 0.12;
    },
    dispose() {
      scheibe.removeFromParent();
      gibFrei(scheibe);
      szene.dispose();
    },
  };
}
