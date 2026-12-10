import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rohr, rundKoerper, zylinder, type AnlagenSzene } from '../szene';

type Punkt = [number, number, number];

/** Zwei Batteriecontainer links, Wechselrichter in der Mitte, Strommast rechts. */
const CONTAINER_X = [-3.7, -1.0];
const CONTAINER_Z = -0.2;
const CONTAINER_B = 2.5;
const CONTAINER_H = 1.35;
const CONTAINER_T = 1.4;
const WR_X = 1.35;
const WR_Z = 0.3;
const MAST_X = 3.95;
const MAST_Z = -0.1;
const MAST_H = 4.0;
/** Länge des Ladebalkens bei voller Ladung. */
const BALKEN_B = 1.5;
const PULSE_ANZAHL = 6;
/** Pulse je Ladungsänderung: Ladung steigt → Pulse laufen zum Speicher, sie sinkt → zurück ins Netz. */
const PULSE_JE_LADUNG = 3;

/** Ladestand über der Zeit: langsames Laden und Entladen (Peak-Shaving). */
function ladung(s: number): number {
  return 0.6 + 0.3 * Math.sin(s * 0.35);
}

/** Dünner Stab zwischen zwei Punkten. */
function stab(a: Punkt, b: Punkt, r: number, mat: THREE.Material): THREE.Mesh {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const richtung = vb.clone().sub(va);
  const m = zylinder(r, richtung.length(), mat, 10);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), richtung.normalize());
  return m;
}

export function baueBatteriespeicher(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'batteriespeicher';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const gelb = mattMaterial(FARBE.signalGelb, 0.6);
  // Dunkler Grundton, damit das Leuchten die Farbe bestimmt und satt bleibt.
  const ladeMat = new THREE.MeshStandardMaterial({
    color: FARBE.deepTeal,
    emissive: FARBE.textilGruen,
    emissiveIntensity: 1.0,
    roughness: 0.9,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 4.2, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Batteriecontainer mit Rippen, Dach und Ladebalken vorn
  const containerY = 0.24 + 0.08 + CONTAINER_H / 2;
  const frontZ = CONTAINER_Z + CONTAINER_T / 2;
  const balkenY = containerY + 0.32;
  const fuellungen: { mesh: THREE.Mesh; links: number }[] = [];
  const rippeGeo = new THREE.BoxGeometry(0.06, 0.6, 0.04);
  for (const x of CONTAINER_X) {
    for (const dx of [-1.0, 1.0]) {
      const kufe = rundKoerper(0.3, 0.1, CONTAINER_T - 0.1, 0.04, tief);
      kufe.position.set(x + dx, 0.24 + 0.05, CONTAINER_Z);
      gruppe.add(kufe);
    }
    const koerper = rundKoerper(CONTAINER_B, CONTAINER_H, CONTAINER_T, 0.14, petrol);
    koerper.position.set(x, containerY, CONTAINER_Z);
    gruppe.add(koerper);
    const dach = rundKoerper(CONTAINER_B + 0.06, 0.12, CONTAINER_T + 0.06, 0.05, mist);
    dach.position.set(x, containerY + CONTAINER_H / 2 + 0.03, CONTAINER_Z);
    gruppe.add(dach);
    for (let i = 0; i < 9; i++) {
      const rippe = new THREE.Mesh(rippeGeo, tief);
      rippe.position.set(x - 1.0 + i * 0.25, containerY - 0.17, frontZ + 0.01);
      rippe.castShadow = true;
      gruppe.add(rippe);
    }
    const tafel = rundKoerper(BALKEN_B + 0.16, 0.26, 0.05, 0.04, tief);
    tafel.position.set(x, balkenY, frontZ + 0.02);
    gruppe.add(tafel);
    const fuellung = rundKoerper(BALKEN_B, 0.14, 0.04, 0.03, ladeMat);
    fuellung.castShadow = false;
    fuellung.position.set(x, balkenY, frontZ + 0.05);
    gruppe.add(fuellung);
    fuellungen.push({ mesh: fuellung, links: x - BALKEN_B / 2 });
  }

  // Wechselrichter mit Lüfter vorn
  const wrH = 1.5;
  const wr = rundKoerper(1.0, wrH, 0.9, 0.14, slate);
  wr.position.set(WR_X, 0.24 + wrH / 2, WR_Z);
  gruppe.add(wr);
  const wrDach = rundKoerper(1.06, 0.1, 0.96, 0.04, tief);
  wrDach.position.set(WR_X, 0.24 + wrH + 0.03, WR_Z);
  gruppe.add(wrDach);
  const luefterZ = WR_Z + 0.46;
  const luefterRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 12, 40), tief);
  luefterRing.position.set(WR_X, 0.24 + 0.6, luefterZ);
  gruppe.add(luefterRing);
  const luefter = new THREE.Group();
  luefter.position.set(WR_X, 0.24 + 0.6, luefterZ);
  gruppe.add(luefter);
  const nabe = zylinder(0.07, 0.06, mist, 20);
  nabe.rotation.x = Math.PI / 2;
  luefter.add(nabe);
  for (let i = 0; i < 4; i++) {
    const fluegel = rundKoerper(0.12, 0.24, 0.02, 0.01, mist);
    const w = (i * Math.PI) / 2;
    fluegel.position.set(Math.sin(w) * 0.14, Math.cos(w) * 0.14, 0);
    fluegel.rotation.z = -w;
    luefter.add(fluegel);
  }
  const led = rundKoerper(0.4, 0.07, 0.03, 0.02, ladeMat);
  led.castShadow = false;
  led.position.set(WR_X, 0.24 + 1.22, WR_Z + 0.46);
  gruppe.add(led);
  const durchfuehrung = zylinder(0.07, 0.3, mist, 16);
  durchfuehrung.position.set(WR_X + 0.25, 0.24 + wrH + 0.2, WR_Z + 0.2);
  gruppe.add(durchfuehrung);

  // Erdkabel von den Containern zum Wechselrichter
  gruppe.add(
    rohr(
      [
        [CONTAINER_X[0] + CONTAINER_B / 2 - 0.2, 0.3, frontZ + 0.15],
        [CONTAINER_X[1], 0.3, frontZ + 0.3],
        [WR_X - 0.5, 0.3, WR_Z + 0.2],
      ],
      0.05,
      slate,
    ),
  );

  // Strommast: vier Eckstiele, Querverbände, Traverse mit Isolatoren
  const unten = 0.48;
  const oben = 0.14;
  const ecke = (h: number, sx: number, sz: number): Punkt => {
    const halb = unten + (oben - unten) * (h / MAST_H);
    return [MAST_X + sx * halb, 0.24 + h, MAST_Z + sz * halb];
  };
  const ecken: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of ecken) gruppe.add(stab(ecke(0, sx, sz), ecke(MAST_H, sx, sz), 0.05, tief));
  const ebenen = [0.9, 1.9, 2.8, 3.6];
  for (const h of ebenen) {
    for (let i = 0; i < 4; i++) {
      const [sx, sz] = ecken[i];
      const [tx, tz] = ecken[(i + 1) % 4];
      gruppe.add(stab(ecke(h, sx, sz), ecke(h, tx, tz), 0.025, tief));
    }
  }
  // Diagonalen auf Vorder- und Rückseite
  let hUnten = 0;
  for (const h of ebenen) {
    for (const sz of [-1, 1]) {
      gruppe.add(stab(ecke(hUnten, -1, sz), ecke(h, 1, sz), 0.022, tief));
      gruppe.add(stab(ecke(hUnten, 1, sz), ecke(h, -1, sz), 0.022, tief));
    }
    hUnten = h;
  }
  const spitze = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 4), tief);
  spitze.rotation.y = Math.PI / 4;
  spitze.position.set(MAST_X, 0.24 + MAST_H + 0.2, MAST_Z);
  spitze.castShadow = true;
  gruppe.add(spitze);
  const traverseY = 0.24 + 3.55;
  const traverse = rundKoerper(0.12, 0.12, 2.1, 0.04, tief);
  traverse.position.set(MAST_X, traverseY, MAST_Z);
  gruppe.add(traverse);
  const isolatorY = traverseY - 0.22;
  for (const sz of [-1, 1]) {
    const isolator = zylinder(0.06, 0.32, mist, 16);
    isolator.position.set(MAST_X, isolatorY, MAST_Z + sz * 0.9);
    gruppe.add(isolator);
  }
  const schild = rundKoerper(0.24, 0.2, 0.02, 0.02, gelb);
  schild.position.set(MAST_X, 0.24 + 1.4, ecke(1.4, 1, 1)[2] + 0.03);
  gruppe.add(schild);

  // Leitung vom Mast zum Wechselrichter, leicht durchhängend; darauf wandern Pulse
  const leitung: Punkt[] = [
    [MAST_X, isolatorY - 0.16, MAST_Z + 0.9],
    [3.2, 2.85, 0.75],
    [2.4, 2.45, 0.55],
    [WR_X + 0.25, 0.24 + wrH + 0.35, WR_Z + 0.2],
  ];
  gruppe.add(rohr(leitung, 0.025, slate));
  const pfad = new THREE.CatmullRomCurve3(
    leitung.map(p => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
  const pulsGeo = new THREE.SphereGeometry(0.075, 18, 12);
  const pulse: THREE.Mesh[] = [];
  for (let i = 0; i < PULSE_ANZAHL; i++) {
    const p = new THREE.Mesh(pulsGeo, ladeMat);
    gruppe.add(p);
    pulse.push(p);
  }
  const ort = new THREE.Vector3();

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0.3, 6.4, 13], ziel: [0, 1.6, 0] },
      { position: [0.4, 3.0, 6.6], ziel: [-1.4, 1.0, 0.2] },
      { position: [9.4, 6.0, 8.0], ziel: [0.6, 1.8, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;
      const stand = ladung(s);

      // Ladebalken: Länge folgt dem Ladestand, die Helligkeit pulsiert
      for (const f of fuellungen) {
        f.mesh.scale.x = stand;
        f.mesh.position.x = f.links + (BALKEN_B * stand) / 2;
      }
      ladeMat.emissiveIntensity = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin(s * 2.6));

      // Pulse auf der Leitung: ihr Ort hängt am Ladestand, die Richtung folgt also dem Laden.
      for (let i = 0; i < pulse.length; i++) {
        const anteil = (((i / pulse.length + PULSE_JE_LADUNG * stand) % 1) + 1) % 1;
        pfad.getPointAt(anteil, ort);
        pulse[i].position.copy(ort);
        const ein = Math.min(1, anteil / 0.1);
        const aus = anteil > 0.9 ? 1 - (anteil - 0.9) / 0.1 : 1;
        pulse[i].scale.setScalar(Math.max(ein * aus, 0.0001));
      }

      luefter.rotation.z = s * 5;
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
