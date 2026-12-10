import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rohr, rundKoerper, walze, zylinder, type AnlagenSzene } from '../szene';

/** Förderband: Startpunkt unten links, Länge und Steigung. */
const BAND_START: [number, number] = [-4.75, 0.8];
const BAND_LAENGE = 3.5;
const BAND_WINKEL = 0.4;
/** Bandgeschwindigkeit in Einheiten pro Sekunde. */
const BAND_TEMPO = 0.35;
const BALLEN_ANZAHL = 5;
const ROLLE_R = 0.12;

const REAKTOR_X = 0.4;
const REAKTOR_R = 1.15;
const REAKTOR_UNTEN = 0.8;
const REAKTOR_OBEN = 3.0;

/** Halbkugel (oben oder unten) als Behälterboden. */
function boden(r: number, oben: boolean, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.SphereGeometry(r, 48, 16, 0, Math.PI * 2, oben ? 0 : Math.PI / 2, Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function baueRecyclingReaktor(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'recycling-reaktor';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const violett = mattMaterial(FARBE.chemieViolett, 0.8);
  const gruen = mattMaterial(FARBE.textilGruen, 0.9);
  const braun = mattMaterial(FARBE.papierBraun, 0.9);
  const glutMat = new THREE.MeshStandardMaterial({
    color: FARBE.chemieViolett,
    emissive: FARBE.chemieViolett,
    emissiveIntensity: 0.8,
    roughness: 0.6,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 4.0, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Schräges Förderband: lokale X-Achse läuft das Band hinauf
  const band = new THREE.Group();
  band.position.set(BAND_START[0], BAND_START[1], 0);
  band.rotation.z = BAND_WINKEL;
  gruppe.add(band);
  const rahmen = rundKoerper(BAND_LAENGE + 0.2, 0.16, 1.0, 0.07, tief);
  rahmen.position.set(BAND_LAENGE / 2, -0.05, 0);
  band.add(rahmen);
  const gurt = rundKoerper(BAND_LAENGE, 0.05, 0.84, 0.02, slate);
  gurt.position.set(BAND_LAENGE / 2, 0.06, 0);
  band.add(gurt);
  const rollen: THREE.Mesh[] = [];
  for (const x of [0, BAND_LAENGE]) {
    const w = walze(ROLLE_R, 0.96, slate, mist);
    w.position.set(x, 0.0, 0);
    band.add(w);
    rollen.push(w);
  }
  // Stützen vom Sockel bis unter das Band
  for (const d of [0.5, 1.8, 3.1]) {
    const x = BAND_START[0] + d * Math.cos(BAND_WINKEL);
    const y = BAND_START[1] + d * Math.sin(BAND_WINKEL) - 0.15;
    for (const z of [-0.38, 0.38]) {
      const stuetze = rundKoerper(0.14, y - 0.24, 0.14, 0.05, tief);
      stuetze.position.set(x, 0.24 + (y - 0.24) / 2, z);
      gruppe.add(stuetze);
    }
  }

  // Faserballen in gemischten Farben, mit Umreifung
  const umreifungGeo = new THREE.BoxGeometry(0.035, 0.37, 0.63);
  const ballenMats = [gruen, braun, mist, gruen, braun];
  const ballen: THREE.Mesh[] = [];
  for (let i = 0; i < BALLEN_ANZAHL; i++) {
    const b = rundKoerper(0.5, 0.36, 0.62, 0.1, ballenMats[i % ballenMats.length]);
    for (const x of [-0.12, 0.12]) {
      const umreifung = new THREE.Mesh(umreifungGeo, tief);
      umreifung.position.x = x;
      b.add(umreifung);
    }
    band.add(b);
    ballen.push(b);
  }

  // Trichter am Bandende mit Rutsche in den Reaktor
  const trichterMat = mattMaterial(FARBE.slate, 0.75);
  trichterMat.side = THREE.DoubleSide;
  const trichter = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.2, 0.7, 40, 1, true), trichterMat);
  trichter.castShadow = true;
  trichter.receiveShadow = true;
  trichter.position.set(-1.25, 1.75, 0);
  gruppe.add(trichter);
  const trichterRand = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 12, 40), tief);
  trichterRand.rotation.x = Math.PI / 2;
  trichterRand.position.set(-1.25, 2.1, 0);
  gruppe.add(trichterRand);
  gruppe.add(
    rohr(
      [
        [-1.25, 1.4, 0],
        [-1.1, 1.2, 0],
        [REAKTOR_X - REAKTOR_R + 0.05, 1.15, 0],
      ],
      0.16,
      slate,
    ),
  );
  const trichterStuetze = rundKoerper(0.14, 1.0, 0.14, 0.05, tief);
  trichterStuetze.position.set(-1.25, 0.74, 0);
  gruppe.add(trichterStuetze);

  // Reaktorbehälter auf vier Füßen
  for (const winkel of [0.785, 2.356, 3.927, 5.498]) {
    const fuss = rundKoerper(0.2, 0.62, 0.2, 0.07, tief);
    fuss.position.set(REAKTOR_X + Math.cos(winkel) * 0.82, 0.24 + 0.31, Math.sin(winkel) * 0.82);
    gruppe.add(fuss);
  }
  const mantelHoehe = REAKTOR_OBEN - REAKTOR_UNTEN;
  const mantel = zylinder(REAKTOR_R, mantelHoehe, petrol, 48);
  mantel.position.set(REAKTOR_X, REAKTOR_UNTEN + mantelHoehe / 2, 0);
  gruppe.add(mantel);
  const unterboden = boden(REAKTOR_R, false, petrol);
  unterboden.scale.y = 0.35;
  unterboden.position.set(REAKTOR_X, REAKTOR_UNTEN, 0);
  gruppe.add(unterboden);
  const haube = boden(REAKTOR_R, true, mist);
  haube.scale.y = 0.45;
  haube.position.set(REAKTOR_X, REAKTOR_OBEN, 0);
  gruppe.add(haube);
  for (const y of [1.3, 2.55]) {
    const ring = zylinder(REAKTOR_R + 0.02, 0.1, tief, 48);
    ring.position.set(REAKTOR_X, y, 0);
    gruppe.add(ring);
  }
  const chemieBand = zylinder(REAKTOR_R + 0.015, 0.2, violett, 48);
  chemieBand.position.set(REAKTOR_X, 1.92, 0);
  gruppe.add(chemieBand);

  // Schauglas nach vorn: der Reaktorinhalt leuchtet violett
  const schauY = 2.2;
  const schauZ = REAKTOR_R + 0.01;
  const glut = zylinder(0.24, 0.04, glutMat, 32);
  glut.rotation.x = Math.PI / 2;
  glut.position.set(REAKTOR_X, schauY, schauZ);
  gruppe.add(glut);
  const schauRand = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 14, 40), slate);
  schauRand.position.set(REAKTOR_X, schauY, schauZ + 0.02);
  gruppe.add(schauRand);

  // Rührwerk: Antrieb auf der Haube, sichtbare Kupplung mit drei Flügeln dreht
  const haubeOben = REAKTOR_OBEN + REAKTOR_R * 0.45;
  const flansch = zylinder(0.42, 0.12, tief, 40);
  flansch.position.set(REAKTOR_X, haubeOben, 0);
  gruppe.add(flansch);
  const welle = zylinder(0.07, 0.5, slate, 20);
  welle.position.set(REAKTOR_X, haubeOben + 0.3, 0);
  gruppe.add(welle);
  const ruehrwerk = new THREE.Group();
  ruehrwerk.position.set(REAKTOR_X, haubeOben + 0.28, 0);
  gruppe.add(ruehrwerk);
  const nabe = zylinder(0.15, 0.12, mist, 28);
  ruehrwerk.add(nabe);
  for (let i = 0; i < 3; i++) {
    const fluegel = rundKoerper(0.5, 0.07, 0.14, 0.03, violett);
    const w = (i * Math.PI * 2) / 3;
    fluegel.position.set(Math.cos(w) * 0.32, 0, Math.sin(w) * 0.32);
    fluegel.rotation.y = -w;
    ruehrwerk.add(fluegel);
  }
  const motor = rundKoerper(0.5, 0.55, 0.5, 0.16, slate);
  motor.position.set(REAKTOR_X, haubeOben + 0.78, 0);
  gruppe.add(motor);
  const motorDeckel = zylinder(0.2, 0.08, tief, 28);
  motorDeckel.position.set(REAKTOR_X, haubeOben + 1.09, 0);
  gruppe.add(motorDeckel);

  // Kolonne und Produkttanks rechts, über Rohrleitungen verbunden
  const kolonneX = 2.75;
  const kolonneZ = -0.8;
  const kolonne = zylinder(0.36, 2.7, mist, 40);
  kolonne.position.set(kolonneX, 0.24 + 1.35, kolonneZ);
  gruppe.add(kolonne);
  const kolonneKappe = boden(0.36, true, mist);
  kolonneKappe.scale.y = 0.5;
  kolonneKappe.position.set(kolonneX, 0.24 + 2.7, kolonneZ);
  gruppe.add(kolonneKappe);
  for (const y of [0.9, 1.7, 2.5]) {
    const ring = zylinder(0.375, 0.08, violett, 40);
    ring.position.set(kolonneX, y, kolonneZ);
    gruppe.add(ring);
  }
  // Brüdenleitung vom Reaktordeckel in die Kolonne
  gruppe.add(
    rohr(
      [
        [REAKTOR_X + 0.75, REAKTOR_OBEN + 0.25, -0.35],
        [1.55, 3.85, -0.6],
        [2.35, 3.85, kolonneZ],
        [kolonneX, 3.3, kolonneZ],
      ],
      0.1,
      slate,
    ),
  );
  // Produkttanks
  const tankR = 0.42;
  const tanks: [number, number][] = [
    [3.85, 0.75],
    [4.75, 0.75],
  ];
  for (const [x, z] of tanks) {
    const tank = zylinder(tankR, 1.3, mist, 40);
    tank.position.set(x, 0.24 + 0.65, z);
    gruppe.add(tank);
    const deckel = boden(tankR, true, mist);
    deckel.scale.y = 0.4;
    deckel.position.set(x, 0.24 + 1.3, z);
    gruppe.add(deckel);
    const ring = zylinder(tankR + 0.015, 0.16, violett, 40);
    ring.position.set(x, 1.15, z);
    gruppe.add(ring);
  }
  // Produktleitung: Kolonnenfuß → erster Tank → zweiter Tank
  gruppe.add(
    rohr(
      [
        [kolonneX, 0.55, kolonneZ + 0.3],
        [3.15, 0.5, 0.2],
        [3.85 - tankR + 0.02, 0.55, 0.62],
      ],
      0.07,
      violett,
    ),
  );
  gruppe.add(
    rohr(
      [
        [3.85, 0.24 + 1.42, 0.75],
        [4.3, 1.95, 0.75],
        [4.75, 0.24 + 1.42, 0.75],
      ],
      0.06,
      violett,
    ),
  );
  // Ablauf am Reaktorboden zur Kolonne
  gruppe.add(
    rohr(
      [
        [REAKTOR_X, REAKTOR_UNTEN - 0.38, 0],
        [REAKTOR_X + 0.4, 0.42, 0.25],
        [1.9, 0.42, 0.1],
        [kolonneX - 0.34, 0.5, kolonneZ + 0.1],
      ],
      0.07,
      slate,
    ),
  );

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0.5, 6.4, 13], ziel: [0, 1.8, 0] },
      { position: [-4.8, 3.8, 5.6], ziel: [-1.4, 1.9, 0] },
      { position: [9.6, 7.2, 9.4], ziel: [0.5, 1.6, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;
      const weg = s * BAND_TEMPO;

      ruehrwerk.rotation.y = s * 1.4;
      // Abrollen ohne Schlupf; die Gurtoberseite läuft bergauf (+X lokal).
      for (const r of rollen) r.rotation.y = -weg / ROLLE_R;

      for (let i = 0; i < ballen.length; i++) {
        const anteil = (((i / ballen.length + weg / BAND_LAENGE) % 1) + 1) % 1;
        const b = ballen[i];
        b.position.set(0.3 + anteil * (BAND_LAENGE - 0.3), 0.27, 0);
        // Am Bandanfang auftauchen, am Ende in den Trichter fallen
        const ein = Math.min(1, anteil / 0.08);
        const aus = anteil > 0.9 ? 1 - (anteil - 0.9) / 0.1 : 1;
        b.scale.setScalar(Math.max(ein * aus, 0.0001));
      }

      glutMat.emissiveIntensity = 0.6 + 0.35 * (0.5 + 0.5 * Math.sin(s * 1.7));
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
