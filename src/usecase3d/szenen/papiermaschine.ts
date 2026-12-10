import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rundKoerper, zylinder, type AnlagenSzene } from '../szene';

/** Höhe der Oberkante der Papierbahn. */
const BAHN_Y = 1.1;
const BAHN_START = -3.7;
const BAHN_ENDE = 3.75;
const BAHN_TIEFE = 2.2;
/** Bahngeschwindigkeit in Einheiten pro Sekunde. */
const BAHN_TEMPO = 0.9;
/** Dauer, bis die Aufrollung voll ist und neu beginnt. */
const ROLLE_ZYKLUS = 14;

/** Walze mit Achse entlang Z; eine Markierungsleiste macht das Drehen sichtbar. */
function walze(r: number, laenge: number, mat: THREE.Material, markierung: THREE.Material): THREE.Mesh {
  const w = zylinder(r, laenge, mat);
  w.rotation.x = Math.PI / 2;
  const leiste = new THREE.Mesh(new THREE.BoxGeometry(r * 0.32, laenge * 1.002, r * 0.18), markierung);
  leiste.position.x = r * 0.93;
  w.add(leiste);
  return w;
}

export function bauePapiermaschine(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'papiermaschine';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const papier = mattMaterial(FARBE.canvas, 0.95);
  const braun = mattMaterial(FARBE.papierBraun, 0.9);
  const gelb = new THREE.MeshStandardMaterial({
    color: FARBE.signalGelb,
    emissive: FARBE.signalGelb,
    emissiveIntensity: 0.6,
    roughness: 0.5,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 3.8, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Seitenrahmen: zwei Längsträger auf Stützen
  for (const z of [-1.35, 1.35]) {
    const traeger = rundKoerper(7.6, 0.22, 0.26, 0.1, tief);
    traeger.position.set(-0.1, 0.62, z);
    gruppe.add(traeger);
    for (const x of [-3.4, -1.2, 1.0, 3.2]) {
      const stuetze = rundKoerper(0.26, 0.42, 0.26, 0.08, tief);
      stuetze.position.set(x, 0.42, z);
      gruppe.add(stuetze);
    }
  }

  // Stoffauflauf links
  const auflauf = rundKoerper(1.1, 1.3, 2.7, 0.28, petrol);
  auflauf.position.set(-4.35, 0.89, 0);
  gruppe.add(auflauf);
  const lippe = rundKoerper(0.5, 0.18, 2.4, 0.08, slate);
  lippe.position.set(-3.75, 1.05, 0);
  gruppe.add(lippe);

  // Papierbahn mit wandernden Streifen
  const bahnLaenge = BAHN_ENDE - BAHN_START;
  const bahn = rundKoerper(bahnLaenge, 0.03, BAHN_TIEFE, 0.012, papier);
  bahn.position.set((BAHN_START + BAHN_ENDE) / 2, BAHN_Y - 0.015, 0);
  gruppe.add(bahn);

  const streifenMat = mattMaterial(FARBE.papierBraun, 0.95);
  const streifenGeo = new THREE.BoxGeometry(0.08, 0.012, BAHN_TIEFE * 0.92);
  const streifen: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(streifenGeo, streifenMat);
    s.position.y = BAHN_Y + 0.004;
    s.receiveShadow = true;
    gruppe.add(s);
    streifen.push(s);
  }

  // Walzen mit Drehsinn: unter der Bahn -1 (Oberseite läuft mit der Bahn nach +X), darüber +1.
  const walzen: { mesh: THREE.Mesh; r: number; sinn: 1 | -1 }[] = [];
  // Walzenreihe unter der Bahn (Siebpartie und Pressen)
  const r = 0.24;
  for (const x of [-3.0, -2.25, -1.5, -0.75]) {
    const w = walze(r, 2.5, slate, mist);
    w.position.set(x, BAHN_Y - r, 0);
    gruppe.add(w);
    walzen.push({ mesh: w, r, sinn: -1 });
  }
  // Pressenpaar: Oberwalze auf der Bahn
  for (const x of [-2.25, -0.75]) {
    const w = walze(0.3, 2.4, petrol, mist);
    w.position.set(x, BAHN_Y + 0.3, 0);
    gruppe.add(w);
    walzen.push({ mesh: w, r: 0.3, sinn: 1 });
  }

  // Trockenpartie: große Zylinder unter einer Haube
  for (const x of [0.45, 1.55, 2.65]) {
    const w = walze(0.42, 2.45, petrol, mist);
    w.position.set(x, BAHN_Y - 0.42, 0);
    gruppe.add(w);
    walzen.push({ mesh: w, r: 0.42, sinn: -1 });
  }
  const haube = rundKoerper(3.4, 0.9, 2.9, 0.4, mist);
  haube.position.set(1.55, BAHN_Y + 0.75, 0);
  gruppe.add(haube);
  const haubenBand = rundKoerper(3.44, 0.12, 2.94, 0.06, petrol);
  haubenBand.position.set(1.55, BAHN_Y + 0.45, 0);
  gruppe.add(haubenBand);

  // Aufrollung rechts: Böcke, Tambour, wachsende Papierrolle
  const rolleX = 4.3;
  const rolleY = 1.55;
  for (const z of [-1.35, 1.35]) {
    const bock = rundKoerper(0.5, rolleY + 0.1, 0.3, 0.12, tief);
    bock.position.set(rolleX, (rolleY + 0.1) / 2 + 0.2, z);
    gruppe.add(bock);
  }
  const tambour = zylinder(0.09, 2.95, slate, 24);
  tambour.rotation.x = Math.PI / 2;
  tambour.position.set(rolleX, rolleY, 0);
  gruppe.add(tambour);
  const rolle = walze(1, 2.2, braun, papier);
  rolle.position.set(rolleX, rolleY, 0);
  gruppe.add(rolle);
  // Zulauf: kurzes Bahnstück von der Tragwalze bis unter die Rolle; folgt dem Rollenradius
  const zulauf = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, BAHN_TIEFE * 0.98), papier);
  zulauf.castShadow = true;
  zulauf.receiveShadow = true;
  gruppe.add(zulauf);
  // Tragwalze, über die die Bahn in die Rolle läuft
  const tragwalze = walze(0.22, 2.4, slate, mist);
  tragwalze.position.set(BAHN_ENDE - 0.05, BAHN_Y - 0.22, 0);
  gruppe.add(tragwalze);
  walzen.push({ mesh: tragwalze, r: 0.22, sinn: -1 });

  // Bedienpult mit Statuslampe
  const pult = rundKoerper(0.7, 0.95, 0.55, 0.12, slate);
  pult.position.set(-2.4, 0.7, 2.25);
  gruppe.add(pult);
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), gelb);
  lampe.position.set(-2.4, 1.24, 2.25);
  gruppe.add(lampe);

  const rolleMin = 0.22;
  const rolleMax = 0.62;

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0.5, 6.2, 12.5], ziel: [0, 1.1, 0] },
      { position: [5.4, 3.3, 6.2], ziel: [3.0, 1.2, 0] },
      { position: [-9.5, 5.2, 7.5], ziel: [0.6, 1.0, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;
      const weg = s * BAHN_TEMPO;

      for (let i = 0; i < streifen.length; i++) {
        const anteil = (((i / streifen.length + weg / bahnLaenge) % 1) + 1) % 1;
        streifen[i].position.x = BAHN_START + 0.1 + anteil * (bahnLaenge - 0.2);
      }
      // Abrollen ohne Schlupf: Winkel = Weg / Radius.
      for (const w of walzen) w.mesh.rotation.y = (w.sinn * weg) / w.r;

      const phase = (((s % ROLLE_ZYKLUS) + ROLLE_ZYKLUS) % ROLLE_ZYKLUS) / ROLLE_ZYKLUS;
      const rr = rolleMin + (rolleMax - rolleMin) * Math.sqrt(phase);
      rolle.scale.set(rr, 1, rr);
      rolle.rotation.y = weg / rr;

      const ax = BAHN_ENDE - 0.05;
      const ay = BAHN_Y;
      const bx = rolleX;
      const by = rolleY - rr;
      zulauf.position.set((ax + bx) / 2, (ay + by) / 2, 0);
      zulauf.rotation.z = Math.atan2(by - ay, bx - ax);
      zulauf.scale.x = Math.hypot(bx - ax, by - ay);
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
