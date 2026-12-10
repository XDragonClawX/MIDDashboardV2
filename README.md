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

## Use-Case-Detailseite und 3D-Anlagen

**Öffnen und Schließen.** Ein Klick auf eine Use-Case-Kachel (oder Enter auf der fokussierten Kachel, ein Sprung aus
Cockpit oder Tech-Tree) öffnet die Detailseite im Vollbild. Der Knopf „Steckbrief“ auf der Kachel öffnet sie direkt am Steckbrief.
Den Hintergrund füllt eine 3D-Anlage, die zum Use Case passt; beim Scrollen fährt die Kamera durch die Anlage, die Abschnitte
Problemstellung, Lösungsansatz, Partner, Stand & nächste Schritte und Standort-Mehrwert laufen als Textkarten darüber (leere Felder
entfallen). Darunter folgt der Arbeitsbereich mit To-dos, Rechnungen, Links, Notizen und dem 6-Felder-Steckbrief.
Die feste Leiste oben hat „Zurück“, „Bearbeiten“ und ⋯ (Steckbrief kopieren, Als Markdown exportieren, Löschen).
Esc oder „Zurück“ schließen die Seite, der Fokus kehrt zur auslösenden Kachel zurück. Ist ein Modal oder die Suche (Strg+K) offen,
schließt Esc nur dieses – liegen mehrere übereinander (Suche über dem Formular), jeweils nur die oberste Ebene. Drucken gibt die ganze Detailseite aus (Titel, Textkarten, Arbeitsbereich), ohne Szene, Leiste und Glas-Effekte.

**Die acht Anlagen und ihre Zuordnung** (`src/usecase3d/anlagen.ts`, getestet). Die Zuordnung prüft Stichworte in Titel und Thema
in dieser Reihenfolge, der erste Treffer gilt (auch als Wortteil, Groß-/Kleinschreibung egal):

| Anlage | Stichworte | Seed-Use-Cases |
|---|---|---|
| Recycling-Reaktor | Recycling | Chemisches Recycling |
| Wasserstoff-Kessel | Wasserstoff, H2, H₂ | Wasserstoffbasierte Prozesswärme |
| Wärmespeicher | Abwärme, Wärmespeicher, Hochtemperatur, Prozesswärme | Abwärmespeicherung, Zirkuläre Abwärmenutzung |
| Batteriespeicher | Batterie, Peak-Shaving, Stromnetz | Starke Netze – Peak-Shaving |
| Beschichtungsanlage | Beschichtung, Barriere | beide Barrierebeschichtungen |
| Roboterzelle an Großwalze | Roboter, Robotik, Walzenbearbeitung, Automation | Autonome KI-Fertigungsautomation |
| Webmaschine mit Inspektion | Inspektion, Qualitätsprüfung, Qualitätsüberwachung, Gewebe, Vlies | Gewebeinspektion, Filtrationsvliese |
| Papiermaschine | – (Rückfall) | KI-basierter Chatbot |

Ohne Stichwort entscheidet die Branche: Papier → Papiermaschine, Textil → Webmaschine, Chemie → Recycling-Reaktor,
Energie → Batteriespeicher, sonst Papiermaschine. Nennt der Use Case KI (eigenes Wort wie „KI-gestützt“, „künstliche Intelligenz“,
„Chatbot“, „Computer Vision“), schwebt zusätzlich eine leuchtende Glasscheibe über der Anlage.

**Auswahl im Formular.** Im Formular „Neuer Use Case“/„Bearbeiten“ wählt das Feld „Anlage“ eine der acht Anlagen fest.
„Automatisch (…)“ zeigt live die Anlage, die sich aus Titel, Thema und Branche ergibt, und speichert kein Feld `anlage`.
Bei offener Detailseite wechselt nach dem Speichern nur die Szene, die Seite bleibt offen. `anlage` wird nicht mit Obsidian abgeglichen.

**Sparmodus.** Unter 768 px Breite oder bei Touch-Bedienung (`pointer: coarse`) rendert die Szene mit höchstens 1,5-facher
Pixeldichte und ohne Schattenkarte (nur weicher Bodenschatten); die Textkarten stehen einspaltig über die volle Breite.
Sonst gelten höchstens 2-fache Pixeldichte und eine Schattenkarte von 1024². Gezeichnet wird nur bei offener Seite und sichtbarem Tab;
füllt der Arbeitsbereich den Bildschirm oder liegt ein Modal (Bearbeiten, Suche) über der Seite, steht die Szene nach einem Bild still.

**Reduzierte Bewegung.** Bei `prefers-reduced-motion: reduce` steht die Anlage still in der ersten Kameraposition, es gibt weder
Leerlauf-Animation noch Kamerafahrt; die Texte scrollen normal darüber.

**Ersatzbild.** Lässt sich kein WebGL-Kontext anlegen oder geht er verloren, zeigt die Seite statt der Szene eine ruhige Fläche mit
Symbol und Namen der Anlage. Alles andere funktioniert unverändert; in der Konsole erscheint nur einmal die Warnung
„3D-Ansicht nicht verfügbar – zeige Ersatzbild“.

**Grenzen.**
- Die Szenen sind dekorativ (`aria-hidden`) und nicht bedienbar: keine klickbaren Maschinenteile, keine Kamera-Steuerung mit der Maus.
- Die Anlagen sind stilisierte Modelle aus Grundformen (three.js, `src/usecase3d/szenen/`), keine maßstäblichen Abbilder.
- three.js liegt im Haupt-Bundle (keine Nachlade-Dateien), damit die Offline-HTML ohne Netz funktioniert; das Bundle ist dadurch
  rund 0,6 MB größer.
- Flüssigkeit (≈ 60 fps) und Aufbau unter 300 ms sind Ziele für echte Hardware. Die automatischen Prüfungen laufen mit
  Software-Rendering (SwiftShader) und messen dort nur, dass der Aufbau unter 1,5 s bleibt und die Schleife bei verstecktem Tab steht.
- Die Browser-Zurück-Taste schließt die Seite nicht (kein Router).

## Obsidian-Abgleich

Das Dashboard legt seine Einträge als Markdown-Notizen in einem Obsidian-Vault ab und liest dort gemachte Änderungen
wieder ein. Es gibt keinen Hintergrunddienst: zwei Buttons in der Kopfleiste, „Aus Obsidian laden“ und
„In Obsidian speichern“, darunter eine Statuszeile. Ein gelbes Badge am Laden-Button zeigt, wie viele Änderungen im Vault warten
(Prüfung beim Start und alle 5 Minuten).

**Einrichtung:** Systemeinstellungen → „Obsidian-Abgleich“ → „Vault-Ordner wählen …“, oder einfach einen der beiden Buttons
klicken. Gewählt wird der Vault-Ordner selbst. Das Dashboard schreibt ausschließlich in den Unterordner `MiD-PCT/` und legt ihn
bei Bedarf an. Die Auswahl wird im Browser gemerkt (IndexedDB `midlight_obsidian`). Die Schreibfreigabe fragt der Browser
gegebenenfalls je Sitzung beim nächsten Klick neu ab. Dort gibt es auch den Schalter „Nach Änderungen automatisch speichern“
(Standard: aus) und „Freigabe aufheben“.

Im Vault entstehen `00 Übersicht.md` (Kennzahlen, eingebettete Ansichten), je ein Ordner für Use Cases, Aufgaben,
Vergaben, Partner, Meilensteine, Ökoprofit und Rechnungen, außerdem `_Ansichten/` (Bases, Obsidian ab 1.9), `_Vorlagen/`,
`_Archiv/` und `_System/abgleich.json`. Das Manifest bitte nicht von Hand ändern. Dateinamen: `<Kürzel>-<Nummer> <Titel>.md`,
z. B. `A-42 Sachbericht Kapitel 3.md`. Der Name wird beim ersten Speichern festgelegt und danach nicht mehr geändert.
Erkannt wird eine Notiz an `mid_uid` im Frontmatter, nicht am Dateinamen; Umbenennen und Verschieben innerhalb von `MiD-PCT/` schadet nicht.

**Drei Bereiche einer Notiz:**

1. **Eigenschaften (Frontmatter):** Ein Teil davon ist in Obsidian änderbar und wird geladen, z. B. bei Aufgaben `titel`,
   `status`, `prioritaet`, `frist`, `kategorien`, `wiederholung`, bei Use Cases `status`, `reifegrad`, `deadline`,
   `erfolgswahrscheinlichkeit`. Werte aus Auswahllisten werden geprüft, ungültige ignoriert und als Hinweis gezeigt.
   Datumsfelder, `kategorien` und `wiederholung` lassen sich durch Leeren löschen.
   `kategorien` werden in Obsidian an Kommas getrennt (`kategorien: Gremien, Bericht` oder als Liste), ein Komma im Namen einer Kategorie geht dort also nicht.
   Die übrigen Dashboard-Eigenschaften überschreibt das Dashboard beim Speichern. Eigene Eigenschaften, eigene `tags` und
   `aliases` bleiben erhalten (frühere Titel bleiben als Alias stehen). Erhalten bleiben die Werte, nicht Kommentare oder Formatierung im Frontmatter.
2. **Vom Dashboard geschriebener Bereich** zwischen `%% mid-pct:anfang … %%` und `%% mid-pct:ende %%`: Steckbrief,
   verlinkte Aufgaben, Verlauf usw. Er wird bei jedem Speichern ersetzt, Änderungen dort gehen verloren.
3. **Notizen** zwischen `%% mid-pct:notizen-anfang %%` und `%% mid-pct:notizen-ende %%`: in beide Richtungen abgeglichen
   (bei Aufgaben die Beschreibung). Alles außerhalb der Markierungen gehört dir. Es wird weder überschrieben noch geladen.

**Laden und Konflikte:** „Aus Obsidian laden“ zeigt immer zuerst eine Vorschau („Status: offen → erledigt“).
Wurde dasselbe Feld in Obsidian und im Dashboard verschieden geändert, steht es unter „Konflikte“ mit der Wahl
Dashboard (vorgewählt) oder Obsidian. Nach dem Übernehmen speichert das Dashboard automatisch, damit beide Seiten
denselben Stand haben. Erledigte wiederkehrende Aufgaben bekommen wie gewohnt ihre Folgeaufgabe. Liegen beim Speichern
noch ungeladene Änderungen im Vault, fragt das Dashboard nach („Erst laden“ / „Trotzdem speichern“). Ändern sich die Daten,
während die Vorschau offen ist, wird neu geplant und die Vorschau erneut gezeigt. Jedes Speichern und Laden steht im
Revisions-Änderungslog (Modul `OBSIDIAN`).

**Neue Aufgaben in Obsidian:** Eine Notiz in `MiD-PCT/Aufgaben/` ohne `mid_uid` gilt als neue Aufgabe, am einfachsten aus
`_Vorlagen/Neue Aufgabe.md` (Kern-Plugin „Vorlagen“). Pflicht ist `titel` (sonst gilt der Dateiname). Optional sind
`status`, `prioritaet`, `frist`, `kategorien`, `wiederholung`, `bezuege` (Wikilinks auf vorhandene Notizen,
z. B. `"[[UC-3 …]]"`) und der Notizen-Bereich. Beim Laden bekommt die Aufgabe eine Nummer, beim anschließenden Speichern
wird die Datei einmalig in `A-<Nummer> <Titel>.md` umbenannt.

**Löschen:** Wird ein Eintrag im Dashboard gelöscht, verschiebt das nächste Speichern seine Notiz nach `MiD-PCT/_Archiv/`
(nach Rückfrage), eigener Text bleibt so erhalten. Wird eine Notiz in Obsidian gelöscht, passiert im Dashboard nichts.
Das nächste Speichern legt sie neu an.

**Verlinken aus eigenen Notizen:** Der übrige Vault bleibt unberührt. Aus Tagesnotizen, Besprechungsprotokollen usw.
lässt sich auf Dashboard-Notizen verlinken, z. B. `[[UC-3 …]]` oder `[[P-12 …]]`. Die Rückverweise zeigt Obsidian an der
Dashboard-Notiz. Weil die Dateinamen fest bleiben, brechen diese Links nicht, wenn sich ein Titel ändert.

**Grenzen:**

- Nur in Chrome oder Edge (File System Access API), auch in der Offline-HTML. Firefox und Safari zeigen statt der Buttons
  den Hinweis „Obsidian-Abgleich geht in Chrome oder Edge“.
- Laden geschieht nie automatisch. Die Automatik speichert 30 Sekunden nach einer Änderung, überschreibt aber nie
  ungeladene Änderungen und archiviert nie. Sie setzt dann das Badge oder pausiert.
- Nur lesend in Obsidian: Rechnungen, Kontakthistorie der Partner, alle Eigenschaften außerhalb der änderbaren.
  `bezuege` bestehender Aufgaben werden nicht geladen.
- Geladen wird nur, was schon einmal gespeichert wurde: Fehlt ein Eintrag im Manifest (z. B. vor dem ersten Speichern),
  wird für ihn nichts übernommen. Leere Texte und leere Pflichtfelder (Status, Priorität, Titel) gelten als „nicht geändert“.
- `00 Übersicht.md` und die Ansichten in `_Ansichten/` werden bei jedem Speichern neu geschrieben. Wer sie anpassen
  möchte, legt eine Kopie außerhalb von `MiD-PCT/` an. `_Vorlagen/Neue Aufgabe.md` wird nur angelegt, wenn sie fehlt.
- Ist `_System/abgleich.json` vorhanden, aber unlesbar, zeigt „Aus Obsidian laden“ einen Hinweis, die Automatik pausiert und
  „In Obsidian speichern“ fragt nach („Abgleichsdatei unlesbar“), weil Speichern dann Änderungen aus Obsidian überschreiben würde.

Logik: `src/obsidian/` (Notiz, Abbildung, Ansichten, Abgleich, Vault; getestet), Bedienung: `src/obsidian/useObsidian.ts`
und `src/components/obsidian/`.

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
