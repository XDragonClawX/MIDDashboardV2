# Use-Case-Detailseite mit 3D-Anlage – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Use Case öffnet sich als Vollbild-Detailseite. Den Hintergrund füllt eine three.js-Anlage im Felvra-Stil, durch die beim Scrollen die Kamera fährt; die Inhalte laufen abschnittsweise darüber.

**Architecture:**

- Reine Logik ohne DOM, in Node getestet, unter `src/usecase3d/`:
  - Zuordnung Use Case → Anlagentyp,
  - acht Szenen-Module, die je eine `THREE.Group` mit Kamerastationen liefern,
  - Kamera-Interpolation,
  - Abschnittsliste.
- Eine React-Bühne (`AnlagenBuehne.tsx`) besitzt genau einen `WebGLRenderer` und koppelt Scroll-Fortschritt und Kamera.
- `UseCaseDetailSeite.tsx` ersetzt die Seitenleiste in `UseCasePage.tsx`. Sie wird per Portal gerendert und übernimmt deren Inhalte als Arbeitsbereich.

**Tech Stack:** React 19, Vite 6, Tailwind v4, TypeScript, three.js (neu) mit `three/examples/jsm`, Vitest (Node), Playwright-Skripte im Scratchpad.

**Spec:** `docs/superpowers/specs/2026-12-10-usecase-3d-anlagen-design.md`

## Global Constraints

- Nur `three` als Laufzeit-Abhängigkeit (plus `@types/three` als Dev-Abhängigkeit). Kein react-three-fiber, kein drei. Zusatzmodule nur aus `three/examples/jsm/...`.
- Kein `import()`-Nachladen, keine Worker, keine separaten Assets. Alles im Haupt-Bundle, denn `scripts/generate-offline.js` bettet nur das Haupt-Bundle ein.
- Kein Netzwerkzugriff zur Laufzeit (keine HDR, Texturen, Schriften von außen). Umgebungslicht nur `RoomEnvironment`.
- Bundle-Zuwachs: Ziel ≤ 0,7 MB minifiziert, hinnehmbar ≤ 1,0 MB. Darüber zuerst Zusatzmodule streichen, nicht Funktionen.
- Farben (Hex verbatim):

  | Rolle | Farben |
  |---|---|
  | Grund | Beige `#F5F2EC`, Canvas `#F6F5F2` |
  | Körper | Petrol `#0E5A63`, Deep Teal `#0A2B32`, Mist `#ECEDEF`, Slate `#3A3F45` |
  | Akzente | Textilgrün `#58B49D`, Papierbraun `#BA8B68`, Chemie-Violett `#7F6DBA`, Cyan `#00B4D8` |
  | Signalgelb `#F9FF00` | nur punktuell |

- Matte Materialien (`MeshStandardMaterial`, hohe Rauheit), abgerundete Körper; Glas nur für den KI-Akzent.
- Die Szene ist `aria-hidden`; alle Information steht im Text.
- `prefers-reduced-motion: reduce` → keine Leerlauf-Animation, keine Kamerafahrt, Szene steht auf Station 0.
- Pixeldichte ≤ 2; Schattenkarte ≤ 1024².
- Sparmodus bei Breite < 768 px oder `pointer: coarse`: Pixeldichte ≤ 1,5, keine Schattenkarte, Textkarten einspaltig über volle Breite.
- Gerendert wird nur, solange die Seite offen und der Tab sichtbar ist. Beim Schließen `dispose` aller Geometrien und Materialien, dazu `renderer.dispose()` und `renderer.forceContextLoss()`.
- `anlage` wird nicht mit Obsidian abgeglichen (`src/obsidian/abbildung.ts` bleibt unverändert).
- UI-Texte deutsch. Überschriften in der Display-Schrift (Instrument Sans).
- Commits enden mit:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01EvcJFJP7asVKHCHoVp7Ze7
  ```
- Prüfung je Task: `npm test`, `npm run lint`, `npm run build` grün.

## Review Focus

1. **Use Case nur mit Titel** (alle Erzählfelder leer): Die Seite zeigt Titelblock und Arbeitsbereich. Der Scroll-Fortschritt bei Erzählhöhe 0 ergibt eine gültige Kamera, kein `NaN`. → Task 2 (`kameraBei`), Task 5 (`scrollFortschritt`), Task 7 (E2E).
2. **Wechsel des Use Case bei offener Seite** (Cockpit-Sprung, Tech-Tree, Anlage im Formular geändert): Die alte Szene wird freigegeben, die neue aufgebaut, ohne zweiten WebGL-Kontext. → Task 4 (Bühne baut bei `typ`/`ki`-Wechsel nur die Gruppe neu), Task 7 (E2E: Anlage ändern bei offener Seite).
3. **Löschen aus der Detailseite**: Die Seite schließt sich, der Renderer wird freigegeben, der Fokus landet auf der Liste und nicht auf einem entfernten Element. → Task 5, Task 7.
4. **Tab im Hintergrund**: Rendern pausiert und läuft nach Rückkehr weiter. → Task 4 (Testhilfe `sollRendern`), Task 7.
5. **Sehr lange Texte** in einer Textkarte: lesbar, kein Überlappen mit der festen Leiste, Karte wächst mit. → Task 5 (Layout), Task 7 (E2E mit 3000 Zeichen Problemstellung).

---

### Task 1: three.js einbinden, Anlagentypen und Zuordnung

**Files:**
- Modify: `package.json` (`three` in dependencies, `@types/three` in devDependencies)
- Modify: `src/types.ts` (`UseCase.anlage?: AnlagenTyp`)
- Create: `src/usecase3d/anlagen.ts`
- Test: `src/usecase3d/anlagen.test.ts`

**Interfaces:**
- Produces:
  - `type AnlagenTyp = 'recycling-reaktor' | 'papiermaschine' | 'webmaschine-inspektion' | 'roboterzelle-walze' | 'h2-kessel' | 'beschichtungsanlage' | 'waermespeicher' | 'batteriespeicher'`
  - `const ANLAGEN_TYPEN: readonly AnlagenTyp[]` (in dieser Reihenfolge)
  - `const ANLAGEN_NAME: Record<AnlagenTyp, string>`:

    | Typ | Name |
    |---|---|
    | `recycling-reaktor` | Recycling-Reaktor |
    | `papiermaschine` | Papiermaschine |
    | `webmaschine-inspektion` | Webmaschine mit Inspektion |
    | `roboterzelle-walze` | Roboterzelle an Großwalze |
    | `h2-kessel` | Wasserstoff-Kessel |
    | `beschichtungsanlage` | Beschichtungsanlage |
    | `waermespeicher` | Wärmespeicher |
    | `batteriespeicher` | Batteriespeicher |

  - `function istAnlagenTyp(x: unknown): x is AnlagenTyp`
  - `function anlageAutomatisch(u: Pick<UseCase,'titel'|'thema'|'branche'>): AnlagenTyp`
  - `function anlageFuer(u: Pick<UseCase,'titel'|'thema'|'branche'|'anlage'>): AnlagenTyp`
  - `function hatKiAkzent(u: Pick<UseCase,'titel'|'thema'>): boolean`

- [ ] **Step 1: Write the failing tests** in `src/usecase3d/anlagen.test.ts`:
  - `alle elf Seed-Use-Cases ergeben die Tabelle`: Erwartung je Titel aus `SEED_USECASES` (`src/data.ts`):

    | Titel | Typ |
    |---|---|
    | Chemisches Recycling … | `recycling-reaktor` |
    | KI-basierter Chatbot … | `papiermaschine` |
    | Starke Netze … | `batteriespeicher` |
    | KI-gestützte Fertigungsoptimierung … | `webmaschine-inspektion` |
    | Wasserstoffbasierte … | `h2-kessel` |
    | Biobasierte … Spezialpapiere | `beschichtungsanlage` |
    | Zirkuläre Abwärmenutzung … | `waermespeicher` |
    | Autonome KI-Fertigungsautomation … | `roboterzelle-walze` |
    | Inline-KI-Qualitätsüberwachung … | `webmaschine-inspektion` |
    | Industrielle Abwärmespeicherung … | `waermespeicher` |
    | Biobasierte … Papierverpackungen | `beschichtungsanlage` |

    Dazu prüfen: `SEED_USECASES.length === 11`.
  - `manuelle Anlage gewinnt`: `anlageFuer({...seed[0], anlage: 'batteriespeicher'}) === 'batteriespeicher'`.
  - `ungültige Anlage fällt auf automatisch zurück`: `anlage: 'quatsch' as any` liefert `anlageAutomatisch(...)`.
  - `Branchen-Rückfall`: Titel und Thema `'Neues Projekt'`:

    | Branche | Typ |
    |---|---|
    | Papier | `papiermaschine` |
    | Textil | `webmaschine-inspektion` |
    | Chemie | `recycling-reaktor` |
    | Energie | `batteriespeicher` |
    | Übergreifend | `papiermaschine` |
    | `''` | `papiermaschine` |

  - `Stichworte ohne Rücksicht auf Groß/klein und als Wortteil`: Titel `'BARRIEREBESCHICHTUNG'` → `beschichtungsanlage`; Thema `'Wärmenetz'` mit Branche Energie → `batteriespeicher` (kein Stichwort trifft, Branchen-Rückfall). Thema `'Stromnetz-Ausbau'` → `batteriespeicher` per Stichwort.
  - `KI-Akzent`:

    | Eingabe | Ergebnis |
    |---|---|
    | Titel `'KI-gestützte Prüfung'` | true |
    | Thema `'Künstliche Intelligenz'` | true |
    | Titel `'Chatbot'` | true |
    | Thema `'Computer Vision'` | true |
    | Thema `'Edge-KI'` | true |
    | Titel `'Kinderbetreuung'` | false |
    | Titel `'Kiel'` | false |
    | Titel `'Kaki'` | false |
    | leeres Thema | false |

- [ ] **Step 2: Run** `npx vitest run src/usecase3d/anlagen.test.ts`. Expected: FAIL (Modul fehlt).
- [ ] **Step 3: Implement** `src/usecase3d/anlagen.ts`.

  Stichwort-Reihenfolge verbatim aus Spec §5.1, auf `(titel + ' ' + thema).toLowerCase()`, Treffer als Teilstring:

  | Stichworte | Typ |
  |---|---|
  | `recycling` | `recycling-reaktor` |
  | `wasserstoff`, `h2`, `h₂` | `h2-kessel` |
  | `abwärme`, `wärmespeicher`, `hochtemperatur`, `prozesswärme` | `waermespeicher` |
  | `batterie`, `peak-shaving`, `stromnetz` | `batteriespeicher` |
  | `beschichtung`, `barriere` | `beschichtungsanlage` |
  | `roboter`, `robotik`, `walzenbearbeitung`, `automation` | `roboterzelle-walze` |
  | `inspektion`, `qualitätsprüfung`, `qualitätsüberwachung`, `gewebe`, `vlies` | `webmaschine-inspektion` |

  Danach der Branchen-Rückfall. KI-Erkennung per Regex auf dem Originaltext, `/(^|[^A-Za-zÄÖÜäöüß])KI([^A-Za-zÄÖÜäöüß]|$)/` (Großbuchstaben), oder Teilstring (klein) `künstliche intelligenz` | `chatbot` | `computer vision`.

  `"h2"` darf nicht in Wörtern wie `"h2o"` zu Fehlzuordnungen führen, die die Seed-Tabelle brechen. Die Seed-Tests sind maßgeblich.
- [ ] **Step 4: Run** the test again. Expected: PASS.
- [ ] **Step 5: Install three and measure.**
  - Run `npm install three` und `npm install -D @types/three`.
  - Temporär in `src/usecase3d/anlagen.ts` nichts aus three importieren. Stattdessen Größe messen: `npm run build`, dann `ls -l dist/assets/*.js` vor und nach einem Probe-Import (`import { WebGLRenderer, Scene } from 'three'` in einer vorübergehenden Datei, die `main.tsx` importiert).
  - Beide Zahlen in den Bericht schreiben, die Probe-Datei wieder entfernen.
  - Liegt der Zuwachs schon hier über 1,0 MB: Status `DONE_WITH_CONCERNS` mit Zahlen.
- [ ] **Step 6: `UseCase.anlage?: AnlagenTyp`** in `src/types.ts` ergänzen (`import type` aus `./usecase3d/anlagen`). Run `npm test && npm run lint && npm run build`. Expected: alles grün.
- [ ] **Step 7: Commit** `Light: Anlagentypen und Zuordnung für Use Cases, three.js eingebunden`.

### Task 2: Szenen-Grundlage, Kamera, zwei erste Anlagen

**Files:**
- Create: `src/usecase3d/szene.ts`
- Create: `src/usecase3d/szenen/papiermaschine.ts`, `src/usecase3d/szenen/h2Kessel.ts`
- Create: `src/usecase3d/szenen/index.ts`
- Test: `src/usecase3d/szene.test.ts`, `src/usecase3d/szenen/szenen.test.ts`

**Interfaces:**
- Consumes: `AnlagenTyp`, `ANLAGEN_TYPEN` (Task 1).
- Produces (in `szene.ts`):
  - `interface KameraPunkt { position: [number, number, number]; ziel: [number, number, number] }`
  - `interface AnlagenSzene { gruppe: THREE.Group; kamera: KameraPunkt[]; tick(sekunden: number): void; dispose(): void }`
  - `const FARBE: { beige; canvas; petrol; deepTeal; mist; slate; textilGruen; papierBraun; chemieViolett; cyan; signalGelb }` (Hex-Zahlen aus Global Constraints)
  - `function mattMaterial(farbe: number, rauheit?: number): THREE.MeshStandardMaterial`
  - `function rundKoerper(b: number, h: number, t: number, radius: number, mat: THREE.Material): THREE.Mesh` (nutzt `RoundedBoxGeometry`)
  - `function zylinder(r: number, h: number, mat: THREE.Material, segmente?: number): THREE.Mesh`
  - `function rohr(punkte: [number, number, number][], r: number, mat: THREE.Material): THREE.Mesh` (nutzt `TubeGeometry` über `CatmullRomCurve3`)
  - `function gibFrei(o: THREE.Object3D): void` (alle Geometrien und Materialien im Teilbaum, Mehrfach-Materialien eingeschlossen; idempotent)
  - `function kameraBei(punkte: KameraPunkt[], t: number): { position: THREE.Vector3; ziel: THREE.Vector3 }` (`t` wird auf [0,1] begrenzt, `NaN` → 0; Catmull-Rom über die Stationen, bei genau 1 Station deren Werte)
  - `function mitKiAkzent(szene: AnlagenSzene): AnlagenSzene` (fügt eine schwebende Glasscheibe mit leichtem Cyan-Leuchten über der Gruppe hinzu, sanftes Schweben in `tick`, gibt sie in `dispose` mit frei)
- Produces (in `szenen/index.ts`):
  - `function baueSzene(typ: AnlagenTyp): AnlagenSzene`. Für noch nicht gebaute Typen in diesem Task vorübergehend Rückfall auf `papiermaschine`; Task 3 schließt die Lücke.

**Szenen-Vertrag:** Ursprung auf dem Boden, Anlage etwa 10 Einheiten breit, Y nach oben. Mindestens 3 Kamerastationen: Übersicht → Detail des Kernteils → schräge Übersicht. `tick(s)` bewegt nur die Kernteile laut Spec-Tabelle. Animation über die absolute Zeit `s`, nicht über Deltas, damit Station und Zeit reproduzierbar sind.

- Papiermaschine: Walzenreihe drehend, Papierbahn läuft (Textur-loser Effekt, z. B. verschobene Streifen-Meshes oder skalierende Rolle), Aufrollung wächst und setzt zurück.
- H₂-Kessel: Kessel, Brennerflamme pulsiert (Emissive Cyan/Gelb), liegende H₂-Tanks, Dampfrohr mit aufsteigenden Dampfkugeln.

- [ ] **Step 1: Write the failing tests.**
  - `szene.test.ts`:
    - `kameraBei` mit 3 Stationen: `t=0` → erste Position; `t=1` → letzte; `t=-5` → erste; `t=7` → letzte; `t=NaN` → erste. Alle Komponenten sind endlich.
    - `gibFrei` ruft `dispose` jeder Geometrie und jedes Materials genau einmal auf: Spione auf einer Gruppe mit 2 Meshes, eines mit Material-Array.
    - `mitKiAkzent`:
      - die Kindzahl der Gruppe steigt um ≥ 1,
      - `tick(1)` wirft nicht,
      - `dispose` gibt die Glasscheibe frei (Spion).
  - `szenen/szenen.test.ts` für `'papiermaschine'` und `'h2-kessel'`:
    - `baueSzene(typ).gruppe` enthält ≥ 5 Meshes,
    - `kamera.length >= 3` und alle Zahlen endlich,
    - `tick(0)`, `tick(12.5)` werfen nicht,
    - zwei `tick`-Aufrufe mit verschiedener Zeit ändern mindestens eine Rotation oder Position in der Gruppe (Bewegung vorhanden),
    - `dispose()` wirft nicht, zweimal auch nicht.
- [ ] **Step 2: Run** `npx vitest run src/usecase3d`. Expected: FAIL.
- [ ] **Step 3: Implement** `szene.ts`, die zwei Szenen und `szenen/index.ts`. `RoundedBoxGeometry` aus `three/examples/jsm/geometries/RoundedBoxGeometry.js`.
- [ ] **Step 4: Run** `npx vitest run src/usecase3d`. Expected: PASS.
- [ ] **Step 5: Run** `npm test && npm run lint && npm run build`. Expected: grün. Bundle-Größe in den Bericht.
- [ ] **Step 6: Commit** `Light: Szenen-Grundlage, Kamerafahrt, Papiermaschine und Wasserstoff-Kessel`.

### Task 3: Die sechs weiteren Anlagen

**Files:**
- Create:
  - `src/usecase3d/szenen/recyclingReaktor.ts`
  - `src/usecase3d/szenen/webmaschineInspektion.ts`
  - `src/usecase3d/szenen/roboterzelleWalze.ts`
  - `src/usecase3d/szenen/beschichtungsanlage.ts`
  - `src/usecase3d/szenen/waermespeicher.ts`
  - `src/usecase3d/szenen/batteriespeicher.ts`
- Modify: `src/usecase3d/szenen/index.ts` (Rückfall entfernen, alle acht registriert)
- Test: `src/usecase3d/szenen/szenen.test.ts` (auf alle `ANLAGEN_TYPEN` ausweiten)

**Interfaces:**
- Consumes: alles aus `szene.ts` (Task 2).
- Produces: `baueSzene` liefert für jeden der acht Typen eine eigene Szene.

Kernteile und Bewegung je Anlage (verbatim aus Spec §5.1):

| Anlage | Teile | Bewegung |
|---|---|---|
| Recycling-Reaktor | Reaktorbehälter, Rohrleitungen, Faserballen auf Förderband | Rührwerk dreht, Ballen laufen ein |
| Webmaschine mit Inspektion | Gewebebahn über Rollen, Kamerabrücke | Scan-Lichtlinie (Cyan, emissiv) fährt über die Bahn |
| Roboterzelle an Großwalze | Großwalze auf Böcken, Roboterarm mit Werkzeug | Arm fährt die Walze ab, Walze dreht langsam |
| Beschichtungsanlage | Auftragswalze, Trockner-Tunnel | Bahn wechselt nach der Beschichtung die Farbe (Papierbraun → Textilgrün) |
| Wärmespeicher | Speicherblock mit glühendem Kern, Wärmetauscher, Rohre zu Hallen | Glühen pulsiert (emissiv Orange/Papierbraun) |
| Batteriespeicher | Batteriecontainer, Wechselrichter, Strommast mit Leitung | Ladebalken pulsiert (Textilgrün) |

- [ ] **Step 1: Extend test**: die Tests aus Task 2 als `describe.each(ANLAGEN_TYPEN)`. Zusätzlich `jede Szene ist eigen`: Die Mesh-Anzahlen oder Bounding-Box-Größen der acht Szenen sind nicht alle gleich (kein versehentlicher Rückfall), und `baueSzene` liefert bei jedem Aufruf eine neue Gruppe.
- [ ] **Step 2: Run** `npx vitest run src/usecase3d/szenen`. Expected: FAIL für die sechs neuen Typen.
- [ ] **Step 3: Implement** the six scenes.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Run** `npm test && npm run lint && npm run build`. Expected: grün; Bundle-Größe in den Bericht (≤ 1,0 MB Zuwachs).
- [ ] **Step 6: Commit** `Light: Sechs weitere 3D-Anlagen`.

### Task 4: Bühne (Renderer, Licht, Scroll-Kopplung, Ausweichlösung)

**Files:**
- Create: `src/usecase3d/qualitaet.ts` (reine Hilfen)
- Create: `src/usecase3d/AnlagenBuehne.tsx`
- Create: `src/usecase3d/AnlagenErsatz.tsx`
- Test: `src/usecase3d/qualitaet.test.ts`

**Interfaces:**
- Consumes: `baueSzene`, `mitKiAkzent`, `kameraBei`, `gibFrei`, `FARBE` (Tasks 2/3), `AnlagenTyp`, `ANLAGEN_NAME` (Task 1).
- Produces:
  - `function qualitaet(e: { breite: number; grobZeiger: boolean; dpr: number }): { pixelRatio: number; schatten: boolean; sparmodus: boolean }`
  - `function sollRendern(e: { offen: boolean; sichtbar: boolean; reduziert: boolean; bildGezeichnet: boolean }): boolean`. Reduziert: nur bis das erste Bild gezeichnet ist (danach nur bei Größen- oder Szenenwechsel, wofür die Bühne `bildGezeichnet` zurücksetzt).
  - `<AnlagenBuehne typ: AnlagenTyp; ki: boolean; fortschritt: React.MutableRefObject<number>; reduziert: boolean; className?: string />`. `fortschritt.current` ∈ [0,1] wird in jedem Frame gelesen (kein React-Rerender pro Scroll). Ruft bei fehlendem WebGL `<AnlagenErsatz typ />` auf.
  - `<AnlagenErsatz typ: AnlagenTyp />`: Fläche im Szenen-Verlauf (Beige → Canvas), großes lucide-Symbol je Typ, `ANLAGEN_NAME[typ]`.

    | Typ | Symbol |
    |---|---|
    | recycling-reaktor | `Recycle` |
    | papiermaschine | `ScrollText` |
    | webmaschine-inspektion | `ScanLine` |
    | roboterzelle-walze | `Bot` |
    | h2-kessel | `Flame` |
    | beschichtungsanlage | `PaintRoller` |
    | waermespeicher | `Thermometer` |
    | batteriespeicher | `BatteryCharging` |

    Fehlt ein Symbol in der installierten lucide-Version, ein naheliegendes wählen und im Bericht nennen.

**Verhalten der Bühne:**
- **Einrichten:** `WebGLRenderer({ antialias: true, alpha: false })`, `outputColorSpace = SRGBColorSpace`, `toneMapping = ACESFilmicToneMapping`. Dazu `PMREMGenerator` mit `RoomEnvironment` als `scene.environment`, Hintergrund `FARBE.canvas` (oder ein Verlauf über einen großen Boden-/Kuppel-Mesh).
- **Licht und Schatten:** gerichtetes Licht mit Schatten (Kartengröße 1024), wenn `qualitaet().schatten`. Sonst weicher Bodenschatten: Kreis-Mesh mit radialem Alpha-Verlauf aus `CanvasTexture`, im Code erzeugt.
- **Wechsel von `typ` oder `ki`:** alte Gruppe `gibFrei`, neue bauen. Renderer und Kontext bleiben dieselben.
- **Schleife:** `requestAnimationFrame`, gestoppt, wenn `sollRendern` false ist. `document.visibilitychange` startet und stoppt. Je Frame: `szene.tick(zeit)`, sofern nicht `reduziert`. Kamera aus `kameraBei(szene.kamera, reduziert ? 0 : fortschritt.current)`, mit leichter Dämpfung zum Zielwert.
- **Größe:** `ResizeObserver` auf dem Container setzt Größe und Pixeldichte.
- **WebGL-Fehler:** `WebGLRenderer`-Konstruktor in try/catch, dazu `webglcontextlost` → Zustand „ersatz“. Einmal `console.warn('3D-Ansicht nicht verfügbar – zeige Ersatzbild')`, kein `console.error`.
- **Aufräumen** beim Unmount: Schleife stoppen, Listener entfernen, `gibFrei(scene)`, PMREM- und Umgebungstextur freigeben, `renderer.dispose()`, `renderer.forceContextLoss()`.
- **Barrierefreiheit:** Canvas `aria-hidden="true"`, `tabIndex={-1}`.
- **Messwert:** nach dem ersten Bild `performance.now()` seit Mount in `window.__anlagenAufbauMs` schreiben (für E2E).

- [ ] **Step 1: Write the failing tests** `qualitaet.test.ts`:

  | Eingabe | Erwartung |
  |---|---|
  | `{breite:1440, grobZeiger:false, dpr:3}` | `{pixelRatio:2, schatten:true, sparmodus:false}` |
  | `{breite:767, grobZeiger:false, dpr:3}` | `{pixelRatio:1.5, schatten:false, sparmodus:true}` |
  | `{breite:1440, grobZeiger:true, dpr:1}` | `{pixelRatio:1, schatten:false, sparmodus:true}` |
  | `{breite:768, grobZeiger:false, dpr:1}` | `sparmodus:false` |

  `sollRendern`:

  | Eingabe | Erwartung |
  |---|---|
  | offen & sichtbar & !reduziert | true |
  | !sichtbar | false |
  | !offen | false |
  | reduziert & !bildGezeichnet | true |
  | reduziert & bildGezeichnet | false |

- [ ] **Step 2: Run** `npx vitest run src/usecase3d/qualitaet.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `qualitaet.ts`, `AnlagenErsatz.tsx`, `AnlagenBuehne.tsx`.
- [ ] **Step 4: Run** the tests. Expected: PASS. Dann `npm test && npm run lint && npm run build`.
- [ ] **Step 5: Smoke check.** Temporäre Seite oder Storybook gibt es nicht. Die Bühne wird in Task 5 eingebaut und dort im Browser geprüft. Hier reichen Lint und Build.
- [ ] **Step 6: Commit** `Light: 3D-Bühne mit Kamerafahrt, Sparmodus und Ersatzbild`.

### Task 5: Vollbild-Detailseite ersetzt die Seitenleiste

**Files:**
- Create: `src/usecase3d/abschnitte.ts`
- Test: `src/usecase3d/abschnitte.test.ts`
- Create: `src/components/usecase/UseCaseDetailSeite.tsx` (Seite: Portal, Leiste, Titelblock, Erzählabschnitte, Scroll-Fortschritt, Fokus, Esc)
- Create: `src/components/usecase/UseCaseArbeitsbereich.tsx` (Inhalte der bisherigen Seitenleiste aus beiden Reitern, ohne Reiter)
- Modify: `src/components/pages/UseCasePage.tsx` (Block `DETAIL DRAWER` ab etwa Zeile 1000 bis vor `MODAL: CREATE / EDIT` durch `<UseCaseDetailSeite …/>` ersetzen. `drawerMode` entfällt. Steckbrief-Zustände wandern mit in den Arbeitsbereich.)

**Interfaces:**
- Consumes: `AnlagenBuehne`, `anlageFuer`, `hatKiAkzent`, `getUseCaseSteckbrief` (`src/utils.ts:514`), `formatUseCaseSteckbriefPlainText`, `formatUseCaseSteckbriefMarkdown`.
- Produces:
  - `interface ErzaehlAbschnitt { schluessel: 'problem' | 'loesung' | 'partner' | 'stand' | 'standort'; titel: string; text?: string }`
  - `function erzaehlAbschnitte(uc: UseCase): ErzaehlAbschnitt[]`:

    | Schlüssel | Titel | Inhalt |
    |---|---|---|
    | problem | Problemstellung | `sb.problemstellung` |
    | loesung | Lösungsansatz | `sb.loesungsansatz`, sonst `uc.projektbeschreibung` |
    | partner | Partner | ohne `text`; die Seite rendert die zwei Partnerboxen; nur wenn `uc.unternehmen` oder `uc.startupPartner`/`uc.loesung` gesetzt |
    | stand | Stand & nächste Schritte | `sb.statusNextSteps` |
    | standort | Standort-Mehrwert | `sb.standortMehrwert` |

    Leere oder nur aus Leerzeichen bestehende Texte entfallen.
  - `function scrollFortschritt(scrollTop: number, erzaehlStart: number, erzaehlEnde: number): number` → Wert in [0,1]. Bei `erzaehlEnde <= erzaehlStart` gilt: `scrollTop < erzaehlStart` ? 0 : 1.
  - `<UseCaseDetailSeite uc: UseCase; onSchliessen(): void; onBearbeiten(e: React.MouseEvent): void; onLoeschen(): void; arbeitsbereich: React.ReactNode />`

**Layout und Verhalten** (Spec §5.2, Skizze dort):
- **Grundgerüst:**
  - `createPortal(…, document.body)`.
  - Äußerer Container `fixed inset-0 z-50` mit eigenem Scrollbereich (`overflow-y-auto`).
  - Bühne `sticky top-0 h-[100dvh]` im Hintergrund, Inhalt darüber mit negativem Rand.
  - `body` bekommt beim Öffnen `overflow:hidden`, beim Schließen den alten Wert zurück.
- **Feste Leiste** oben:
  - „Zurück“ (Pfeil, `aria-label="Zurück zur Use-Case-Übersicht"`),
  - Kurztitel,
  - „Bearbeiten“ ruft `onBearbeiten`,
  - Menü „Weitere Aktionen“ (⋯) mit „Steckbrief kopieren“, „Als Markdown exportieren“, „Löschen“ (mit derselben Bestätigung wie heute).
- **Titelblock:**
  - erster Bildschirm, unten links;
  - Chips Branche, Batch, Status, Reifegrad;
  - `<h1 tabIndex={-1}>` mit `uc.titel` in `font-display`;
  - Zeile `{unternehmen} × {startup}` und `Erfolg {erfolgswahrscheinlichkeit} %`;
  - Hinweis „↓ scrollen“.
- **Erzählabschnitte:**
  - je Abschnitt `min-h-[100dvh]` Scrollweg, darin eine Glas-Karte (`bg-white/70 backdrop-blur-md`, Rundung, Schatten);
  - abwechselnd links und rechts ab `lg`, darunter volle Breite;
  - Partnerabschnitt mit den zwei Partnerboxen wie heute (Markup aus der Seitenleiste übernehmen).
- **Arbeitsbereich:**
  - folgt nach den Abschnitten auf einer Fläche `bg-[#F6F5F2]/85 backdrop-blur-xl`, über der Szene, die dahinter abgedunkelt bleibt;
  - zweispaltig ab `lg`, darunter einspaltig;
  - Inhalt: `arbeitsbereich` (To-dos, Links & Doku, Verknüpfte Rechnungen, Timeline-Notizen, 6-Felder-Steckbrief mit Kopieren/Export). Funktion unverändert, nur neu angeordnet.
- **Scroll-Fortschritt:**
  - `onScroll` des Containers berechnet `scrollFortschritt(scrollTop, startDesTitelblocks=0, oberkanteArbeitsbereich - viewportHöhe)` und schreibt nach `fortschritt.current`;
  - kein `setState` pro Scroll.
- **Bewegung reduziert:** `matchMedia('(prefers-reduced-motion: reduce)')`, als Prop an die Bühne.
- **Fokus:**
  - beim Öffnen auf `<h1>`;
  - Esc schließt, außer ein Modal ist offen (`document.querySelector('[role="dialog"][aria-modal="true"]')` außerhalb der Seite) oder das ⋯-Menü ist offen (dann nur das Menü);
  - beim Schließen Fokus zurück auf das Element, das beim Öffnen aktiv war, falls es noch im DOM ist; sonst auf die Überschrift der Use-Case-Übersicht.
- **Löschen:** `onLoeschen` schließt die Seite.
- **Browser-Zurück:** entfällt. Die App hat keinen Router, und ein `popstate`-Umbau gehört nicht zu diesem Plan (Spec §5.2 erlaubt das).
- **`UseCasePage.tsx`:**
  - Alle drei Einstiege (Kachel/Liste, Tech-Tree `onSelectUseCase`, `initialUseCaseId`) setzen weiter `selectedUcId`.
  - Statt `DrawerPanel` wird `UseCaseDetailSeite` gerendert, mit `key={activeUc.id}`. Wechsel des Use Case bei offener Seite: Die Bühne bleibt, wenn sich nur der Inhalt ändert; bei anderem Typ baut sie nur die Gruppe neu (Task 4).
  - Das Bearbeiten-Modal muss über der Detailseite liegen (z-Index höher als `z-50` oder ebenfalls per Portal später im DOM).

- [ ] **Step 1: Write the failing tests** `abschnitte.test.ts`:
  - Seed „Wasserstoffbasierte …“ ergibt die Schlüssel `['problem','loesung','partner','stand','standort']`, sofern die Seed-Felder gefüllt sind. Der Test liest die Seed-Daten und prüft, dass jeder Schlüssel genau dann vorkommt, wenn sein Feld gefüllt ist.
  - Use Case nur mit Titel (alle Texte `''`, `unternehmen:''`, kein Startup) → `[]`. Voraussetzung: `getUseCaseSteckbrief` liefert für leere Felder leere Strings. Falls es Platzhalter liefert, gilt: Platzhaltertexte zählen als leer. Den Platzhalter aus `src/utils.ts:514ff` als Konstante übernehmen und im Test benennen.
  - Text `'   '` → Abschnitt entfällt.
  - `scrollFortschritt(0, 0, 1000) === 0`, `(500, 0, 1000) === 0.5`, `(2000, 0, 1000) === 1`, `(-10, 0, 1000) === 0`, `(0, 0, 0) === 0`, `(5, 0, 0) === 1`. Alle Ergebnisse sind endlich.
- [ ] **Step 2: Run** `npx vitest run src/usecase3d/abschnitte.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `abschnitte.ts`. Run the test. Expected: PASS.
- [ ] **Step 4: Implement** `UseCaseArbeitsbereich.tsx`, `UseCaseDetailSeite.tsx` and the `UseCasePage.tsx` change. Bisherige Handler und Zustände der Seitenleiste (Notizen, Rechnungs-Verknüpfung, To-dos, Steckbrief-Kopiert) werden als Props durchgereicht. Keine Logik ändern.
- [ ] **Step 5: Browser check** (Kurzprüfung, das volle E2E folgt in Task 7). Ablauf:
  1. `npm run build`.
  2. Eigener Befehl `rm -rf /home/user/xdragonclawx/middashboard-light/data`.
  3. Server `NODE_ENV=production PORT=3101 node dist/server.cjs` im Hintergrund.
  4. Kleines Playwright-Skript in `/tmp/claude-0/s/707371929853/scratchpad/review/anlagen_smoke.js`:
     - Use Cases öffnen, erste Kachel klicken,
     - prüfen: `canvas` sichtbar, `h1` fokussiert, Bildschirmfoto 1440×900,
     - 2000 px scrollen, zweites Bildschirmfoto, beide unterschiedlich,
     - Esc → Seite weg.
  5. Server stoppen.

  Expected: alle Prüfungen OK, keine Konsolenfehler. Die Bildschirmfotos ansehen und Auffälliges (Text unleserlich, Szene leer, Überlappung) beheben.
- [ ] **Step 6: Run** `npm test && npm run lint && npm run build`. Expected: grün.
- [ ] **Step 7: Commit** `Light: Use-Case-Detailseite im Vollbild mit 3D-Anlage`.

### Task 6: Auswahlfeld „Anlage“ im Formular

**Files:**
- Modify: `src/components/pages/UseCasePage.tsx`:
  - neuer Zustand `ucAnlage: AnlagenTyp | ''` neben `ucBranche` (etwa Zeile 135),
  - befüllt in `handleEditClick` (etwa Zeile 321),
  - zurückgesetzt beim Neuanlegen,
  - übernommen in den Speicher-Datensatz (etwa Zeile 360ff): `anlage: ucAnlage || undefined`,
  - Auswahlfeld im Formular-Modal.
- Test: `src/usecase3d/anlagen.test.ts` (ergänzen)

**Interfaces:**
- Consumes: `ANLAGEN_TYPEN`, `ANLAGEN_NAME`, `anlageAutomatisch` (Task 1).
- Produces: `function anlagenOptionen(automatisch: AnlagenTyp): { wert: AnlagenTyp | ''; label: string }[]` in `anlagen.ts`. Erste Option `{ wert: '', label: 'Automatisch (' + ANLAGEN_NAME[automatisch] + ')' }`, dann die acht Typen in `ANLAGEN_TYPEN`-Reihenfolge mit `ANLAGEN_NAME`.

**Formularfeld:**

- Beschriftung „Anlage“, steht neben „Branche“.
- Die Option „Automatisch“ zeigt live `anlageAutomatisch({ titel: ucTitel, thema: <thema des bearbeiteten UC oder ''>, branche: ucBranche })`. Das Formular hat kein Thema-Feld; beim Bearbeiten wird das vorhandene `thema` des Use Case genutzt, beim Neuanlegen `''`.

- [ ] **Step 1: Write the failing test**: `anlagenOptionen('h2-kessel')`
  - hat Länge 9,
  - `[0]` ist `{ wert: '', label: 'Automatisch (Wasserstoff-Kessel)' }`,
  - `[1].wert === 'recycling-reaktor'`,
  - `[8].label === 'Batteriespeicher'`.
- [ ] **Step 2: Run** `npx vitest run src/usecase3d/anlagen.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `anlagenOptionen` and the form changes.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build`. Expected: grün. Die bestehenden Obsidian-Tests bleiben grün, denn `abbildung.ts` ist unverändert.
- [ ] **Step 5: Commit** `Light: Anlage im Use-Case-Formular wählbar`.

### Task 7: Ende-zu-Ende-Prüfung, Offline-HTML, Doku

**Files:**
- Create: `/tmp/claude-0/s/707371929853/scratchpad/review/anlagen.js` (nicht im Repo)
- Modify (nicht im Repo; nur Klickwege von Seitenleiste auf Detailseite, falls sie sie nutzen):
  - `/tmp/claude-0/s/707371929853/scratchpad/review/raster.js`,
  - `…/review/charts.js`,
  - `…/review/opt.js`,
  - `…/review/obsidian.js`,
  - `/tmp/claude-0/s/707371929853/scratchpad/light/ablage.js`.
- Modify: `README.md` (Abschnitt „Use-Case-Detailseite und 3D-Anlagen“: Öffnen und Schließen, die acht Anlagen und ihre Zuordnung, Auswahl im Formular, Sparmodus, reduzierte Bewegung, Ersatzbild, Grenzen)

**Ablauf je Skript:**

1. `npm run build`.
2. Eigener Befehl `rm -rf /home/user/xdragonclawx/middashboard-light/data`.
3. `NODE_ENV=production PORT=3101 node dist/server.cjs` im Hintergrund.
4. `node <skript>`.
5. Server stoppen.

`opt.js`, `obsidian.js` und `anlagen.js` brauchen jeweils einen frischen Server.

**Prüfungen in `anlagen.js`** (Stil wie `opt.js`: `ok(bedingung, text)`, Exit-Code 1 bei Fehlern):

1. Kachel klicken → Detailseite:
   - `canvas` vorhanden,
   - `document.activeElement` ist das `h1` mit dem Titel,
   - `window.__anlagenAufbauMs < 1500` (Wert ausgeben).
2. Scrollen ändert das Canvas-Bild: Bildschirmfoto-Puffer vor und nach 1500 px Scroll unterscheiden sich.
3. Arbeitsbereich bedienbar:
   - To-do anlegen und abhaken,
   - Notiz anlegen,
   - Steckbrief kopieren (Hinweis erscheint),
   - „Bearbeiten“ öffnet das Modal sichtbar über der Seite (`elementFromPoint` in Modalmitte liegt im Modal).
4. Esc bei offenem Modal schließt nur das Modal. Esc danach schließt die Seite, der Fokus liegt wieder auf der auslösenden Kachel.
5. Im Formular eine andere Anlage wählen und speichern bei offener Seite → das Canvas-Bild ändert sich, die Anzahl der WebGL-Kontexte bleibt gleich. „Automatisch“ stellt zurück.
6. `reducedMotion: 'reduce'` (neuer Kontext) → das Canvas-Bild ist vor und nach dem Scrollen gleich.
7. WebGL aus (`addInitScript`: `getContext` gibt für `webgl`/`webgl2` `null` zurück) → Ersatzfläche mit Anlagenname, keine `pageerror`, höchstens eine `console.warn`.
8. 20× öffnen und schließen → keine Konsolenmeldung „Too many active WebGL contexts“, keine Konsolenfehler.
9. Use Case nur mit Titel anlegen und öffnen → Titelblock und Arbeitsbereich sichtbar, kein `NaN` in der Konsole, Canvas zeichnet.
10. Use Case mit 3000 Zeichen Problemstellung → Karte vollständig lesbar: Ihre Oberkante liegt nach dem Hineinscrollen unter der festen Leiste.
11. Tab verstecken (`page.evaluate` → `Object.defineProperty(document,'visibilityState',{value:'hidden'})` + `dispatchEvent(new Event('visibilitychange'))`) → `requestAnimationFrame`-Zähler steht still; nach `visible` läuft er wieder. Dafür zählt die Bühne in `window.__anlagenFrames`.
12. Löschen über das ⋯-Menü → Seite weg, keine Konsolenfehler, Fokus im Dokument (nicht `body`).
13. Telefon-Ansicht (`devices['iPhone 13']`) → Seite öffnet, Textkarten in voller Breite, keine waagrechte Scrollleiste.
14. Offline-HTML `MiD-PCT_Light_OFFLINE.html` per `file://` → Detailseite mit Canvas, keine Anfragen außer `file:`/`data:`/`blob:` (über `page.on('request')`).
15. Bildschirmfotos aller acht Anlagen (je ein Use Case mit gesetzter `anlage`, oder Seeds plus Formularwahl) nach `/tmp/claude-0/s/707371929853/scratchpad/review/anlage_<typ>.png`, 1440×900.

- [ ] **Step 1: Write** `anlagen.js` mit den Prüfungen 1–15.
- [ ] **Step 2: Run** gegen einen frischen Server. Expected: alle `OK`. Fehlschläge in App-Code beheben, nicht im Skript wegdrücken. App-Fixes in reinen Modulen mit Vitest-Fall absichern.
- [ ] **Step 3: Alte Skripte anpassen und laufen lassen**, je frischer Server, wo nötig. Expected: alle grün.
- [ ] **Step 4: Bildschirmfotos ansehen** und offensichtliche Stilfehler beheben: leere Szene, Anlage abgeschnitten, Text über hellem Bereich unlesbar.
- [ ] **Step 5: README ergänzen.** `npm test && npm run lint && npm run build` grün.
- [ ] **Step 6: Commit** `Light: 3D-Anlagen geprüft und dokumentiert`.
