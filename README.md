# MiD-PCT Light – Projektmanagement

Eigenständige Light-Version des MiD-PCT-Dashboards („Zukunftsstoff – Made in Düren“, FKZ 46SK0267X).
Sie richtet sich an die Projektleitung: Aufgaben, Fristen, Use Cases, Vergaben, Netzwerk und Wirkung.
**Gehälter, Mittelabrufe und das Finanzcontrolling sind nicht enthalten**; sie liegen beim Finanzteam.
Rechnungen werden trotzdem als PDF abgelegt, zugeordnet und an das Finanzteam übergeben.

## Module

| Bereich | Inhalt |
|---|---|
| Projektcockpit | Kennzahlen, Diagramme „Offene Fristen je Monat“ und „Offene Aufgaben nach Fälligkeit“, Tagesziel/Serie, Meilensteine, Trophäen; Fenster frei anordnen |
| Aufgaben & To-Dos | Eingang, Zuordnung zu Use Cases, Vergaben, Rechnungen, Partnern, Meilensteinen; wiederkehrende Aufgaben; Gamification |
| Fristen & Termine | Vergaben, Use Cases, Aufgaben, Meilensteine (ohne ZA- und Kassenschlussfristen) |
| Projektsteuerung | Meilensteinplan (Gantt) und Sachbericht; Abschnitt „Finanzielle Umsetzung“ als Platzhalter für das Finanzteam |
| Rechnungsablage | PDF ablegen (mehrere per Drag & Drop), Datum/Nummer/Absender aus dem Dateinamen, Zuordnung, Notiz, Übergabe, Excel-Übergabeliste; Zähler in der Navigation für Rechnungen ohne Zuordnung oder seit über 14 Tagen nicht übergeben |
| Vergaben, Use Cases, Wirkung, Partner, Startups & Netzwerk | wie in der Vollversion |
| Berichte & Exporte | Gremienbericht (Projektstand, ohne Finanzkennzahlen), Sachbericht, Excel-Exporte |
| Revisions-Änderungslog, Systemeinstellungen | GoBD-Hash-Kette, Server-Abgleich, Sicherungen |

Entfernt gegenüber der Vollversion: Budget, Personalkosten, Mittelabrufe/ZA, Liquidität, TVöD-Rechner,
Förderrecht & Prüfung, KI-PDF- und Excel-Importer.

## Gestaltung

Markenbild Zukunftsstoff: Petrol als Fläche, Signalgelb als sparsamer Akzent, Fraunces für Überschriften und große Kennzahlen,
Instrument Sans für Text. Das Sechseck der Transformations-Karte kehrt als feine Textur in Seitenleiste und Lagebild wieder
(`.hex-textur` in `src/index.css`). Das Cockpit öffnet mit dem **Lagebild** (`src/components/ui/Lagebild.tsx`):
Datum und Kalenderwoche, Handlungsbedarf als anklickbare Punkte und die Projektuhr über die Laufzeit 04/2025–03/2029
mit Meilensteinen (`src/lagebild.ts`, getestet). Kennzahl-Kacheln zeigen ihren Status mit Balken **und** Symbol, nie nur über die Farbe.

## Wiederkehrende Aufgaben

In der Detailansicht einer Aufgabe: Wiederholung wöchentlich, alle 2 Wochen, monatlich, quartalsweise oder jährlich.
Beim Erledigen entsteht die nächste Aufgabe (gleiche Zuordnungen, Kategorien, Priorität), Frist um einen Rhythmus verschoben
und immer in der Zukunft; Monatsschritte bleiben am Monatsende (31.01. → 28.02.). Wiederöffnen und erneutes Erledigen
erzeugt keine zweite Folgeaufgabe. Logik: `src/wiederholung.ts` (getestet).

## Cockpit anordnen

„Anordnen“ öffnet den Bearbeitungsmodus. Fenster lassen sich ziehen oder mit den Pfeilen verschieben
(← → eine Position, ↑ ↓ eine Zeile). Das Raster ist zweispaltig und füllt sich Zeile für Zeile von links nach rechts;
ein halbes Fenster ohne Partner wird auf volle Breite gezogen. Diagramme und Listen lassen sich auf volle Breite stellen.
Die Anordnung liegt im Browser (`midlight_cockpit_layout`), „Standard wiederherstellen“ setzt sie zurück, Esc beendet den Modus.
Logik: `src/cockpitLayout.ts` (getestet), Darstellung: `src/components/ui/CockpitRaster.tsx`.

## Diagramme

`src/diagramme.ts` bereitet die Daten auf (getestet), `src/components/ui/SaeulenDiagramm.tsx` zeichnet gestapelte Säulen als SVG:
Tooltip bei Maus und Tastaturfokus, Legende, Tabellenansicht, Klick/Enter öffnet die zugehörige Liste.
Farben folgen der Kategorie (Fristen-Filter färbt nicht um) und sind auf Farbfehlsichtigkeit geprüft.
Diagramme: Cockpit (Fristen je Monat, Aufgaben nach Fälligkeit), Fristen & Termine, Rechnungsablage (Rechnungen je Monat).

## Rechnungsablage

- PDFs liegen im Browser (IndexedDB `midlight_belege`), Schlüssel ist der SHA-256 des Inhalts. Doppelte PDFs werden erkannt.
- Läuft der Server, wird zusätzlich eine Kopie unter `data/belege/<sha256>.pdf` gespeichert (`PUT/GET /api/belege/:hash`).
  Beim Löschen einer Rechnung bleibt die Server-Kopie als Revisionsstand erhalten.
- Förderfähigkeit, Kostenkategorie und Abrechnung pflegt das Finanzteam. Die Ablage setzt nur Status und Übergabedatum.

## Daten

Getrennt von der Vollversion: Schlüssel `midlight_*` im Browser, Server-Datei `data/midlight_db.json`, Port 3001.
Beide Versionen können parallel auf demselben Rechner laufen.

## Starten

Voraussetzung: Node.js.

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:3001
npm run build      # Produktions-Build + MiD-PCT_Light_OFFLINE.html
npm start          # Produktionsserver (nach dem Build)
npm test           # Unit-Tests (Vitest)
```

`MiD-PCT_Light_OFFLINE.html` funktioniert ohne Server per Doppelklick; PDFs liegen dann nur im Browser.
