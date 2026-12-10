import * as THREE from 'three';
import { FARBE, gibFrei, mattMaterial, rundKoerper, walze, zylinder, type AnlagenSzene } from '../szene';

/** Höhe der Oberkante der Bahn. */
const BAHN_Y = 1.3;
const BAHN_TIEFE = 2.2;
/** Ab- und Aufwickelrolle: die Bahn läuft unten tangential ab bzw. auf. */
const ABWICKEL_X = -4.3;
const AUFWICKEL_X = 4.3;
const WICKEL_R = 0.55;
const WICKEL_Y = BAHN_Y + WICKEL_R;
/** Auftragswerk: hier wechselt die Bahn von Papierbraun zu Textilgrün. */
const AUFTRAG_X = -2.4;
const AUFTRAG_R = 0.3;
const GEGEN_R = 0.24;
/** Trockner-Tunnel. */
const TROCKNER_START = -1.4;
const TROCKNER_ENDE = 2.6;
/** Bahngeschwindigkeit in Einheiten pro Sekunde. */
const BAHN_TEMPO = 0.6;
const STREIFEN_ANZAHL = 14;

export function baueBeschichtungsanlage(): AnlagenSzene {
  const gruppe = new THREE.Group();
  gruppe.name = 'beschichtungsanlage';

  const mist = mattMaterial(FARBE.mist, 0.9);
  const petrol = mattMaterial(FARBE.petrol);
  const tief = mattMaterial(FARBE.deepTeal);
  const slate = mattMaterial(FARBE.slate, 0.7);
  const roh = mattMaterial(FARBE.papierBraun, 0.95);
  const beschichtet = mattMaterial(FARBE.textilGruen, 0.8);
  const streifenRoh = mattMaterial(FARBE.canvas, 0.95);
  const streifenBeschichtet = mattMaterial(FARBE.petrol, 0.85);
  const gelb = new THREE.MeshStandardMaterial({
    color: FARBE.signalGelb,
    emissive: FARBE.signalGelb,
    emissiveIntensity: 0.6,
    roughness: 0.5,
    metalness: 0,
  });
  const waermeMat = new THREE.MeshStandardMaterial({
    color: FARBE.papierBraun,
    emissive: FARBE.papierBraun,
    emissiveIntensity: 0.8,
    roughness: 0.6,
    metalness: 0,
  });

  // Sockel
  const sockel = rundKoerper(10.6, 0.24, 3.8, 0.12, mist);
  sockel.position.set(0, 0.12, 0);
  gruppe.add(sockel);

  // Wickelrollen auf Böcken: links rohes Papier, rechts beschichtet
  const wickel: THREE.Mesh[] = [];
  for (const [x, mat] of [
    [ABWICKEL_X, roh],
    [AUFWICKEL_X, beschichtet],
  ] as const) {
    for (const z of [-1.35, 1.35]) {
      const bock = rundKoerper(0.46, WICKEL_Y - 0.14, 0.24, 0.1, tief);
      bock.position.set(x, 0.24 + (WICKEL_Y - 0.14) / 2, z);
      gruppe.add(bock);
    }
    const achse = zylinder(0.08, 2.9, slate, 24);
    achse.rotation.x = Math.PI / 2;
    achse.position.set(x, WICKEL_Y, 0);
    gruppe.add(achse);
    const rolle = walze(WICKEL_R, 2.25, mat, mist);
    rolle.position.set(x, WICKEL_Y, 0);
    gruppe.add(rolle);
    wickel.push(rolle);
  }

  // Bahn: vor dem Auftragswerk Papierbraun, danach Textilgrün
  const rohLaenge = AUFTRAG_X - ABWICKEL_X;
  const rohBahn = rundKoerper(rohLaenge, 0.03, BAHN_TIEFE, 0.012, roh);
  rohBahn.position.set((ABWICKEL_X + AUFTRAG_X) / 2, BAHN_Y - 0.015, 0);
  gruppe.add(rohBahn);
  const beschLaenge = AUFWICKEL_X - AUFTRAG_X;
  const beschBahn = rundKoerper(beschLaenge, 0.034, BAHN_TIEFE, 0.012, beschichtet);
  beschBahn.position.set((AUFTRAG_X + AUFWICKEL_X) / 2, BAHN_Y - 0.015, 0);
  gruppe.add(beschBahn);

  // Wandernde Streifen; sie wechseln am Auftragswerk ihre Farbe mit der Bahn
  const bahnLaenge = AUFWICKEL_X - ABWICKEL_X;
  const streifenGeo = new THREE.BoxGeometry(0.06, 0.012, BAHN_TIEFE * 0.92);
  const streifen: THREE.Mesh[] = [];
  for (let i = 0; i < STREIFEN_ANZAHL; i++) {
    const s = new THREE.Mesh(streifenGeo, streifenRoh);
    s.position.y = BAHN_Y + 0.008;
    s.receiveShadow = true;
    gruppe.add(s);
    streifen.push(s);
  }

  // Leitrollen unter der Bahn
  const leitR = 0.16;
  const leitrollen: THREE.Mesh[] = [];
  for (const x of [-3.4, 3.3]) {
    const w = walze(leitR, 2.4, slate, mist);
    w.position.set(x, BAHN_Y - leitR, 0);
    gruppe.add(w);
    leitrollen.push(w);
    for (const z of [-1.3, 1.3]) {
      const bock = rundKoerper(0.2, BAHN_Y - leitR - 0.24, 0.16, 0.06, tief);
      bock.position.set(x, 0.24 + (BAHN_Y - leitR - 0.24) / 2, z);
      gruppe.add(bock);
    }
  }

  // Auftragswerk: Wanne mit grüner Beschichtung, Auftragswalze taucht ein, Gegendruckwalze oben
  const wanne = rundKoerper(1.0, 0.42, 2.5, 0.1, slate);
  wanne.position.set(AUFTRAG_X, 0.24 + 0.21 + 0.3, 0);
  gruppe.add(wanne);
  const wanneFuss = rundKoerper(0.7, 0.3, 2.2, 0.08, tief);
  wanneFuss.position.set(AUFTRAG_X, 0.24 + 0.15, 0);
  gruppe.add(wanneFuss);
  const spiegel = rundKoerper(0.86, 0.02, 2.36, 0.01, beschichtet);
  spiegel.position.set(AUFTRAG_X, 0.24 + 0.3 + 0.42, 0);
  gruppe.add(spiegel);
  const auftrag = walze(AUFTRAG_R, 2.3, beschichtet, mist);
  auftrag.position.set(AUFTRAG_X, BAHN_Y - AUFTRAG_R, 0);
  gruppe.add(auftrag);
  const gegen = walze(GEGEN_R, 2.35, petrol, mist);
  gegen.position.set(AUFTRAG_X, BAHN_Y + 0.034 + GEGEN_R, 0);
  gruppe.add(gegen);
  for (const z of [-1.38, 1.38]) {
    const wange = rundKoerper(0.26, 1.75, 0.16, 0.08, tief);
    wange.position.set(AUFTRAG_X, 0.24 + 0.875, z);
    gruppe.add(wange);
  }
  const brueckeOben = rundKoerper(0.5, 0.18, 2.92, 0.08, petrol);
  brueckeOben.position.set(AUFTRAG_X, 0.24 + 1.75, 0);
  gruppe.add(brueckeOben);

  // Trockner-Tunnel mit Bändern, Abluftstutzen und warm leuchtenden Schlitzen
  const tunnelLaenge = TROCKNER_ENDE - TROCKNER_START;
  const tunnelMitte = (TROCKNER_START + TROCKNER_ENDE) / 2;
  const tunnel = rundKoerper(tunnelLaenge, 1.3, 2.9, 0.42, mist);
  tunnel.position.set(tunnelMitte, BAHN_Y + 0.1, 0);
  gruppe.add(tunnel);
  for (const x of [TROCKNER_START + 0.45, tunnelMitte, TROCKNER_ENDE - 0.45]) {
    const reif = rundKoerper(0.14, 1.36, 2.96, 0.12, petrol);
    reif.position.set(x, BAHN_Y + 0.1, 0);
    gruppe.add(reif);
  }
  for (const x of [TROCKNER_START + 0.4, TROCKNER_ENDE - 0.4]) {
    for (const z of [-1.1, 1.1]) {
      const bein = rundKoerper(0.18, BAHN_Y - 0.55 - 0.24, 0.18, 0.06, tief);
      bein.position.set(x, 0.24 + (BAHN_Y - 0.55 - 0.24) / 2, z);
      gruppe.add(bein);
    }
  }
  for (const x of [tunnelMitte - 1.0, tunnelMitte + 1.0]) {
    const stutzen = zylinder(0.18, 0.5, slate, 28);
    stutzen.position.set(x, BAHN_Y + 0.75 + 0.2, -0.4);
    gruppe.add(stutzen);
    const kragen = zylinder(0.23, 0.07, tief, 28);
    kragen.position.set(x, BAHN_Y + 0.75 + 0.45, -0.4);
    gruppe.add(kragen);
  }
  for (const x of [TROCKNER_START - 0.005, TROCKNER_ENDE + 0.005]) {
    const schlitz = rundKoerper(0.03, 0.28, 2.36, 0.012, tief);
    schlitz.position.set(x, BAHN_Y + 0.08, 0);
    gruppe.add(schlitz);
    const waerme = rundKoerper(0.035, 0.07, 2.26, 0.015, waermeMat);
    waerme.castShadow = false;
    waerme.position.set(x, BAHN_Y + 0.16, 0);
    gruppe.add(waerme);
  }

  // Statuslampe auf dem Auftragswerk
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), gelb);
  lampe.position.set(AUFTRAG_X, 0.24 + 1.75 + 0.15, 1.2);
  gruppe.add(lampe);

  const szene: AnlagenSzene = {
    gruppe,
    kamera: [
      { position: [0.4, 6.2, 12.8], ziel: [0, 1.3, 0] },
      { position: [-0.6, 3.0, 4.6], ziel: [-2.6, 1.2, 0.2] },
      { position: [9.4, 5.6, 7.6], ziel: [0, 1.3, 0] },
    ],
    tick(sekunden: number) {
      const s = Number.isFinite(sekunden) ? sekunden : 0;
      const weg = s * BAHN_TEMPO;

      for (let i = 0; i < streifen.length; i++) {
        const anteil = (((i / streifen.length + weg / bahnLaenge) % 1) + 1) % 1;
        const st = streifen[i];
        st.position.x = ABWICKEL_X + 0.1 + anteil * (bahnLaenge - 0.2);
        st.material = st.position.x < AUFTRAG_X ? streifenRoh : streifenBeschichtet;
      }
      // Abrollen ohne Schlupf. Wickel und Gegendruckwalze liegen über der Bahn (+1),
      // Leitrollen und Auftragswalze darunter (−1).
      for (const w of wickel) w.rotation.y = weg / WICKEL_R;
      gegen.rotation.y = weg / GEGEN_R;
      for (const w of leitrollen) w.rotation.y = -weg / leitR;
      auftrag.rotation.y = -weg / AUFTRAG_R;

      waermeMat.emissiveIntensity = 0.65 + 0.25 * Math.sin(s * 1.3);
    },
    dispose() {
      gibFrei(gruppe);
    },
  };
  szene.tick(0);
  return szene;
}
