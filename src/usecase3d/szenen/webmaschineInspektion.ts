import * as THREE from 'three';
import { FARBE, gibFrei, markiereFluechtig, mattMaterial, rundKoerper, walze, zylinder, type AnlagenSzene } from '../szene';

/** Höhe der Oberkante der Gewebebahn. */
const BAHN_Y = 1.35;
/** Warenrand am Webstuhl, wo das Gewebe entsteht. */
const BAHN_START = -3.3;
const BAHN_TIEFE = 2.2;
/** Bahngeschwindigkeit in Einheiten pro Sekunde. */
const BAHN_TEMPO = 0.5;
const STREIFEN_ANZAHL = 16;
/** Warenbaum rechts: die Bahn läuft oben tangential auf. */
const WARENBAUM_X = 4.3;
const WARENBAUM_R = 0.5;
const BAHN_ENDE = WARENBAUM_X;
/** Kamerabrücke und Scanbereich. */
const BRUECKE_X = 0.8;
const BRUECKE_Y = 2.55;
const SCAN_HUB = 0.95;
/** Takt des Webstuhls (Fachwechsel) in Schwingungen pro Sekunde. */
const WEBTAKT = 1.1;

export function baueWebmaschineInspektion(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'webmaschine-inspektion';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const gewebe = mattMaterial(FARBE.textilGruen, 0.95);
  const faden = mattMaterial(FARBE.mist, 0.95);
  const gelb = new THREE.MeshStandardMaterial({
    color: FARBE.signalGelb,
    emissive: FARBE.signalGelb,
    emissiveIntensity: 0.6,
    roughness: 0.5,
    metalness: 0,
  });
  const scanMat = new THREE.MeshStandardMaterial({
    color: FARBE.cyan,
    emissive: FARBE.cyan,
    emissiveIntensity: 1.4,
    roughness: 0.5,
    metalness: 0,
  });
  const linseMat = new THREE.MeshStandardMaterial({
    color: FARBE.cyan,
    emissive: FARBE.cyan,
    emissiveIntensity: 0.7,
    roughness: 0.4,
    metalness: 0,
  });
  const lichtMat = new THREE.MeshBasicMaterial({
    color: FARBE.cyan,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 3.8, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Webstuhl links: offene Seitenrahmen, Querhaupt, Kettbaum
  const stuhlX = -4.05;
  for (const z of [-1.4, 1.4]) {
    for (const dx of [-0.82, 0.82]) {
      const pfosten = rundKoerper(0.26, 1.95, 0.24, 0.1, petrol);
      pfosten.position.set(stuhlX + dx, 0.24 + 0.975, z);
      gruppe.add(pfosten);
    }
    for (const y of [0.42, 2.0]) {
      const riegel = rundKoerper(1.9, 0.24, 0.24, 0.1, petrol);
      riegel.position.set(stuhlX, y, z);
      gruppe.add(riegel);
    }
  }
  const querhaupt = rundKoerper(0.5, 0.3, 3.04, 0.12, tief);
  querhaupt.position.set(stuhlX + 0.1, 2.25, 0);
  gruppe.add(querhaupt);
  const kettbaum = walze(0.34, 2.5, gewebe, faden);
  kettbaum.position.set(-4.65, 0.85, 0);
  gruppe.add(kettbaum);
  // Kettfäden: dünne Lage vom Kettbaum zu den Schäften
  const kette = rundKoerper(1.1, 0.02, BAHN_TIEFE * 0.96, 0.008, faden);
  kette.position.set(-4.2, 1.22, 0);
  kette.rotation.z = 0.22;
  gruppe.add(kette);

  // Zwei Schäfte heben und senken sich gegenläufig
  const schaefte: THREE.Mesh[] = [];
  for (const x of [-3.98, -3.78]) {
    const schaft = rundKoerper(0.08, 0.95, 2.5, 0.035, mist);
    schaft.position.set(x, BAHN_Y, 0);
    gruppe.add(schaft);
    schaefte.push(schaft);
  }
  // Weblade: schwingt um ihren Fuß und schlägt den Schussfaden an
  const lade = new THREE.Group();
  lade.position.set(-3.52, 0.55, 0);
  gruppe.add(lade);
  const ladeBalken = rundKoerper(0.14, 0.16, 2.6, 0.06, tief);
  ladeBalken.position.y = BAHN_Y - 0.55 + 0.12;
  lade.add(ladeBalken);
  for (const z of [-1.2, 1.2]) {
    const arm = rundKoerper(0.1, BAHN_Y - 0.55 + 0.1, 0.1, 0.04, slate);
    arm.position.set(0, (BAHN_Y - 0.55 + 0.1) / 2, z);
    lade.add(arm);
  }

  // Gewebebahn mit wandernden Schussfäden
  const bahnLaenge = BAHN_ENDE - BAHN_START;
  const bahn = rundKoerper(bahnLaenge, 0.03, BAHN_TIEFE, 0.012, gewebe);
  bahn.position.set((BAHN_START + BAHN_ENDE) / 2, BAHN_Y - 0.015, 0);
  gruppe.add(bahn);
  // Kettfäden längs (ruhend) und Schussfäden quer (wandernd) ergeben das Gewebebild
  const kettGeo = new THREE.BoxGeometry(bahnLaenge - 0.1, 0.008, 0.035);
  for (let i = 0; i < 7; i++) {
    const k = new THREE.Mesh(kettGeo, faden);
    k.position.set((BAHN_START + BAHN_ENDE) / 2, BAHN_Y + 0.003, -0.9 + i * 0.3);
    k.receiveShadow = true;
    gruppe.add(k);
  }
  const streifenGeo = new THREE.BoxGeometry(0.04, 0.01, BAHN_TIEFE * 0.94);
  const streifen: THREE.Mesh[] = [];
  for (let i = 0; i < STREIFEN_ANZAHL; i++) {
    const s = new THREE.Mesh(streifenGeo, faden);
    s.position.y = BAHN_Y + 0.004;
    s.receiveShadow = true;
    gruppe.add(s);
    streifen.push(s);
  }

  // Leitrollen unter der Bahn auf einem Gestell
  const rollenR = 0.16;
  const rollen: THREE.Mesh[] = [];
  for (const x of [-2.6, -0.9, 2.5]) {
    const w = walze(rollenR, 2.45, slate, mist);
    w.position.set(x, BAHN_Y - rollenR, 0);
    gruppe.add(w);
    rollen.push(w);
    for (const z of [-1.32, 1.32]) {
      const bock = rundKoerper(0.22, BAHN_Y - rollenR - 0.24, 0.16, 0.06, tief);
      bock.position.set(x, 0.24 + (BAHN_Y - rollenR - 0.24) / 2, z);
      gruppe.add(bock);
    }
  }

  // Warenbaum rechts auf Böcken
  const warenbaumY = BAHN_Y - WARENBAUM_R;
  for (const z of [-1.35, 1.35]) {
    const bock = rundKoerper(0.46, warenbaumY - 0.1, 0.24, 0.1, tief);
    bock.position.set(WARENBAUM_X, 0.24 + (warenbaumY - 0.1) / 2, z);
    gruppe.add(bock);
  }
  const achse = zylinder(0.08, 2.9, slate, 24);
  achse.rotation.x = Math.PI / 2;
  achse.position.set(WARENBAUM_X, warenbaumY, 0);
  gruppe.add(achse);
  const warenbaum = walze(WARENBAUM_R, 2.25, gewebe, faden);
  warenbaum.position.set(WARENBAUM_X, warenbaumY, 0);
  gruppe.add(warenbaum);

  // Kamerabrücke über der Bahn
  for (const z of [-1.5, 1.5]) {
    const pfosten = rundKoerper(0.26, BRUECKE_Y - 0.24, 0.26, 0.1, tief);
    pfosten.position.set(BRUECKE_X, 0.24 + (BRUECKE_Y - 0.24) / 2, z);
    gruppe.add(pfosten);
  }
  const traverse = rundKoerper(0.5, 0.32, 3.36, 0.14, petrol);
  traverse.position.set(BRUECKE_X, BRUECKE_Y + 0.1, 0);
  gruppe.add(traverse);
  const lichtLeiste = rundKoerper(0.16, 0.1, 2.5, 0.04, mist);
  lichtLeiste.position.set(BRUECKE_X, BRUECKE_Y - 0.12, 0);
  gruppe.add(lichtLeiste);
  for (const z of [-0.95, -0.32, 0.32, 0.95]) {
    const kamera = rundKoerper(0.26, 0.26, 0.24, 0.07, slate);
    kamera.position.set(BRUECKE_X + 0.32, BRUECKE_Y - 0.14, z);
    gruppe.add(kamera);
    const linse = zylinder(0.065, 0.04, linseMat, 20);
    linse.position.set(BRUECKE_X + 0.32, BRUECKE_Y - 0.29, z);
    gruppe.add(linse);
  }
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 14), gelb);
  lampe.position.set(BRUECKE_X, BRUECKE_Y + 0.33, 1.5);
  gruppe.add(lampe);

  // Scan-Lichtlinie auf der Bahn und der Lichtfächer von der Leiste herab
  const scanLinie = rundKoerper(0.08, 0.016, BAHN_TIEFE * 0.98, 0.007, scanMat);
  scanLinie.castShadow = false;
  gruppe.add(scanLinie);
  const scanSchein = markiereFluechtig(new THREE.Mesh(new THREE.PlaneGeometry(0.45, BAHN_TIEFE * 0.98), lichtMat));
  scanSchein.rotation.x = -Math.PI / 2;
  gruppe.add(scanSchein);
  const faecherHoehe = BRUECKE_Y - 0.17 - BAHN_Y;
  const faecher = markiereFluechtig(new THREE.Group());
  faecher.position.set(BRUECKE_X, BRUECKE_Y - 0.17, 0);
  gruppe.add(faecher);
  const faecherFlaeche = new THREE.Mesh(new THREE.PlaneGeometry(BAHN_TIEFE * 0.98, faecherHoehe), lichtMat);
  faecherFlaeche.rotation.y = Math.PI / 2;
  faecherFlaeche.position.y = -faecherHoehe / 2;
  faecher.add(faecherFlaeche);

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [-1.6, 6.4, 12.6], ziel: [0, 1.3, 0] },
      { position: [4.2, 4.3, 6.7], ziel: [0.8, 1.5, 0] },
      { position: [-9.4, 5.4, 7.6], ziel: [0.3, 1.2, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;
      const weg = s * BAHN_TEMPO;

      for (let i = 0; i < streifen.length; i++) {
        const anteil = (((i / streifen.length + weg / bahnLaenge) % 1) + 1) % 1;
        streifen[i].position.x = BAHN_START + 0.05 + anteil * (bahnLaenge - 0.1);
      }
      // Abrollen ohne Schlupf: Leitrollen unter der Bahn, Warenbaum mit der Bahn oben.
      for (const r of rollen) r.rotation.y = -weg / rollenR;
      warenbaum.rotation.y = -weg / WARENBAUM_R;

      const takt = s * WEBTAKT * Math.PI * 2;
      schaefte[0].position.y = BAHN_Y + 0.12 * Math.sin(takt);
      schaefte[1].position.y = BAHN_Y - 0.12 * Math.sin(takt);
      lade.rotation.z = -0.1 * (0.5 + 0.5 * Math.cos(takt * 2));

      // Die Lichtlinie fährt unter der Brücke über die Bahn hin und her.
      const dx = SCAN_HUB * Math.sin(s * 0.9);
      scanLinie.position.set(BRUECKE_X + dx, BAHN_Y + 0.008, 0);
      scanSchein.position.set(BRUECKE_X + dx, BAHN_Y + 0.012, 0);
      faecher.rotation.z = Math.atan2(dx, faecherHoehe);
      faecher.scale.y = Math.hypot(dx, faecherHoehe) / faecherHoehe;
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
