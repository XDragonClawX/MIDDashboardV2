import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rundKoerper, zylinder, type AnlagenSzene } from '../szene';

/** Großwalze: Achse entlang X. */
const WALZE_X = -0.3;
const WALZE_Y = 1.75;
const WALZE_Z = -0.4;
const WALZE_R = 0.85;
const WALZE_LAENGE = 5.6;
/** Langsames Drehen der Walze in Radiant pro Sekunde. */
const WALZE_TEMPO = 0.3;

/** Roboter: Fahrschiene vor der Walze, Gelenkhöhen und Armlängen. */
const SCHIENE_Z = 1.55;
const SCHULTER_Y = 0.95;
const OBERARM = 1.55;
const UNTERARM = 1.2;
/** Abstand Handgelenk → Werkzeugspitze. */
const WERKZEUG = 0.36;
/** Halbe Fahrstrecke entlang der Walze. */
const FAHRWEG = 2.1;

/** Achse eines Zylinders auf X legen (Gelenke, Lager). */
function querAchse(r: number, laenge: number, mat: THREE.Material): THREE.Mesh {
  const z = zylinder(r, laenge, mat, 32);
  z.rotation.z = Math.PI / 2;
  return z;
}

/**
 * Zweigelenk-Kinematik in der Y-Z-Ebene. Winkel zählen von +Y nach +Z
 * (so wie `rotation.x`). Liefert Schulter- und Ellbogenwinkel, Ellbogen oben.
 */
function gelenkWinkel(dy: number, dz: number): [number, number] {
  const d = Math.min(Math.hypot(dy, dz), OBERARM + UNTERARM - 1e-6);
  const c = (d * d - OBERARM * OBERARM - UNTERARM * UNTERARM) / (2 * OBERARM * UNTERARM);
  const ellbogen = -Math.acos(Math.min(1, Math.max(-1, c)));
  const schulter =
    Math.atan2(dz, dy) - Math.atan2(UNTERARM * Math.sin(ellbogen), OBERARM + UNTERARM * Math.cos(ellbogen));
  return [schulter, ellbogen];
}

export function baueRoboterzelleWalze(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'roboterzelle-walze';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const braun = mattMaterial(FARBE.papierBraun, 0.9);
  const gruen = mattMaterial(FARBE.textilGruen, 0.85);
  const gelb = new THREE.MeshStandardMaterial({
    color: FARBE.signalGelb,
    emissive: FARBE.signalGelb,
    emissiveIntensity: 0.9,
    roughness: 0.5,
    metalness: 0,
  });
  const schirmMat = new THREE.MeshStandardMaterial({
    color: FARBE.cyan,
    emissive: FARBE.cyan,
    emissiveIntensity: 0.5,
    roughness: 0.6,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 4.2, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Böcke mit Lagern, durchgehende Achse
  const bockHoehe = WALZE_Y - 0.24;
  for (const x of [WALZE_X - WALZE_LAENGE / 2 - 0.45, WALZE_X + WALZE_LAENGE / 2 + 0.45]) {
    const bock = rundKoerper(0.62, bockHoehe, 1.1, 0.14, tief);
    bock.position.set(x, 0.24 + bockHoehe / 2, WALZE_Z);
    gruppe.add(bock);
    const lager = querAchse(0.32, 0.56, slate);
    lager.position.set(x, WALZE_Y, WALZE_Z);
    gruppe.add(lager);
  }
  const zapfen = querAchse(0.2, WALZE_LAENGE + 1.2, slate);
  zapfen.position.set(WALZE_X, WALZE_Y, WALZE_Z);
  gruppe.add(zapfen);

  // Großwalze: dreht als Ganzes um X; Längsleisten machen das Drehen sichtbar
  const walze = new THREE.Group();
  walze.position.set(WALZE_X, WALZE_Y, WALZE_Z);
  gruppe.add(walze);
  walze.add(querAchse(WALZE_R, WALZE_LAENGE, petrol));
  for (const seite of [-1, 1]) {
    const stirn = querAchse(WALZE_R + 0.02, 0.14, tief);
    stirn.position.x = seite * (WALZE_LAENGE / 2 - 0.05);
    walze.add(stirn);
  }
  // Drei Längsleisten
  const leisteGeo = new THREE.BoxGeometry(WALZE_LAENGE - 0.3, 0.05, 0.14);
  for (let i = 0; i < 3; i++) {
    const w = (i * Math.PI * 2) / 3;
    const leiste = new THREE.Mesh(leisteGeo, braun);
    leiste.position.set(0, Math.sin(w) * (WALZE_R + 0.012), Math.cos(w) * (WALZE_R + 0.012));
    leiste.rotation.x = Math.PI / 2 - w;
    walze.add(leiste);
  }

  // Fahrschiene vor der Walze
  const schiene = rundKoerper(7.2, 0.14, 0.56, 0.06, slate);
  schiene.position.set(WALZE_X, 0.31, SCHIENE_Z);
  gruppe.add(schiene);

  // Roboter auf dem Fahrwagen
  const wagen = new THREE.Group();
  wagen.position.z = SCHIENE_Z;
  gruppe.add(wagen);
  const platte = rundKoerper(0.95, 0.16, 0.85, 0.07, tief);
  platte.position.y = 0.46;
  wagen.add(platte);
  const fuss = zylinder(0.42, 0.4, tief, 36);
  fuss.position.y = 0.72;
  wagen.add(fuss);

  const schulter = new THREE.Group();
  schulter.position.y = SCHULTER_Y;
  wagen.add(schulter);
  schulter.add(querAchse(0.3, 0.62, petrol));
  const oberarm = rundKoerper(0.4, OBERARM, 0.42, 0.17, mist);
  oberarm.position.y = OBERARM / 2;
  schulter.add(oberarm);

  const ellbogen = new THREE.Group();
  ellbogen.position.y = OBERARM;
  schulter.add(ellbogen);
  ellbogen.add(querAchse(0.24, 0.52, petrol));
  const unterarm = rundKoerper(0.3, UNTERARM, 0.32, 0.13, mist);
  unterarm.position.y = UNTERARM / 2;
  ellbogen.add(unterarm);

  const hand = new THREE.Group();
  hand.position.y = UNTERARM;
  ellbogen.add(hand);
  const handGelenk = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), petrol);
  handGelenk.castShadow = true;
  hand.add(handGelenk);
  const spindel = zylinder(0.09, 0.22, slate, 24);
  spindel.position.y = 0.15;
  hand.add(spindel);
  // Werkzeugscheibe dreht schnell; die Kerbe zeigt die Drehung
  const scheibe = new THREE.Group();
  scheibe.position.y = 0.29;
  hand.add(scheibe);
  scheibe.add(zylinder(0.19, 0.08, gruen, 32));
  const kerbe = rundKoerper(0.1, 0.09, 0.05, 0.02, tief);
  kerbe.position.x = 0.14;
  scheibe.add(kerbe);
  const funke = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), gelb);
  funke.position.y = WERKZEUG - 0.01;
  hand.add(funke);

  // Schaltschrank mit Bildschirm und Statuslampe
  const schrank = rundKoerper(0.9, 1.7, 0.7, 0.14, slate);
  schrank.position.set(4.35, 0.24 + 0.85, 0.9);
  gruppe.add(schrank);
  const schirm = rundKoerper(0.56, 0.38, 0.04, 0.03, schirmMat);
  schirm.position.set(4.35, 1.45, 1.26);
  gruppe.add(schirm);
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 14), gelb);
  lampe.position.set(4.35, 2.04, 0.9);
  gruppe.add(lampe);

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [-2.6, 6.4, 12.6], ziel: [0, 1.6, 0] },
      { position: [3.8, 3.6, 6.6], ziel: [-0.4, 1.6, 0.3] },
      { position: [-9.4, 6.0, 7.8], ziel: [0, 1.5, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;

      walze.rotation.x = s * WALZE_TEMPO;

      // Der Wagen fährt die Walze sanft hin und her ab.
      wagen.position.x = WALZE_X + FAHRWEG * Math.sin(s * 0.22);

      // Werkzeugspitze auf der Walzenoberfläche, leicht auf und ab entlang des Umfangs.
      const beta = 0.3 + 0.16 * Math.sin(s * 0.7);
      const rr = WALZE_R + 0.01;
      const spitzeY = WALZE_Y + rr * Math.sin(beta);
      const spitzeZ = WALZE_Z + rr * Math.cos(beta);
      const handY = spitzeY + WERKZEUG * Math.sin(beta);
      const handZ = spitzeZ + WERKZEUG * Math.cos(beta);
      const [a1, a2] = gelenkWinkel(handY - SCHULTER_Y, handZ - SCHIENE_Z);
      schulter.rotation.x = a1;
      ellbogen.rotation.x = a2;
      // Das Werkzeug zeigt zur Walzenachse.
      hand.rotation.x = Math.atan2(-Math.cos(beta), -Math.sin(beta)) - (a1 + a2);

      scheibe.rotation.y = s * 9;
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
