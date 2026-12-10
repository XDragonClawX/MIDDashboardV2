import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AnlagenTyp } from './anlagen';
import { AnlagenErsatz } from './AnlagenErsatz';
import { qualitaet, sollRendern } from './qualitaet';
import {
  FARBE,
  KAMERA_FOV,
  festeBox,
  gibFrei,
  kameraAnpassung,
  kameraBei,
  mattMaterial,
  mitKiAkzent,
  schattenAusschnitt,
} from './szene';
import type { AnlagenSzene } from './szene';
import { baueSzene } from './szenen';

declare global {
  interface Window {
    /** Millisekunden vom Einrichten der Bühne bis zum ersten gezeichneten Bild (für E2E). */
    __anlagenAufbauMs?: number;
    /** Zähler aller gezeichneten Bilder (für E2E: steht die Schleife still?). */
    __anlagenFrames?: number;
    /** Kameraposition des zuletzt gezeichneten Bildes (für E2E: bewegt das Scrollen die Kamera?). */
    __anlagenKamera?: [number, number, number];
  }
}

const WARNUNG = '3D-Ansicht nicht verfügbar – zeige Ersatzbild';
let gewarnt = false;

function warneEinmal() {
  if (gewarnt) return;
  gewarnt = true;
  console.warn(WARNUNG);
}

/** Dämpfung der Kamera: Anteil des Restwegs je Sekunde (exponentiell). */
const KAMERA_DAEMPFUNG = 6;

/** Richtung zur Sonne (von der Anlage aus): von links oben vorn, Schatten fallen nach rechts hinten. */
const SONNE_RICHTUNG = new THREE.Vector3(-7, 10, 2.5).normalize();
const SONNE_ABSTAND = 22;

/** Nebel: der Boden läuft ohne Horizontkante in den Hintergrund aus (bei Abstandsfaktor 1). */
const NEBEL_NAH = 26;
const NEBEL_FERN = 70;

/** Deckkraft des weichen Kontaktschattens: mit Schattenkarte nur als Andeutung, im Sparmodus kräftig. */
const KONTAKT_MIT_KARTE = 0.22;
const KONTAKT_OHNE_KARTE = 0.5;

function aktuelleQualitaet() {
  const grobZeiger = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return qualitaet({ breite: window.innerWidth, grobZeiger, dpr: window.devicePixelRatio || 1 });
}

/** Weicher, runder Bodenschatten als Textur: radialer Alpha-Verlauf, im Code erzeugt. */
function bodenschattenTextur(): THREE.CanvasTexture {
  const groesse = 128;
  const leinwand = document.createElement('canvas');
  leinwand.width = groesse;
  leinwand.height = groesse;
  const ctx = leinwand.getContext('2d');
  if (ctx) {
    const mitte = groesse / 2;
    const verlauf = ctx.createRadialGradient(mitte, mitte, 0, mitte, mitte, mitte);
    verlauf.addColorStop(0, 'rgba(255,255,255,1)');
    verlauf.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    verlauf.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = verlauf;
    ctx.fillRect(0, 0, groesse, groesse);
  }
  const textur = new THREE.CanvasTexture(leinwand);
  textur.colorSpace = THREE.SRGBColorSpace;
  return textur;
}

interface Buehne {
  setzeAnlage(typ: AnlagenTyp, ki: boolean): void;
  setzeReduziert(reduziert: boolean): void;
  setzeVerdeckt(verdeckt: boolean): void;
  beenden(): void;
}

/**
 * Richtet Renderer, Licht, Boden und Schleife im Container ein.
 * Liefert `null`, wenn kein WebGL-Kontext entsteht.
 */
function starteBuehne(
  host: HTMLDivElement,
  fortschritt: MutableRefObject<number>,
  reduziertAnfang: boolean,
  verdecktAnfang: boolean,
  beiErsatz: () => void,
): Buehne | null {
  const startZeit = performance.now();

  // Eigene Leinwand je Einrichtung: React verwendet DOM-Knoten im StrictMode wieder,
  // ein per forceContextLoss verlorener Kontext ließe sich auf derselben Leinwand nicht neu holen.
  const leinwand = document.createElement('canvas');
  leinwand.setAttribute('aria-hidden', 'true');
  leinwand.tabIndex = -1;
  leinwand.style.display = 'block';
  leinwand.style.width = '100%';
  leinwand.style.height = '100%';
  leinwand.style.outline = 'none';

  // Kontext selbst holen: schlägt das fehl, gibt es nur die eine Warnung und kein console.error aus three.
  const kontext = leinwand.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'default',
  });
  if (!kontext) {
    warneEinmal();
    return null;
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: leinwand, context: kontext, antialias: true, alpha: false });
  } catch {
    warneEinmal();
    kontext.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  // PCFSoftShadowMap gibt es seit r18x nicht mehr; PCFShadowMap filtert mit `shadow.radius` weich.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(leinwand);

  const szene = new THREE.Scene();
  szene.background = new THREE.Color(FARBE.canvas);
  // Der beige Boden läuft in den Canvas-Hintergrund aus: Verlauf ohne Horizontkante.
  szene.fog = new THREE.Fog(FARBE.canvas, NEBEL_NAH, NEBEL_FERN);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const raum = new RoomEnvironment();
  const umgebung = pmrem.fromScene(raum, 0.04);
  raum.dispose();
  szene.environment = umgebung.texture;
  szene.environmentIntensity = 0.5;

  const kamera = new THREE.PerspectiveCamera(KAMERA_FOV, 1, 0.1, 400);
  let abstandFaktor = 1;

  const sonne = new THREE.DirectionalLight(0xffffff, 2.4);
  sonne.position.copy(SONNE_RICHTUNG).multiplyScalar(SONNE_ABSTAND);
  sonne.shadow.mapSize.set(1024, 1024);
  sonne.shadow.bias = -0.0005;
  sonne.shadow.normalBias = 0.03;
  sonne.shadow.radius = 4;
  szene.add(sonne, sonne.target);

  const boden = new THREE.Mesh(new THREE.CircleGeometry(200, 64), mattMaterial(FARBE.beige, 1));
  boden.rotation.x = -Math.PI / 2;
  szene.add(boden);

  const weichSchatten = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({
      color: FARBE.slate,
      map: bodenschattenTextur(),
      transparent: true,
      opacity: KONTAKT_OHNE_KARTE,
      depthWrite: false,
    }),
  );
  weichSchatten.rotation.x = -Math.PI / 2;
  weichSchatten.position.y = 0.005;
  weichSchatten.renderOrder = 1;
  szene.add(weichSchatten);

  let anlage: AnlagenSzene | null = null;
  let reduziert = reduziertAnfang;
  let verdeckt = verdecktAnfang;
  let sichtbar = document.visibilityState !== 'hidden';
  let hatGroesse = false;
  let bildGezeichnet = false;
  let springen = true;
  let raf = 0;
  let letzteZeit = 0;
  let aufbauGemessen = false;
  let beendet = false;
  let schattenAn: boolean | null = null;
  const kameraPos = new THREE.Vector3();
  const kameraZiel = new THREE.Vector3();

  window.__anlagenFrames ??= 0;

  function wendeQualitaetAn(q: ReturnType<typeof qualitaet>) {
    renderer.setPixelRatio(q.pixelRatio);
    if (schattenAn === q.schatten) return;
    schattenAn = q.schatten;
    renderer.shadowMap.enabled = q.schatten;
    sonne.castShadow = q.schatten;
    boden.receiveShadow = q.schatten;
    // Der weiche Kontaktschatten bleibt immer: er setzt die Anlage vom Boden ab.
    (weichSchatten.material as THREE.MeshBasicMaterial).opacity = q.schatten ? KONTAKT_MIT_KARTE : KONTAKT_OHNE_KARTE;
    // Schattenkarte an/aus ändert die Shader: Materialien neu übersetzen lassen.
    szene.traverse(o => {
      const m = (o as Partial<THREE.Mesh>).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) mat.needsUpdate = true;
    });
  }

  let letzteGroesse = '';

  function passeGroesseAn() {
    const breite = host.clientWidth;
    const hoehe = host.clientHeight;
    hatGroesse = breite > 0 && hoehe > 0;
    if (!hatGroesse) return;
    const q = aktuelleQualitaet();
    // Der erste Aufruf des ResizeObservers meldet meist dieselbe Größe: dann nichts neu zeichnen.
    const kennung = `${breite}x${hoehe}@${q.pixelRatio}/${q.schatten}`;
    if (kennung === letzteGroesse) return;
    letzteGroesse = kennung;
    wendeQualitaetAn(q);
    renderer.setSize(breite, hoehe, false);
    kamera.aspect = breite / hoehe;
    const anpassung = kameraAnpassung(kamera.aspect);
    kamera.fov = anpassung.fov;
    abstandFaktor = anpassung.abstand;
    if (szene.fog instanceof THREE.Fog) {
      szene.fog.near = NEBEL_NAH * abstandFaktor;
      szene.fog.far = NEBEL_FERN * abstandFaktor;
    }
    kamera.updateProjectionMatrix();
    springen = true;
    bildGezeichnet = false;
  }

  function soll(): boolean {
    return !beendet && hatGroesse && sollRendern({ offen: true, sichtbar, reduziert, verdeckt, bildGezeichnet });
  }

  function pruefen() {
    if (soll()) {
      if (!raf) raf = requestAnimationFrame(bild);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function bild(jetzt: number) {
    raf = 0;
    if (!soll()) return;
    const dt = letzteZeit ? Math.max(0, (jetzt - letzteZeit) / 1000) : 0;
    letzteZeit = jetzt;

    if (anlage) {
      if (!reduziert) anlage.tick((jetzt - startZeit) / 1000);
      const ziel = kameraBei(anlage.kamera, reduziert ? 0 : fortschritt.current);
      if (springen || reduziert || dt === 0) {
        kameraPos.copy(ziel.position);
        kameraZiel.copy(ziel.ziel);
        springen = false;
      } else {
        const k = 1 - Math.exp(-dt * KAMERA_DAEMPFUNG);
        kameraPos.lerp(ziel.position, k);
        kameraZiel.lerp(ziel.ziel, k);
      }
      // Schmale Bilder: entlang der Blickachse zurückrücken (siehe kameraAnpassung).
      kamera.position.copy(kameraPos).sub(kameraZiel).multiplyScalar(abstandFaktor).add(kameraZiel);
      kamera.lookAt(kameraZiel);
    }

    renderer.render(szene, kamera);
    window.__anlagenFrames = (window.__anlagenFrames ?? 0) + 1;
    const kameraMerker = (window.__anlagenKamera ??= [0, 0, 0]);
    kameraMerker[0] = kamera.position.x;
    kameraMerker[1] = kamera.position.y;
    kameraMerker[2] = kamera.position.z;
    if (!aufbauGemessen) {
      aufbauGemessen = true;
      window.__anlagenAufbauMs = performance.now() - startZeit;
    }
    bildGezeichnet = true;
    pruefen();
  }

  function beiSichtbarkeit() {
    sichtbar = document.visibilityState !== 'hidden';
    // Nach der Pause nicht über die lange Lücke dämpfen.
    letzteZeit = 0;
    pruefen();
  }

  function beiKontextVerlust() {
    if (beendet) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    warneEinmal();
    beiErsatz();
  }

  const beobachter = new ResizeObserver(() => {
    passeGroesseAn();
    pruefen();
  });
  beobachter.observe(host);
  document.addEventListener('visibilitychange', beiSichtbarkeit);
  leinwand.addEventListener('webglcontextlost', beiKontextVerlust);
  passeGroesseAn();

  function entferneAnlage() {
    if (!anlage) return;
    szene.remove(anlage.gruppe);
    gibFrei(anlage.gruppe);
    anlage.dispose();
    anlage = null;
  }

  return {
    setzeAnlage(typ, ki) {
      if (beendet) return;
      entferneAnlage();
      const basis = baueSzene(typ);
      anlage = ki ? mitKiAkzent(basis) : basis;
      szene.add(anlage.gruppe);
      if (reduziert) anlage.tick(0);

      // Kontaktschatten und Schattenkamera an die festen Teile der Anlage anpassen
      // (ohne Dampf, Rauch und KI-Scheibe, die den Ausschnitt nur aufblähen würden).
      const box = festeBox(anlage.gruppe);
      if (!box.isEmpty()) {
        const mitte = box.getCenter(new THREE.Vector3());
        const groesse = box.getSize(new THREE.Vector3());
        weichSchatten.position.x = mitte.x;
        weichSchatten.position.z = mitte.z;
        weichSchatten.scale.set(groesse.x * 0.6 + 0.8, groesse.z * 0.75 + 0.8, 1);
        const ziel = new THREE.Vector3(mitte.x, 0, mitte.z);
        sonne.target.position.copy(ziel);
        sonne.position.copy(SONNE_RICHTUNG).multiplyScalar(SONNE_ABSTAND).add(ziel);
        const a = schattenAusschnitt(sonne.position, ziel, box);
        const sk = sonne.shadow.camera;
        sk.left = a.left;
        sk.right = a.right;
        sk.top = a.top;
        sk.bottom = a.bottom;
        sk.near = a.near;
        sk.far = a.far;
        sk.updateProjectionMatrix();
      }

      bildGezeichnet = false;
      springen = true;
      pruefen();
    },
    setzeReduziert(wert) {
      if (beendet || wert === reduziert) return;
      reduziert = wert;
      if (reduziert) anlage?.tick(0);
      bildGezeichnet = false;
      springen = true;
      pruefen();
    },
    setzeVerdeckt(wert) {
      if (beendet || wert === verdeckt) return;
      verdeckt = wert;
      // Nach der Pause nicht über die lange Lücke dämpfen, sondern direkt an die Scrollposition springen.
      if (!verdeckt) {
        letzteZeit = 0;
        springen = true;
      }
      pruefen();
    },
    beenden() {
      if (beendet) return;
      beendet = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      beobachter.disconnect();
      document.removeEventListener('visibilitychange', beiSichtbarkeit);
      leinwand.removeEventListener('webglcontextlost', beiKontextVerlust);
      entferneAnlage();
      gibFrei(szene);
      sonne.dispose();
      szene.environment = null;
      umgebung.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (!kontext.isContextLost()) renderer.forceContextLoss();
      leinwand.remove();
    },
  };
}

interface AnlagenBuehneProps {
  typ: AnlagenTyp;
  ki: boolean;
  /** Fortschritt der Kamerafahrt in [0,1]; wird in jedem Frame gelesen, ohne Rerender. */
  fortschritt: MutableRefObject<number>;
  reduziert: boolean;
  /**
   * Szene ist vollständig verdeckt (Arbeitsbereich füllt den Bildschirm oder ein Modal liegt darüber):
   * ein Bild zeichnen, dann pausieren, bis sie wieder sichtbar ist. Ändert sich nur an der Schwelle, nicht je Scroll.
   */
  verdeckt?: boolean;
  className?: string;
}

/**
 * 3D-Bühne einer Anlage. Renderer und WebGL-Kontext bleiben über Wechsel von
 * `typ` und `ki` erhalten; nur die Anlage wird neu gebaut. Ohne WebGL oder nach
 * Kontextverlust zeigt sie das Ersatzbild.
 */
export function AnlagenBuehne({ typ, ki, fortschritt, reduziert, verdeckt = false, className }: AnlagenBuehneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const buehneRef = useRef<Buehne | null>(null);
  const reduziertAnfang = useRef(reduziert);
  const verdecktAnfang = useRef(verdeckt);
  const [ersatz, setErsatz] = useState(false);

  // Einrichten und Aufräumen. Läuft je Mount (im StrictMode zweimal, jeweils mit eigener Leinwand).
  useEffect(() => {
    if (ersatz) return;
    const host = hostRef.current;
    if (!host) return;
    const buehne = starteBuehne(host, fortschritt, reduziertAnfang.current, verdecktAnfang.current, () => setErsatz(true));
    if (!buehne) {
      setErsatz(true);
      return;
    }
    buehneRef.current = buehne;
    return () => {
      buehne.beenden();
      if (buehneRef.current === buehne) buehneRef.current = null;
    };
  }, [ersatz, fortschritt]);

  // Steht hinter dem Einrichten: läuft im selben Commit danach und baut die Anlage.
  useEffect(() => {
    buehneRef.current?.setzeAnlage(typ, ki);
  }, [typ, ki, ersatz, fortschritt]);

  useEffect(() => {
    reduziertAnfang.current = reduziert;
    buehneRef.current?.setzeReduziert(reduziert);
  }, [reduziert]);

  useEffect(() => {
    verdecktAnfang.current = verdeckt;
    buehneRef.current?.setzeVerdeckt(verdeckt);
  }, [verdeckt]);

  return (
    <div className={`relative overflow-hidden bg-canvas ${className ?? ''}`}>
      {ersatz ? <AnlagenErsatz typ={typ} /> : <div ref={hostRef} className="absolute inset-0" />}
    </div>
  );
}
