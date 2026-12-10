import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rohr, rundKoerper, zylinder, type AnlagenSzene } from '../szene';

/** Speicherblock links, Wärmetauscher in der Mitte, zwei Hallen rechts. */
const BLOCK_X = -2.6;
const BLOCK_B = 3.4;
const BLOCK_H = 2.8;
const BLOCK_T = 2.6;
const TAUSCHER_X = 0.6;
const TAUSCHER_R = 0.55;
const TAUSCHER_H = 2.2;
/** Wärmeperlen je Hallenleitung und ihre Geschwindigkeit (Leitungslängen pro Sekunde). */
const PERLEN_ANZAHL = 4;
const PERLEN_TEMPO = 0.16;
/** Glut: warmes Orange laut Spezifikation (Glühen „Orange/Papierbraun“), nur als Leuchtfarbe. */
const GLUT_ORANGE = 0xe0661f;

type Punkt = [number, number, number];

function kurve(punkte: Punkt[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    punkte.map(p => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
}

export function baueWaermespeicher(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'waermespeicher';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const braun = mattMaterial(FARBE.papierBraun, 0.9);
  const heiss = mattMaterial(FARBE.papierBraun, 0.75);
  const glutMat = new THREE.MeshStandardMaterial({
    // Dunkler Grundton, damit das Leuchten die Farbe bestimmt und satt bleibt.
    color: FARBE.deepTeal,
    emissive: GLUT_ORANGE,
    emissiveIntensity: 1.0,
    roughness: 0.9,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 4.2, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Speicherblock: gedämmte Hülle mit Bändern, vorn ein Fenster auf den glühenden Kern
  const blockY = 0.24 + BLOCK_H / 2;
  const block = rundKoerper(BLOCK_B, BLOCK_H, BLOCK_T, 0.36, mist);
  block.position.set(BLOCK_X, blockY, 0);
  gruppe.add(block);
  for (const y of [0.24 + 0.32, 0.24 + BLOCK_H - 0.3]) {
    const band = rundKoerper(BLOCK_B + 0.04, 0.16, BLOCK_T + 0.04, 0.1, petrol);
    band.position.set(BLOCK_X, y, 0);
    gruppe.add(band);
  }
  const deckel = rundKoerper(BLOCK_B - 0.3, 0.14, BLOCK_T - 0.3, 0.06, tief);
  deckel.position.set(BLOCK_X, 0.24 + BLOCK_H + 0.04, 0);
  gruppe.add(deckel);
  const fensterZ = BLOCK_T / 2;
  const rahmen = rundKoerper(2.2, 1.8, 0.1, 0.08, tief);
  rahmen.position.set(BLOCK_X, blockY + 0.05, fensterZ);
  gruppe.add(rahmen);
  // Kern aus Speichersteinen, 3 Reihen × 4 Spalten
  for (let reihe = 0; reihe < 3; reihe++) {
    for (let spalte = 0; spalte < 4; spalte++) {
      const stein = rundKoerper(0.42, 0.44, 0.08, 0.05, glutMat);
      stein.position.set(BLOCK_X - 0.75 + spalte * 0.5, blockY + 0.05 - 0.52 + reihe * 0.52, fensterZ + 0.07);
      gruppe.add(stein);
    }
  }

  // Wärmetauscher mit Lamellen und Lüfter oben
  const tauscherY = 0.24 + 0.3 + TAUSCHER_H / 2;
  const tauscher = zylinder(TAUSCHER_R, TAUSCHER_H, petrol, 44);
  tauscher.position.set(TAUSCHER_X, tauscherY, 0);
  gruppe.add(tauscher);
  const lamelleGeo = new THREE.TorusGeometry(TAUSCHER_R + 0.02, 0.035, 10, 44);
  for (let i = 0; i < 6; i++) {
    const lamelle = new THREE.Mesh(lamelleGeo, mist);
    lamelle.rotation.x = Math.PI / 2;
    lamelle.position.set(TAUSCHER_X, tauscherY - 0.75 + i * 0.3, 0);
    gruppe.add(lamelle);
  }
  for (const [dx, dz] of [
    [-0.32, -0.32],
    [0.32, -0.32],
    [-0.32, 0.32],
    [0.32, 0.32],
  ]) {
    const fuss = rundKoerper(0.14, 0.32, 0.14, 0.05, tief);
    fuss.position.set(TAUSCHER_X + dx, 0.24 + 0.16, dz);
    gruppe.add(fuss);
  }
  const tauscherOben = 0.24 + 0.3 + TAUSCHER_H;
  const luefterRing = new THREE.Mesh(new THREE.TorusGeometry(TAUSCHER_R - 0.05, 0.06, 12, 44), tief);
  luefterRing.rotation.x = Math.PI / 2;
  luefterRing.position.set(TAUSCHER_X, tauscherOben + 0.04, 0);
  gruppe.add(luefterRing);
  const luefter = new THREE.Group();
  luefter.position.set(TAUSCHER_X, tauscherOben + 0.05, 0);
  gruppe.add(luefter);
  luefter.add(zylinder(0.09, 0.08, slate, 20));
  for (let i = 0; i < 3; i++) {
    const fluegel = rundKoerper(0.36, 0.03, 0.14, 0.015, mist);
    const w = (i * Math.PI * 2) / 3;
    fluegel.position.set(Math.cos(w) * 0.24, 0, Math.sin(w) * 0.24);
    fluegel.rotation.y = -w;
    fluegel.rotation.x = 0.35;
    luefter.add(fluegel);
  }

  // Heißer Kreislauf zwischen Block und Tauscher (oben heiß, unten Rücklauf)
  const blockRechts = BLOCK_X + BLOCK_B / 2;
  gruppe.add(
    rohr(
      [
        [blockRechts - 0.05, 2.35, -0.5],
        [-0.3, 2.45, -0.5],
        [TAUSCHER_X - 0.2, 2.6, -0.35],
        [TAUSCHER_X - 0.2, tauscherOben - 0.25, -0.3],
      ],
      0.1,
      heiss,
    ),
  );
  gruppe.add(
    rohr(
      [
        [blockRechts - 0.05, 0.75, -0.5],
        [-0.3, 0.68, -0.5],
        [TAUSCHER_X - TAUSCHER_R + 0.05, 0.85, -0.25],
      ],
      0.08,
      slate,
    ),
  );

  // Zwei Hallen, die die Wärme abnehmen
  const hallen: { x: number; z: number; koerper: THREE.Material }[] = [
    { x: 3.35, z: -0.9, koerper: braun },
    { x: 4.45, z: 0.95, koerper: mist },
  ];
  for (const h of hallen) {
    const halle = rundKoerper(1.4, 1.7, 1.5, 0.26, h.koerper);
    halle.position.set(h.x, 0.24 + 0.85, h.z);
    gruppe.add(halle);
    const dach = rundKoerper(1.54, 0.16, 1.64, 0.07, tief);
    dach.position.set(h.x, 0.24 + 1.72, h.z);
    gruppe.add(dach);
    const tor = rundKoerper(0.66, 0.8, 0.06, 0.03, h.koerper === mist ? petrol : mist);
    tor.position.set(h.x, 0.24 + 0.4, h.z + 0.76);
    gruppe.add(tor);
  }

  // Rohre vom Tauscher zu den Hallen, über eine Rohrbrücke; Wärmeperlen wandern darin
  const tauscherRechts = TAUSCHER_X + TAUSCHER_R;
  const leitungen: Punkt[][] = [
    [
      [tauscherRechts - 0.05, 1.9, -0.2],
      [1.6, 2.35, -0.6],
      [2.3, 2.35, -0.9],
      [2.62, 1.55, -0.9],
    ],
    [
      [tauscherRechts - 0.05, 1.45, 0.2],
      [1.6, 2.15, 0.6],
      [2.9, 2.15, 0.95],
      [3.72, 1.5, 0.95],
    ],
  ];
  for (const punkte of leitungen) gruppe.add(rohr(punkte, 0.08, slate));
  const bruecke = rundKoerper(0.16, 2.0, 0.16, 0.06, tief);
  bruecke.position.set(1.95, 0.24 + 1.0, 0);
  gruppe.add(bruecke);
  const joch = rundKoerper(0.2, 0.12, 2.0, 0.05, tief);
  joch.position.set(1.95, 2.14, 0);
  gruppe.add(joch);

  const pfade = leitungen.map(kurve);
  const perleGeo = new THREE.SphereGeometry(0.12, 20, 14);
  const perlen: { mesh: THREE.Mesh; pfad: THREE.CatmullRomCurve3; versatz: number }[] = [];
  pfade.forEach((pfad, j) => {
    for (let i = 0; i < PERLEN_ANZAHL; i++) {
      const perle = new THREE.Mesh(perleGeo, glutMat);
      gruppe.add(perle);
      perlen.push({ mesh: perle, pfad, versatz: i / PERLEN_ANZAHL + j * 0.13 });
    }
  });
  const ort = new THREE.Vector3();

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0.4, 6.2, 13], ziel: [0, 1.6, 0] },
      { position: [0.2, 3.3, 7.2], ziel: [-2.0, 1.6, 0.4] },
      { position: [9.2, 6.2, 8.2], ziel: [0.5, 1.5, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;

      // Glühen pulsiert langsam: zwei überlagerte Schwingungen
      const puls = 0.5 + 0.35 * Math.sin(s * 1.6) + 0.15 * Math.sin(s * 3.7 + 0.8);
      glutMat.emissiveIntensity = 0.6 + 0.8 * puls;

      for (const p of perlen) {
        const anteil = (((p.versatz + s * PERLEN_TEMPO) % 1) + 1) % 1;
        p.pfad.getPointAt(anteil, ort);
        p.mesh.position.copy(ort);
        const ein = Math.min(1, anteil / 0.1);
        const aus = anteil > 0.9 ? 1 - (anteil - 0.9) / 0.1 : 1;
        p.mesh.scale.setScalar(Math.max(ein * aus, 0.0001));
      }

      luefter.rotation.y = s * 2.4;
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
