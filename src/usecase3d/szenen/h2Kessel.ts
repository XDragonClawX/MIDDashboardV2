import * as THREE from 'three';
import { FARBE, gibFrei, markiereFluechtig, mattMaterial, rohr, rundKoerper, zylinder, type AnlagenSzene } from '../szene';

/** Liegender Behälter (Achse X) mit gewölbten Böden, mittig um den Ursprung. */
function liegenderBehaelter(r: number, laenge: number, mat: THREE.Material, boden = 0.55): THREE.Group {
  const g = new THREE.Group();
  const mantel = zylinder(r, laenge, mat, 48);
  mantel.rotation.z = Math.PI / 2;
  g.add(mantel);
  const kappeGeo = new THREE.SphereGeometry(r, 48, 24);
  for (const seite of [-1, 1]) {
    const kappe = new THREE.Mesh(kappeGeo, mat);
    kappe.scale.set(boden, 1, 1);
    kappe.position.x = (seite * laenge) / 2;
    kappe.castShadow = true;
    kappe.receiveShadow = true;
    g.add(kappe);
  }
  return g;
}

/** Ring um einen liegenden Behälter (Achse X). */
function band(r: number, breite: number, mat: THREE.Material): THREE.Mesh {
  const b = zylinder(r, breite, mat, 48);
  b.rotation.z = Math.PI / 2;
  return b;
}

const DAMPF_ANZAHL = 7;
const DAMPF_HOEHE = 1.6;

export function baueH2Kessel(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'h2-kessel';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const cyan = mattMaterial(FARBE.cyan, 0.6);
  const braun = mattMaterial(FARBE.papierBraun, 0.9);
  const dampfMat = mattMaterial(FARBE.canvas, 1);

  // Sockel
  const sockel = rundKoerper(10.8, 0.24, 4.2, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Liegende H₂-Tanks links, auf Sätteln
  const tankR = 0.42;
  for (const z of [-1.0, 0, 1.0]) {
    const tank = liegenderBehaelter(tankR, 2.3, mist);
    tank.position.set(-3.7, 0.36 + tankR, z);
    gruppe.add(tank);
    const ring = band(tankR + 0.012, 0.16, cyan);
    ring.position.set(-3.7, 0.36 + tankR, z);
    gruppe.add(ring);
    for (const x of [-4.4, -3.0]) {
      const sattel = rundKoerper(0.24, 0.3, 0.62, 0.08, slate);
      sattel.position.set(x, 0.33, z);
      gruppe.add(sattel);
    }
  }

  // Kessel in der Mitte
  const kesselR = 0.95;
  const kesselY = 0.5 + kesselR;
  const kessel = liegenderBehaelter(kesselR, 3.0, petrol, 0.38);
  kessel.position.set(0.75, kesselY, 0);
  gruppe.add(kessel);
  for (const x of [-0.25, 0.75, 1.75]) {
    const b = band(kesselR + 0.015, 0.1, tief);
    b.position.set(x, kesselY, 0);
    gruppe.add(b);
  }
  for (const x of [-0.2, 1.7]) {
    const sattel = rundKoerper(0.4, 0.5, 1.5, 0.12, tief);
    sattel.position.set(x, 0.45, 0);
    gruppe.add(sattel);
  }

  // Brennergehäuse am linken Kesselboden mit Schauöffnung nach vorn
  const brennerX = -1.55;
  const brenner = rundKoerper(0.9, 1.25, 1.25, 0.24, tief);
  brenner.position.set(brennerX, kesselY, 0);
  gruppe.add(brenner);
  const fenster = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 16, 48), slate);
  fenster.position.set(brennerX, kesselY, 0.64);
  gruppe.add(fenster);
  const nische = zylinder(0.3, 0.04, mattMaterial(FARBE.deepTeal, 1), 40);
  nische.rotation.x = Math.PI / 2;
  nische.position.set(brennerX, kesselY, 0.63);
  gruppe.add(nische);

  // Flamme: außen Cyan (Wasserstoff), innen ein kleiner gelber Kern
  const flammeAussenMat = new THREE.MeshStandardMaterial({
    color: FARBE.cyan,
    emissive: FARBE.cyan,
    emissiveIntensity: 1.2,
    roughness: 0.5,
    metalness: 0,
  });
  const flammeKernMat = new THREE.MeshStandardMaterial({
    color: FARBE.signalGelb,
    emissive: FARBE.signalGelb,
    emissiveIntensity: 1.1,
    roughness: 0.5,
    metalness: 0,
  });
  const flamme = new THREE.Group();
  flamme.position.set(brennerX, kesselY - 0.16, 0.68);
  const aussen = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 28), flammeAussenMat);
  aussen.position.y = 0.22;
  const aussenFuss = new THREE.Mesh(new THREE.SphereGeometry(0.14, 28, 16), flammeAussenMat);
  aussenFuss.scale.z = 0.6;
  aussen.scale.z = 0.6;
  // Der Kern sitzt vor der äußeren Flamme, damit er sichtbar bleibt.
  const kern = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 20), flammeKernMat);
  kern.position.set(0, 0.1, 0.09);
  const kernFuss = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 12), flammeKernMat);
  kernFuss.position.set(0, -0.01, 0.09);
  flamme.add(aussen, aussenFuss, kern, kernFuss);
  gruppe.add(flamme);

  // H₂-Leitung: je Tank ein Abgang in eine Sammelleitung am Boden, von dort zum Brenner
  const sammelX = -2.05;
  const sammelY = 0.42;
  for (const z of [-1.0, 0, 1.0]) {
    gruppe.add(
      rohr(
        [
          [-2.32, 0.36 + tankR, z],
          [-2.16, 0.62, z],
          [sammelX, sammelY + 0.02, z],
        ],
        0.045,
        cyan,
      ),
    );
  }
  const sammler = zylinder(0.065, 2.1, cyan, 24);
  sammler.rotation.x = Math.PI / 2;
  sammler.position.set(sammelX, sammelY, 0);
  gruppe.add(sammler);
  gruppe.add(
    rohr(
      [
        [sammelX, sammelY, 0.35],
        [-1.75, sammelY, 0.35],
        [-1.55, 0.6, 0.3],
        [-1.55, kesselY - 0.6, 0.3],
      ],
      0.055,
      cyan,
    ),
  );

  // Dampfleitung vom Kesselscheitel zur Halle, mit Abblaserohr
  const dampfRohr = rohr(
    [
      [1.4, kesselY + kesselR - 0.05, 0],
      [1.4, 3.05, 0],
      [1.9, 3.45, 0],
      [3.4, 3.45, 0],
      [3.95, 3.0, 0],
      [3.95, 2.35, 0],
    ],
    0.12,
    slate,
  );
  gruppe.add(dampfRohr);
  const abblase = zylinder(0.13, 0.7, slate, 32);
  abblase.position.set(2.65, 3.75, 0);
  gruppe.add(abblase);
  const abblaseRand = zylinder(0.17, 0.08, tief, 32);
  abblaseRand.position.set(2.65, 4.1, 0);
  gruppe.add(abblaseRand);

  // Prozesswärme-Abnehmer: kleine Halle der Papierfertigung
  const halle = rundKoerper(1.7, 2.1, 2.4, 0.3, braun);
  halle.position.set(4.25, 1.29, 0);
  gruppe.add(halle);
  const dach = rundKoerper(1.84, 0.16, 2.54, 0.07, tief);
  dach.position.set(4.25, 2.38, 0);
  gruppe.add(dach);
  const tor = rundKoerper(0.8, 0.95, 0.06, 0.03, mist);
  tor.position.set(4.25, 0.72, 1.2);
  gruppe.add(tor);

  // Aufsteigende Dampfkugeln über dem Abblaserohr
  const dampfGeo = new THREE.SphereGeometry(1, 24, 16);
  const dampf: THREE.Mesh[] = [];
  for (let i = 0; i < DAMPF_ANZAHL; i++) {
    // Dampf ist nicht fest: zählt weder für den Schattenausschnitt noch für die Höhe der KI-Scheibe.
    const kugel = markiereFluechtig(new THREE.Mesh(dampfGeo, dampfMat));
    kugel.castShadow = false;
    gruppe.add(kugel);
    dampf.push(kugel);
  }

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0, 5.8, 13], ziel: [0.2, 1.7, 0] },
      { position: [-4.4, 3.6, 8.4], ziel: [-1.4, 1.4, 0.3] },
      { position: [8.6, 6.2, 8.4], ziel: [0.3, 1.6, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;

      // Flamme pulsiert weich: zwei überlagerte Schwingungen, Wert in [0, 1]
      const puls = 0.5 + 0.35 * Math.sin(s * 5.1) + 0.15 * Math.sin(s * 11.3 + 1.2);
      flamme.scale.set(1 + 0.06 * puls, 0.88 + 0.24 * puls, 1);
      flammeAussenMat.emissiveIntensity = 0.9 + 0.6 * puls;
      flammeKernMat.emissiveIntensity = 0.8 + 0.5 * puls;

      // Dampf steigt auf, wird größer, löst sich oben auf
      for (let i = 0; i < dampf.length; i++) {
        const anteil = (((s * 0.32 + i / dampf.length) % 1) + 1) % 1;
        const kugel = dampf[i];
        kugel.position.set(
          2.65 + Math.sin(anteil * 5 + i) * 0.12 + anteil * 0.5,
          4.2 + anteil * DAMPF_HOEHE,
          Math.cos(anteil * 4 + i * 1.7) * 0.1,
        );
        const ausblenden = anteil > 0.75 ? 1 - (anteil - 0.75) / 0.25 : 1;
        const einblenden = Math.min(1, anteil / 0.08);
        const groesse = (0.09 + anteil * 0.24) * ausblenden * einblenden;
        kugel.scale.setScalar(Math.max(groesse, 0.0001));
      }
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
