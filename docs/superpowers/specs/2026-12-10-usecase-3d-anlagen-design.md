# Use-Case-Detailseite mit 3D-Anlage (MiD-PCT Light)

Stand: 2026-12-10 · Projekt: MiD-PCT-Dashboard, Light-Version (`claude/light-version`)

## 1. Absicht

Öffnet man einen Use Case, erscheint statt der schmalen Seitenleiste eine **Vollbild-Detailseite**. Den Hintergrund füllt eine **3D-Anlage**: eine Maschine oder ein Fabrikteil, der zum Inhalt des Use Case passt. Beim Scrollen fährt die Kamera durch die Anlage, und die Inhalte des Use Case laufen abschnittsweise darüber herein.

Vorbild sind die 3D-Websites der Agentur Felvra (felvra.com.br/portfolio, z. B. „Amparra“: per Scroll durch eine 3D-Klinik). Daran orientieren wir uns:

- eine einzelne, ruhig ausgeleuchtete Szene als Bühne,
- weiche, leicht spielzeughafte Formen, wenige Farben, sanfte Schatten,
- große serifenlose Überschrift über der Szene,
- Bewegung, die an das Scrollen gekoppelt ist.

**Wozu:**

- Im Alltag erkennt man auf einen Blick, worum es im Use Case geht.
- Bei Präsentationen vor Partnern und Fördergebern trägt die Seite die Geschichte des Use Case: Problem → Lösung → Partner → Stand.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- Jeder Use Case, auch ein neu angelegter, hat automatisch eine passende Anlage.
- Die Detailseite erzählt den Use Case in Abschnitten. Alle heutigen Funktionen der Detailansicht bleiben erreichbar:
  - To-dos,
  - Links,
  - verknüpfte Rechnungen,
  - Timeline-Notizen,
  - 6-Felder-Steckbrief mit Kopieren und Export,
  - Bearbeiten,
  - Löschen.
- Funktioniert im Server-Betrieb und in der Offline-HTML (`file://`).

**Nicht-Ziele**

- Keine fotorealistischen Modelle, keine 3D-Modelldateien (GLB/GLTF), keine Texturen aus dem Netz.
- Kein Bearbeiten in der 3D-Szene (keine klickbaren Maschinenteile, keine Kamera-Steuerung mit der Maus).
- Kein Ton.
- Die neue Eigenschaft `anlage` wird **nicht** mit Obsidian abgeglichen.
- Cockpit, Use-Case-Kacheln und andere Seiten bleiben unverändert. Ausnahme: Der Klick auf eine Kachel öffnet künftig die neue Detailseite.

**Anti-Ziele (wäre ein Fehlschlag, selbst wenn es technisch läuft)**

- Das Dashboard wird spürbar träger, etwa auf einem normalen Büro-Laptop oder beim Öffnen und Schließen der Detailseite.
- Die Offline-HTML bricht oder lädt etwas aus dem Internet nach.
- Eine heutige Funktion der Detailansicht geht verloren oder ist schwerer zu finden.
- Text liegt schlecht lesbar über der Szene.

## 3. Rahmenbedingungen

- **Stack:** React 19, Vite 6, Tailwind v4, TypeScript, Vitest (Node), Playwright mit vorinstalliertem Chromium für E2E.
- **Ein einziges JS-Paket:** `scripts/generate-offline.js` bettet nur das Haupt-Bundle ein. Daher:
  - three.js kommt ins Haupt-Bundle, **kein `import()`-Nachladen**,
  - keine Worker-Dateien, keine separaten Assets.
- **Abhängigkeit:** nur `three` (plus `@types/three` als Dev-Abhängigkeit). Erlaubt sind Zusatzmodule aus `three/examples/jsm/...` (z. B. `RoundedBoxGeometry`, `RoomEnvironment`), weil sie im Paket liegen und nichts nachladen. Kein react-three-fiber, kein drei.
- **Größe:** Zielwert: Das Haupt-Bundle wächst um höchstens etwa 0,7 MB (minifiziert, heute 1,5 MB). Der Zuwachs wird als erster Schritt gemessen, direkt nach dem Einbinden von three.js. Bis 1,0 MB ist er hinnehmbar; darüber werden zuerst verzichtbare Zusatzmodule gestrichen, bevor Funktionen wegfallen. *(Meine Entscheidung.)*
- **Kein Netzwerkzugriff** zur Laufzeit: keine HDR-Dateien, keine Schriften oder Bilder von außen.
- **Schrift:** Überschriften in Instrument Sans (Display-Schrift ist seit `914a239` serifenlos).
- **Farben** aus dem Zukunftsstoff-Design (`src/index.css`):

  | Rolle | Farbe |
  |---|---|
  | Grund | Beige `#F5F2EC`, Canvas `#F6F5F2` |
  | Anlagenkörper | Petrol `#0E5A63`, Deep Teal `#0A2B32`, Mist `#ECEDEF`, Slate `#3A3F45` |
  | Akzente | Textilgrün `#58B49D`, Papierbraun `#BA8B68`, Chemie-Violett `#7F6DBA`, Cyan `#00B4D8` (Wasserstoff/KI-Leuchten) |
  | Signalgelb `#F9FF00` | nur punktuell |

- **Barrierefreiheit:**
  - `prefers-reduced-motion` wird beachtet (siehe 5.5).
  - Die Seite ist per Tastatur bedienbar.
  - Die Szene ist dekorativ (`aria-hidden`); alle Information steht im Text.

## 4. Ansätze (entschieden: A)

| | Ansatz | Abwägung |
|---|---|---|
| **A** | **three.js direkt; Anlagen aus Grundformen im Code** | Bundle +~0,6 MB, alles offline, volle Kontrolle über den Stil. Dafür wird jede Szene „von Hand“ programmiert. **Gewählt:** Der Felvra-Look entsteht gerade aus einfachen, sauberen Formen. |
| B | react-three-fiber + drei | Bequemer in React, scrollgesteuerte Kamera fertig, ~0,2 MB mehr als A. Einige drei-Bausteine laden Lichtdateien aus dem Netz und gefährden damit die Offline-HTML. |
| C | Fertige 3D-Modelle (GLB, gekauft oder KI-generiert) | Am detailreichsten. Aber 1–5 MB je Modell (Offline-HTML 20–40 MB), uneinheitlicher Stil, Lizenzfragen, neue Typen schwer zu ergänzen. |

## 5. Entscheidungen

### 5.1 Anlagentypen und Zuordnung

Acht Anlagentypen, jeder als eigenes Szenen-Modul:

| Kennung `AnlagenTyp` | Anlage (Kernteile, die animiert werden) | Seed-Use-Cases |
|---|---|---|
| `recycling-reaktor` | Reaktorbehälter, Rohrleitungen, Faserballen auf Förderband; Rührwerk dreht, Ballen laufen ein | Chemisches Recycling von Kunststoff- und Mischgewebeabfällen |
| `papiermaschine` | Walzenreihe mit laufender Papierbahn, Aufrollung | KI-basierter Chatbot für den Maschinenpark |
| `webmaschine-inspektion` | Gewebebahn über Rollen, Kamerabrücke mit Scan-Lichtlinie | KI-gestützte Fertigungsoptimierung & Gewebeinspektion; Inline-KI-Qualitätsüberwachung für technische Filtrationsvliese |
| `roboterzelle-walze` | Großwalze auf Böcken, Roboterarm mit Werkzeug fährt die Walze ab | Autonome KI-Fertigungsautomation & Großwalzenbearbeitung |
| `h2-kessel` | Kessel mit Brennerflamme, liegende H₂-Tanks, Dampfrohr | Wasserstoffbasierte Prozesswärme in der Papierherstellung |
| `beschichtungsanlage` | Auftragswalze, Trockner-Tunnel, Bahn mit Farbwechsel nach der Beschichtung | Biobasierte Barrierebeschichtungen für Spezialpapiere; … für Papierverpackungen |
| `waermespeicher` | Speicherblock mit glühendem Kern, Wärmetauscher, Rohre zu Hallen | Industrielle Abwärmespeicherung & Hochtemperatur-Speicher; Zirkuläre Abwärmenutzung & Sektorenkopplung Tissue-Produktion |
| `batteriespeicher` | Batteriecontainer, Wechselrichter, Strommast mit Leitung; Ladebalken pulsiert | Starke Netze — Peak-Shaving mit KI-gestützten Batteriespeichern |

**KI-Akzent:** Erwähnt der Use Case KI (Stichwort `KI`, `künstliche Intelligenz`, `Chatbot`, `Computer Vision`, `Edge-KI` in Titel oder Thema), wobei `KI` nur als eigenes Wort bzw. Wortteil mit Bindestrich zählt, z. B. „KI-gestützt“, nicht „Kinder“, zeigt die Szene zusätzlich eine schwebende, leicht leuchtende Glasscheibe (Assistenz-Panel) über der Anlage. Beim Chatbot-Use-Case macht erst dieser Akzent aus der Papiermaschine die passende Szene. *(Meine Entscheidung.)*

**Automatische Zuordnung** als reine Funktion `anlageFuer(uc: UseCase): AnlagenTyp`:

1. Ist `uc.anlage` gesetzt und ein gültiger Typ, gilt dieser.
2. Sonst Stichworte in `titel` und `thema` (Groß-/Kleinschreibung egal), in dieser Reihenfolge:

   | Stichwort | Typ |
   |---|---|
   | Recycling | `recycling-reaktor` |
   | Wasserstoff, H2, H₂ | `h2-kessel` |
   | Abwärme, Wärmespeicher, Hochtemperatur, Prozesswärme | `waermespeicher` |
   | Batterie, Peak-Shaving, Stromnetz | `batteriespeicher` |
   | Beschichtung, Barriere | `beschichtungsanlage` |
   | Roboter, Robotik, Walze(n)bearbeitung, Automation | `roboterzelle-walze` |
   | Inspektion, Qualitätsprüfung, Qualitätsüberwachung, Gewebe, Vlies | `webmaschine-inspektion` |

3. Sonst nach Branche:

   | Branche | Typ |
   |---|---|
   | Papier | `papiermaschine` |
   | Textil | `webmaschine-inspektion` |
   | Chemie | `recycling-reaktor` |
   | Energie | `batteriespeicher` |
   | sonst | `papiermaschine` |

Die Regeln müssen für alle elf Seed-Use-Cases die Zuordnung der Tabelle oben ergeben. Das wird getestet. Die Reihenfolge ist Absicht:

- „Wärmenetz“ (Tissue-Use-Case) darf nicht beim Batteriespeicher landen.
- „Mischgewebeabfälle“ (Recycling) darf nicht bei der Webmaschine landen.

Ein Stichwort trifft auch als Teil eines Wortes, z. B. „Barrierebeschichtung“.

**Manuell ändern:**

- `UseCase` bekommt das optionale Feld `anlage?: AnlagenTyp` (in `src/types.ts`).
- Das Bearbeiten-Formular bekommt ein Auswahlfeld „Anlage“ mit den Optionen „Automatisch (<ermittelter Typ>)“ und den acht Typen mit deutschem Namen.
- „Automatisch“ speichert `anlage` als `undefined`.
- Bestehende Daten ohne `anlage` funktionieren unverändert.
- Gespeichert wird über die vorhandene Use-Case-Speicherung (localStorage und Server-Snapshot); das Protokoll läuft wie bei jeder Use-Case-Änderung.
- Das Auswahlfeld steht im gemeinsamen Formular für „Neuer Use Case“ und „Bearbeiten“. „Automatisch (…)“ zeigt live den Typ, der sich aus den gerade eingegebenen Titel-, Themen- und Branchenwerten ergibt. *(Meine Entscheidung.)*

### 5.2 Aufbau der Detailseite

Die Detailseite **ersetzt die heutige Seitenleiste** (`DrawerPanel` in `UseCasePage.tsx`) vollständig, auch auf kleinen Bildschirmen und ohne WebGL. Sie ist eine Vollbild-Ebene (`fixed inset-0`, über App-Rahmen und Kopfleiste), gerendert per Portal in `document.body`. *(Meine Entscheidung: Die Kopfleiste hat `backdrop-filter`; ohne Portal wäre `fixed` falsch verankert, wie beim Obsidian-Dialog.)*

**Alle Einstiege** öffnen die neue Seite, weil sie denselben Zustand (`selectedUcId`) nutzen:

- Kachel- und Listenklick in der Use-Case-Übersicht,
- Sprung aus dem Cockpit (`initialUseCaseId`),
- Tech-Tree (`onSelectUseCase`).

*(Meine Entscheidung.)*

```
┌──────────────────────────────────────────────────────────────┐
│ ← Zurück     Use Case · <Titel klein>       [Bearbeiten] [⋯] │  feste Leiste
│                                                              │
│                 3D-Anlage (füllt den Hintergrund)            │
│                                                              │
│  PAPIER · BATCH 2 · aktiv · Pilotbetrieb                      │
│  Wasserstoffbasierte Prozesswärme                            │  Titelblock
│  in der Papierherstellung                                    │
│  Schoellershammer × H2-Heat Innovations · Erfolg 70 %        │
│                                    ↓ scrollen                 │
├──────────────────────────────────────────────────────────────┤
│  [Abschnitt 1  Problemstellung]       ← Kamera fährt          │  Erzähl-
│  [Abschnitt 2  Lösungsansatz]                                 │  abschnitte
│  [Abschnitt 3  Partner]                                       │
│  [Abschnitt 4  Stand & nächste Schritte]                      │
│  [Abschnitt 5  Standort-Mehrwert]                             │
├──────────────────────────────────────────────────────────────┤
│  Arbeitsbereich (Szene abgedunkelt/unscharf dahinter)         │
│  To-dos · Links & Doku · Rechnungen · Timeline-Notizen ·      │
│  Steckbrief & Export · Löschen                                │
└──────────────────────────────────────────────────────────────┘
```

**Feste Leiste**

- „Zurück“ (schließt).
- Kurztitel.
- „Bearbeiten“ öffnet das vorhandene Bearbeiten-Modal; es liegt über der Detailseite.
- Menü „⋯“ mit Steckbrief kopieren, Markdown-Export, Löschen.

**Titelblock**

- Liegt über der Szene im ersten Bildschirm.
- Große Überschrift.
- Darunter die Chips Branche, Batch, Status, Reifegrad und eine Zeile Unternehmen × Startup, Erfolgswahrscheinlichkeit.

**Erzählabschnitte**

- Ein Abschnitt je befülltem Feld:
  - `problemstellung`,
  - `loesungsansatz` (sonst `projektbeschreibung`),
  - Partner (Industrieunternehmen und Lösungspartner wie heute),
  - `statusNextSteps`,
  - `standortMehrwert`.
- Leere Felder entfallen. Sind alle leer, folgt nach dem Titelblock direkt der Arbeitsbereich.
- Die Werte kommen aus `getUseCaseSteckbrief`, wie im heutigen Steckbrief.
- Jeder Abschnitt ist eine Textkarte mit halbtransparentem, weichgezeichnetem Hintergrund (Glas-Optik), etwa eine Bildschirmhöhe Scrollweg. Abwechselnd links und rechts ausgerichtet, damit die Anlage sichtbar bleibt.

**Arbeitsbereich**

- Enthält alle heutigen Inhalte der Seitenleiste, aus beiden Reitern „Operativ & To-Dos“ und „6-Felder-Steckbrief & Export“, mit unveränderter Funktion.
- Anordnung als zweispaltiges Raster ab `lg`, darunter einspaltig.
- Die Szene bleibt dahinter sichtbar, aber abgedunkelt und weichgezeichnet.
- Die Reiter-Umschaltung der Seitenleiste entfällt, alles steht untereinander. *(Meine Entscheidung: Auf einer Vollbild-Seite ist Scrollen einfacher als Reiter.)*

**Öffnen und Schließen**

- Klick auf eine Use-Case-Kachel öffnet (heute: Seitenleiste).
- Esc, „Zurück“ oder die Browser-Zurück-Taste schließen; letzteres nur, wenn ohne Router-Umbau machbar, sonst entfällt es.
- Esc schließt nicht, solange ein Modal darüber offen ist.
- Beim Öffnen springt der Fokus auf die Überschrift; beim Schließen zurück auf die auslösende Kachel.
- Der Seiteninhalt dahinter scrollt nicht mit.

### 5.3 Szene und Kamera

**Ein Renderer**

- Pro geöffneter Detailseite gibt es genau einen `WebGLRenderer` auf einem Canvas, der fest hinter dem Inhalt liegt.
- Beim Schließen wird alles freigegeben: Geometrien, Materialien, Renderer (`dispose`, `forceContextLoss`).

**Licht und Look**

- `RoomEnvironment` als Umgebungslicht (lokal erzeugt, kein Download).
- Ein gerichtetes Licht mit weichem Schatten auf einen hellen Boden, oder ein weicher Bodenschatten.
- Abgerundete Körper (`RoundedBoxGeometry`), Zylinder, Rohre (`TubeGeometry`).
- Matte Materialien (`MeshStandardMaterial`, hohe Rauheit), leichte Glasflächen nur für den KI-Akzent.
- Hintergrund: Verlauf in Beige/Canvas, passend zum Dashboard.

**Szenen-Modul**

Jeder Anlagentyp ist ein Modul mit der Schnittstelle:

```ts
interface AnlagenSzene {
  gruppe: THREE.Group;                 // die Anlage, Ursprung auf dem Boden, etwa 10 Einheiten breit
  kamera: KameraPunkt[];               // ≥ 3 Stationen: Übersicht → Detail(s) → Übersicht schräg
  tick(sekunden: number): void;        // Leerlauf-Animation (drehende Walzen, laufende Bahn, Glühen …)
  dispose(): void;
}
interface KameraPunkt { position: [number, number, number]; ziel: [number, number, number]; }
```

Der KI-Akzent wird von außen ergänzt (`mitKiAkzent(szene)`), nicht in jedem Modul neu gebaut.

**Scroll-Kopplung**

- Der Scroll-Fortschritt über Titelblock und Erzählabschnitte (0…1) bestimmt die Kameraposition entlang der Stationen, weich interpoliert (z. B. Catmull-Rom-Kurve für Position und Ziel).
- Im Arbeitsbereich bleibt die Kamera auf der letzten Station.
- Wenige Stationen bei wenigen Abschnitten sind in Ordnung; die Fahrt verteilt sich auf den vorhandenen Scrollweg.

### 5.4 Leistung

- Gerendert wird nur, solange die Detailseite offen und der Browser-Tab sichtbar ist (`visibilitychange`).
- Pixeldichte höchstens 2.
- Schattenkarte höchstens 1024².
- Kein Rendern hinter geschlossener Seite.
- Ziel: flüssige Bewegung (≈ 60 fps) auf einem normalen Laptop mit integrierter Grafik.
- Öffnen der Detailseite bis zum ersten Bild unter 300 ms (Szenenaufbau ohne Ladezeiten).
- Beide Werte sind **Gestaltungsziele, keine automatischen Abnahmetests**: Der Testbrowser rendert per Software (SwiftShader), dort sind sie nicht aussagekräftig. Geprüft wird die Laufzeit stattdessen mit einem Zählwert. Szenenaufbau (`new` bis erster `render`) im E2E protokollieren; unter SwiftShader soll er < 1,5 s bleiben. Die Abnahme auf echter Hardware macht der Nutzer.
- **Telefone und Tablets** werden unterstützt, mit Sparmodus bei Bildschirmbreite < 768 px oder grobem Zeiger (`pointer: coarse`):
  - Pixeldichte höchstens 1,5,
  - keine Schattenkarte (nur weicher Bodenschatten),
  - Textkarten einspaltig über die volle Breite.

  *(Meine Entscheidung: Die alte Seitenleiste ging auf dem Telefon; das darf nicht verloren gehen.)*
- Mehrfaches Öffnen und Schließen darf keinen Speicher anhäufen. Prüfen: 20× öffnen und schließen, danach keine verwaisten WebGL-Kontexte (Konsolenwarnung „Too many active WebGL contexts“ darf nicht auftreten).

### 5.5 Reduzierte Bewegung und Ausweichlösung

**`prefers-reduced-motion: reduce`**

- Keine Leerlauf-Animation, keine Kamerafahrt.
- Die Szene steht in der ersten Kamerastation; die Abschnitte scrollen normal darüber.

**Kein WebGL** (Kontext lässt sich nicht erzeugen oder geht verloren)

- Statt der Szene erscheint eine ruhige Fläche im Szenen-Verlauf.
- Darauf ein großes Symbol des Anlagentyps (lucide-react, bereits im Projekt) und der Name des Anlagentyps.
- Alles Übrige funktioniert unverändert. Keine Fehlermeldung, kein Konsolenfehler außer einer einzigen `console.warn`.

*(Meine Entscheidung: kein vorgerendertes Bild, weil das die Offline-HTML vergrößern würde.)*

### 5.6 Obsidian-Abgleich

Unverändert. `anlage` gehört nicht zu den abgeglichenen Feldern von `usecase` (`src/obsidian/abbildung.ts`) und wird dort auch nicht ausgegeben. Bestehende Obsidian-Tests bleiben grün.

## 6. Prüfung

**Unit (Vitest, Node)**

- `anlageFuer`:
  - alle elf Seed-Use-Cases ergeben die Tabelle aus 5.1,
  - manuelles `anlage` gewinnt,
  - ungültiger Wert fällt auf „automatisch“ zurück,
  - jede Branche hat einen Rückfall.
- Erkennung des KI-Akzents.
- Jedes der acht Szenen-Module baut ohne WebGL (three.js-Geometrie läuft in Node):
  - Gruppe mit Meshes,
  - ≥ 3 Kamerastationen mit endlichen Zahlen,
  - `tick` wirft nicht,
  - `dispose` gibt Geometrien und Materialien frei.
- Kamera-Interpolation: Fortschritt 0 → erste Station, 1 → letzte; Werte außerhalb werden begrenzt.

**E2E (Playwright, Chromium headless; WebGL per SwiftShader)**

Die E2E-Skripte liegen bewusst nicht im Repo. Sie stehen im Scratchpad dieser Arbeitssitzung:

- `/tmp/claude-0/s/707371929853/scratchpad/review/raster.js`,
- `…/review/charts.js`,
- `…/review/opt.js`,
- `…/review/obsidian.js`,
- `/tmp/claude-0/s/707371929853/scratchpad/light/ablage.js`.

Es sind einfache Node-Skripte (`require('playwright')`, Chromium ist vorinstalliert, nichts zu installieren). Sie laufen gegen den Produktions-Build:

1. `npm run build`,
2. Datenordner löschen (`rm -rf data`, eigener Befehl),
3. `NODE_ENV=production PORT=3101 node dist/server.cjs` starten,
4. `node <skript>` ausführen.

`opt.js` und `obsidian.js` brauchen jeweils einen frischen Server. Das neue Skript dieser Funktion kommt als `…/review/anlagen.js` dazu, im selben Stil.

- Kachel anklicken → Vollbild-Detailseite, Canvas vorhanden, Titel fokussiert.
- Scrollen ändert die Kamera: Canvas-Bildschirmfoto vorher und nachher unterscheidet sich.
- Alle Arbeitsbereich-Funktionen bedienbar:
  - To-do anlegen und abhaken,
  - Notiz anlegen,
  - Steckbrief kopieren,
  - Bearbeiten öffnet das Modal darüber.
- Esc schließt und gibt den Fokus an die Kachel zurück; Esc bei offenem Modal schließt nur das Modal.
- Anlage im Bearbeiten-Formular ändern → andere Szene; „Automatisch“ stellt zurück.
- `reducedMotion: 'reduce'` → Canvas-Bild bleibt beim Scrollen gleich.
- WebGL deaktiviert (z. B. `HTMLCanvasElement.prototype.getContext` liefert für `webgl`/`webgl2` `null`) → Ausweichfläche mit Anlagenname, keine Fehler.
- 20× öffnen und schließen → keine WebGL-Kontext-Warnung, keine Konsolenfehler.
- Offline-HTML per `file://`: Detailseite mit Szene öffnet, keine Netzwerkanfragen.
- Bildschirmfotos aller acht Anlagen als Sichtprüfung. Die Abnahme des Stils erfolgt durch den Nutzer.
- Bestehende E2E-Skripte bleiben grün:
  - `raster.js`,
  - `charts.js`,
  - `opt.js`,
  - `light/ablage.js`,
  - `obsidian.js`.

  Deren Klickwege durch die alte Seitenleiste werden auf die neue Detailseite angepasst.

**Build:** `npm test`, `npm run lint`, `npm run build` grün. Bundle-Zuwachs ≤ 0,7 MB, gemessen am Haupt-JS.

## 7. Dem Umsetzer überlassen

- Die genaue Geometrie jeder Anlage im vorgegebenen Stil und mit den genannten Kernteilen.
- Proportionen, Kamerastationen, Animationstempo.
- Gestaltung der Textkarten innerhalb der Farbpalette.
- Ob der Bodenschatten über Schattenkarte oder weichen Schatten-Decal entsteht.
- Aufteilung von `UseCasePage.tsx` (heute 1863 Zeilen): Die neue Detailseite kommt in eigene Dateien (`src/components/usecase3d/…` für Szenen, `UseCaseDetailSeite.tsx` für die Seite). `UseCasePage.tsx` verliert die Seitenleiste.
