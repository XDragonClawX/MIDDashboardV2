import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AnlagenTyp } from './anlagen';
import { AnlagenErsatz } from './AnlagenErsatz';
import { qualitaet, sollRendern } from './qualitaet';
import { FARBE, gibFrei, kameraBei, mattMaterial, mitKiAkzent } from './szene';
import type { AnlagenSzene } from './szene';
import { baueSzene } from './szenen';

declare global {
  interface Window {
    /** Millisekunden vom Einrichten der Bühne bis zum ersten gezeichneten Bild (für E2E). */
    __anlagenAufbauMs?: number;
    /** Zähler aller gezeichneten Bilder (für E2E: steht die Schleife still?). */
    __anlagenFrames?: number;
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(leinwand);

  const szene = new THREE.Scene();
  szene.background = new THREE.Color(FARBE.canvas);
  // Der beige Boden läuft in den Canvas-Hintergrund aus: Verlauf ohne Horizontkante.
  szene.fog = new THREE.Fog(FARBE.canvas, 26, 70);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const raum = new RoomEnvironment();
  const umgebung = pmrem.fromScene(raum, 0.04);
  raum.dispose();
  szene.environment = umgebung.texture;
  szene.environmentIntensity = 0.8;

  const kamera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

  const sonne = new THREE.DirectionalLight(0xffffff, 1.5);
  sonne.position.set(6, 12, 8);
  sonne.shadow.mapSize.set(1024, 1024);
  sonne.shadow.bias = -0.0004;
  sonne.shadow.normalBias = 0.02;
  sonne.shadow.radius = 3;
  szene.add(sonne, sonne.target);

  const boden = new THREE.Mesh(new THREE.CircleGeometry(80, 64), mattMaterial(FARBE.beige, 1));
  boden.rotation.x = -Math.PI / 2;
  szene.add(boden);

  const weichSchatten = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({
      color: FARBE.slate,
      map: bodenschattenTextur(),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  weichSchatten.rotation.x = -Math.PI / 2;
  weichSchatten.position.y = 0.005;
  weichSchatten.renderOrder = 1;
  szene.add(weichSchatten);

  let anlage: AnlagenSzene | null = null;
  let reduziert = reduziertAnfang;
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
    weichSchatten.visible = !q.schatten;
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
    kamera.updateProjectionMatrix();
    bildGezeichnet = false;
  }

  function soll(): boolean {
    return !beendet && hatGroesse && sollRendern({ offen: true, sichtbar, reduziert, bildGezeichnet });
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
      kamera.position.copy(kameraPos);
      kamera.lookAt(kameraZiel);
    }

    renderer.render(szene, kamera);
    window.__anlagenFrames = (window.__anlagenFrames ?? 0) + 1;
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

      // Bodenschatten und Schattenkamera an die Größe der Anlage anpassen.
      const box = new THREE.Box3().setFromObject(anlage.gruppe);
      if (!box.isEmpty()) {
        const mitte = box.getCenter(new THREE.Vector3());
        const groesse = box.getSize(new THREE.Vector3());
        weichSchatten.position.x = mitte.x;
        weichSchatten.position.z = mitte.z;
        weichSchatten.scale.set(groesse.x * 0.62 + 0.6, groesse.z * 0.62 + 0.6, 1);
        const r = Math.max(groesse.x, groesse.y, groesse.z) / 2 + 1.5;
        sonne.target.position.set(mitte.x, 0, mitte.z);
        sonne.position.set(mitte.x + 6, 12, mitte.z + 8);
        const sk = sonne.shadow.camera;
        sk.left = -r;
        sk.right = r;
        sk.top = r;
        sk.bottom = -r;
        sk.near = 0.5;
        sk.far = 40;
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
  className?: string;
}

/**
 * 3D-Bühne einer Anlage. Renderer und WebGL-Kontext bleiben über Wechsel von
 * `typ` und `ki` erhalten; nur die Anlage wird neu gebaut. Ohne WebGL oder nach
 * Kontextverlust zeigt sie das Ersatzbild.
 */
export function AnlagenBuehne({ typ, ki, fortschritt, reduziert, className }: AnlagenBuehneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const buehneRef = useRef<Buehne | null>(null);
  const reduziertAnfang = useRef(reduziert);
  const [ersatz, setErsatz] = useState(false);

  // Einrichten und Aufräumen. Läuft je Mount (im StrictMode zweimal, jeweils mit eigener Leinwand).
  useEffect(() => {
    if (ersatz) return;
    const host = hostRef.current;
    if (!host) return;
    const buehne = starteBuehne(host, fortschritt, reduziertAnfang.current, () => setErsatz(true));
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

  return (
    <div className={`relative overflow-hidden bg-canvas ${className ?? ''}`}>
      {ersatz ? <AnlagenErsatz typ={typ} /> : <div ref={hostRef} className="absolute inset-0" />}
    </div>
  );
}
