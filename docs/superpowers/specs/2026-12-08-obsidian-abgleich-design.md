# Obsidian-Abgleich für MiD-PCT Light – Konzept

Stand: 08.12.2026 · Version: Light (`claude/light-version`)

## 1. Worum es geht und warum

Die Projektleitung arbeitet mit dem Dashboard und mit einem Obsidian-Vault
(`C:\Users\chris\Documents\Zentrale\Arbeit`). Bisher leben beide getrennt. Ziel:

- **Zwei Buttons im Dashboard:** „In Obsidian speichern“ und „Aus Obsidian laden“.
- **Der Vault bildet das Projekt sinnvoll ab:** Use Cases, Aufgaben, Vergaben, Partner,
  Meilensteine, Ökoprofit-Checkups und Rechnungen als verlinkte Notizen mit Eigenschaften,
  dazu Übersichten (Obsidian Bases).
- **Änderungen in Obsidian fließen zurück:** Status, Fristen, Notizen usw. lassen sich in Obsidian
  pflegen und mit „Laden“ ins Dashboard übernehmen.

Rahmenbedingung: Heute laufen Dashboard und Vault auf demselben Windows-Rechner. **Das Dashboard
zieht später auf einen Server um, der Vault bleibt lokal.** Der Abgleich darf deshalb nicht vom
Dashboard-Server abhängen.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
1. Ein Klick schreibt den aktuellen Dashboard-Stand als Markdown in den Vault.
2. Ein Klick liest Änderungen aus dem Vault, zeigt eine Vorschau und übernimmt sie erst nach Bestätigung.
3. Konflikte (auf beiden Seiten geändert) werden erkannt und einzeln entschieden.
4. Eigener Text in den Notizen bleibt beim Speichern unangetastet.
5. Optional: automatisches Speichern nach Änderungen und Hinweis, wenn im Vault Änderungen warten.
6. Der erste Speichervorgang legt die komplette Struktur an (Ordner, Übersicht, Ansichten, Vorlage) –
   der Vault muss nicht von Hand vorbereitet werden.

**Nicht-Ziele (v1)**
- Kein Echtzeit-Abgleich in beide Richtungen, kein eigenes Obsidian-Plugin.
- Kein Löschen von Dashboard-Daten über Obsidian.
- Keine Bearbeitung von Rechnungen, Beträgen, Bezügen bestehender Einträge oder Prüfprotokoll in Obsidian.
- Keine PDF-Kopien im Vault.
- Keine Unterstützung für Firefox/Safari (dort sind die Buttons gesperrt, mit Erklärung).
- Nur Light-Version; die Vollversion folgt bei Bedarf.

**Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)**
- Datenverlust in irgendeine Richtung – weder Dashboard-Einträge noch eigener Text im Vault.
- Das Dashboard schreibt außerhalb seines Ordners `MiD-PCT/` in den Vault.
- Ein Import überschreibt still, ohne Vorschau und ohne Protokolleintrag.
- Lücken in der GoBD-Hashkette des Prüfprotokolls.

## 3. Betrachtete Wege

| Weg | Kurzbeschreibung | Abwägung |
|---|---|---|
| **A – Ordnerfreigabe im Browser** (gewählt) | File System Access API (`showDirectoryPicker`); der Browser liest und schreibt die Markdown-Dateien direkt im Vault. | Keine Zusatzsoftware, übersteht den Server-Umzug, Automatik möglich. Nur Chrome/Edge. |
| B – Obsidian-Plugin „Local REST API“ | Dashboard schickt Daten an eine lokale Obsidian-Schnittstelle. | Alle Browser, aber Plugin, API-Schlüssel, Zertifikatsärger, Obsidian muss offen sein. |
| C – ZIP herunter-/hochladen | Export als ZIP, Import aus ZIP. | Überall lauffähig, aber Handarbeit, kein automatischer Abgleich. |

Verworfen: serverseitiger Zugriff auf den Vault (bricht beim Umzug), eigenes Obsidian-Plugin
(Buttons lägen in Obsidian, Server bräuchte Anmeldung).

**Entscheidung der Projektleitung: Weg A.**

## 4. Bedienung

### 4.1 Buttons und Status

Die zwei Buttons stehen in der Kopfleiste rechts (überall erreichbar) – *Entscheidung des Entwicklers,
korrigierbar*:

```
┌──────────────────────────────────────────────────────────────────────┐
│ MiD-PCT Light / Projektcockpit            [⭳ Laden ²] [⭱ Speichern] │
│                                          Obsidian · gespeichert 14:32 │
└──────────────────────────────────────────────────────────────────────┘
```

- Kleines Badge am Laden-Button, wenn im Vault Änderungen warten (Prüfung beim Start und alle 5 Minuten,
  solange die Freigabe besteht).
- Statuszeile: „gespeichert 14:32“, „Freigabe nötig“, „nicht eingerichtet“, „Browser wird nicht unterstützt“.

### 4.2 Einrichtung (Systemeinstellungen → Abschnitt „Obsidian-Abgleich“)

- „Vault-Ordner wählen …“ → Ordnerauswahl. Gewählt wird der **Vault-Ordner** (z. B. `Arbeit`);
  das Dashboard arbeitet ausschließlich im Unterordner `MiD-PCT/` (legt ihn an, falls nötig).
- Anzeige des gewählten Ordnernamens, Zeitpunkt des letzten Speicherns/Ladens.
- Schalter „Nach Änderungen automatisch speichern“ (Standard: aus).
- „Freigabe aufheben“.
- Der Ordner-Handle wird in IndexedDB gespeichert (`midlight_obsidian`), damit die Auswahl nur einmal nötig ist.
  Die Schreibberechtigung fragt der Browser je Sitzung ggf. neu ab; das geschieht beim Button-Klick
  (Nutzergeste, `requestPermission({ mode: 'readwrite' })`).
- Erster Klick auf einen Button ohne Einrichtung öffnet direkt die Ordnerauswahl.

### 4.3 „In Obsidian speichern“

1. Vault einlesen (nur `MiD-PCT/`), Manifest lesen.
2. Prüfen, ob im Vault noch nicht geladene Änderungen liegen (siehe 6.2). Falls ja: Dialog
   „In Obsidian wurden N Einträge geändert, die noch nicht im Dashboard sind.“
   → **Erst laden** (Standard) · **Trotzdem speichern** (überschreibt diese Änderungen) · Abbrechen.
3. Dateien schreiben – nur solche, deren Inhalt sich tatsächlich ändert (keine unnötigen Änderungszeitpunkte).
4. Manifest aktualisieren, Protokolleintrag, Meldung „37 Notizen aktualisiert, 2 neu, 1 archiviert“.

### 4.4 „Aus Obsidian laden“

1. Vault einlesen, Manifest lesen, mit Dashboard-Stand vergleichen (siehe 6).
2. **Vorschau-Dialog**, gruppiert nach Kategorie:
   ```
   Aus Obsidian laden – 5 Änderungen
   Aufgaben
     ✎ A-42 „Sachbericht Kapitel 3“   Status: offen → erledigt · Frist: 12.12. → 15.12.
     ＋ Neue Aufgabe „Pressetermin Papierfabrik“ (aus Aufgaben/Pressetermin.md)
   Use Cases
     ✎ UC-3 „Kreislauf-Fasern“         Reifegrad: Konzept → Prototyp
   Konflikte
     ⚠ V-7 „Messtechnik“  Status – Dashboard: Prüfung · Obsidian: Zuschlag   (•) Dashboard ( ) Obsidian
   Hinweise
     ⓘ UC-5: Notiz fehlt im Vault – bleibt im Dashboard erhalten
     ⓘ A-51: „prioritaet: dringend“ ist kein gültiger Wert – ignoriert
                                              [Abbrechen] [5 Änderungen übernehmen]
   ```
3. Übernehmen → Dashboard-Daten ändern (normale Setter, damit Server-Sync, Zeitstempel und
   Folgeaufgaben-Logik greifen), Protokoll schreiben, danach automatisch speichern, damit Vault,
   Manifest und Dashboard denselben Stand haben (neue Aufgaben bekommen dabei ihre ID ins Frontmatter).

## 5. Abbildung im Vault

### 5.1 Ordnerstruktur

```
Arbeit/                         ← vom Nutzer gewählter Vault-Ordner
└── MiD-PCT/                    ← einziger Ordner, in den das Dashboard schreibt
    ├── 00 Übersicht.md         ← Startseite: Stand, Kennzahlen, eingebettete Ansichten
    ├── Use Cases/              UC-3 Kreislauf-Fasern.md
    ├── Aufgaben/               A-42 Sachbericht Kapitel 3.md
    ├── Vergaben/               V-7 Messtechnik.md
    ├── Partner/                P-12 Musterfirma GmbH.md   (inkl. Kontakthistorie)
    ├── Meilensteine/           M-4 Zwischenbericht 2026.md
    ├── Ökoprofit/              OP-2 Startup XY.md
    ├── Rechnungen/             R-31 Lieferant 2026-117.md  (nur lesend)
    ├── _Ansichten/             Use Cases.base, Aufgaben.base, Vergaben.base,
    │                           Partner.base, Fristen.base, Rechnungen.base
    ├── _Vorlagen/              Neue Aufgabe.md
    ├── _Archiv/                im Dashboard gelöschte Einträge
    └── _System/abgleich.json   Manifest (nicht von Hand ändern)
```

- **Dateiname:** `<Kürzel>-<id> <Titel>`, Titel bereinigt (Windows-verbotene Zeichen `<>:"/\|?*`
  und für Wikilinks problematische `#^[]|` entfernt, max. 80 Zeichen).
- Der Dateiname wird beim ersten Export festgelegt und **danach nicht mehr geändert**, damit Links aus
  anderen Notizen des Vaults nicht brechen. Ändert sich der Titel, steht der neue Titel in `titel`
  und `aliases`. *Entscheidung des Entwicklers.*
- **Identität** ergibt sich nie aus dem Dateinamen und nicht aus der Nummer, sondern aus `mid_uid` im
  Frontmatter. Umbenennen oder Verschieben innerhalb von `MiD-PCT/` in Obsidian ist deshalb unschädlich.
- **Warum eine eigene Kennung:** Die numerischen IDs des Dashboards sind nicht stabil. Neue Einträge bekommen
  `max(id)+1` (eine gelöschte höchste ID wird wiederverwendet), und `sanitizeAndDeduplicate` vergibt bei Dubletten
  neue IDs. Jeder abgeglichene Eintrag (Use Case, Aufgabe, Vergabe, Partner, Meilenstein, Ökoprofit, Rechnung)
  bekommt deshalb ein Feld `uid` (UUID, `crypto.randomUUID()`), das nie neu vergeben wird:
  - beim Anlegen über einen zentralen Helfer in allen Anlege-Funktionen,
  - für Bestandsdaten einmalig beim Laden (Migration, wie bei `migriereUcTodos`),
  - teilen sich zwei Einträge eine `uid` (z. B. kopierter Snapshot), behält der erste sie, der zweite bekommt eine neue.
  - Die Nummer (`mid_id`, Kürzel im Dateinamen) bleibt zur Lesbarkeit erhalten, ist aber nur Anzeige.
  *Entscheidung des Entwicklers.*

### 5.2 Aufbau einer Notiz

Drei Zonen:

```markdown
---
mid_typ: usecase
mid_uid: 6f1c2e0a-…
mid_id: 3
titel: Kreislauf-Fasern
aliases: [Kreislauf-Fasern]
status: aktiv
reifegrad: Prototyp
deadline: 2027-03-31
unternehmen: "[[P-12 Musterfirma GmbH]]"
startup: "[[P-15 FaserTech]]"
branche: Papier
batch: Batch 2
erfolgswahrscheinlichkeit: 60
politische_relevanz: 4
aktualisiert: 2026-12-08T14:32:00Z
tags: [mid-pct/usecase]
---
%% mid-pct:anfang – Dieser Bereich wird vom Dashboard geschrieben. Änderungen hier gehen verloren. %%
## Steckbrief
**Problemstellung:** …
**Lösungsansatz:** …

## Aufgaben
- [ ] [[A-42 Sachbericht Kapitel 3]] · fällig 12.12.2026 · hoch
- [x] [[A-38 Kick-off]] · erledigt 02.11.2026

## Wirkung
CO₂ 120 t/a · Ressourcen 300 t/a · 4 Arbeitsplätze · 250.000 € Folgeinvestition (Quelle: …)

## Verlauf
- 03.11.2026 · Meeting · …
%% mid-pct:ende %%

## Notizen
%% mid-pct:notizen-anfang %%
Dieser Text wird mit dem Feld „Notizen“ im Dashboard abgeglichen.
%% mid-pct:notizen-ende %%

Alles außerhalb der markierten Bereiche gehört dir und wird weder überschrieben noch ins Dashboard geladen.
```

- **Frontmatter:** Eigenschaften für Bases und Suche. Ein Teil ist in Obsidian änderbar (5.3),
  der Rest wird beim Speichern überschrieben.
- **Generierter Bereich** (`mid-pct:anfang` … `mid-pct:ende`): nur lesend, wird bei jedem Speichern ersetzt.
- **Notizen-Bereich** (`mid-pct:notizen-anfang` … `-ende`): in beide Richtungen abgeglichen.
- **Freier Text:** alles andere; bleibt erhalten, wird nie geladen.
- Fehlen die Markierungen (z. B. vom Nutzer gelöscht), wird der Bereich beim Speichern am Ende neu
  angefügt, vorhandener Text bleibt stehen; beim Laden gilt das Feld dann als „nicht geändert“.
- Obsidian-Kommentare `%% … %%` sind in der Lesansicht unsichtbar.

### 5.3 Kategorien im Einzelnen

Legende: **✎** in Obsidian änderbar und wird geladen · alles andere nur lesend.

| Kategorie | Kürzel / Ordner | Frontmatter (✎ = änderbar) | Generierter Bereich | Notizen-Bereich ↔ Feld |
|---|---|---|---|---|
| Use Case | UC / `Use Cases` | ✎ status, ✎ reifegrad, ✎ deadline, ✎ erfolgswahrscheinlichkeit; unternehmen, startup, branche, batch, politische_relevanz, ansprechpartner | Steckbrief (Problem, Lösung, nächste Schritte, Standortmehrwert), Aufgaben (verlinkt), Vergaben, Rechnungen, Wirkungskennzahlen, Verlauf (UC-Notizen) | `notizen` |
| Aufgabe | A / `Aufgaben` | ✎ titel, ✎ status, ✎ prioritaet, ✎ frist, ✎ kategorien, ✎ wiederholung; bezuege (Wikilinks), erledigt_am, quelle | Bezüge als Links, Folgeaufgabe | `description` |
| Vergabe | V / `Vergaben` | ✎ status, ✎ abgabefrist; vergabeart, auftragnehmer, auftragswert, zuschlag, vertragsende, use_case | Termine, verknüpfte Aufgaben/Rechnungen | `notizen` |
| Partner | P / `Partner` | ✎ status; typ, branche, ort, ansprechpartner, web, bewertung | Steckbrief, Use Cases, **Kontakthistorie** (Datum, Art, Notiz, nächster Schritt, fällig) | `notizen` |
| Meilenstein | M / `Meilensteine` | ✎ datum, ✎ erledigt; budget | Verknüpfte Aufgaben/Rechnungen | – |
| Ökoprofit | OP / `Ökoprofit` | ✎ status; berater, branche, termin_1–3, pitch, kooperation (Link), use_case (Link) | Fortschritt (Protokolle, Abschläge), Empfehlungen | `notizen` |
| Rechnung | R / `Rechnungen` | nur lesend: rechnungssteller, nummer, datum, brutto, status, uebergeben_am, bezuege | Leistung, Bezüge, Hinweis auf PDF im Dashboard | – |

- Werte mit festen Auswahllisten (Status, Reifegrad, Priorität, Rhythmus) werden beim Laden gegen die
  Liste geprüft; ungültige Werte werden ignoriert und in der Vorschau als Hinweis gezeigt.
- Datumswerte als `YYYY-MM-DD` (von Obsidian als Datums-Eigenschaft erkannt).
- `unternehmen`/`startup` sind im Dashboard Freitext. Passt der Text genau zu einem Partnernamen,
  wird ein Wikilink geschrieben, sonst Klartext. Beim Laden sind diese Felder nicht änderbar.
- Fristen und Termine sind im Dashboard abgeleitet; im Vault ergibt die Ansicht `Fristen.base` sie aus
  den Datumseigenschaften (frist, deadline, abgabefrist, datum) aller Notizen.
- **Kontakte** stehen in v1 nur als Tabelle in der Partner-Notiz (nicht änderbar). *Entscheidung des
  Entwicklers, um die Zahl kleiner Notizen gering zu halten.*

### 5.4 Neue Aufgaben in Obsidian

- Eine Notiz im Ordner `MiD-PCT/Aufgaben/` **ohne** `mid_uid` gilt als neue Aufgabe.
  Pflicht: `titel` (sonst Dateiname). Optional: status, prioritaet, frist, kategorien, wiederholung,
  bezuege (Wikilinks auf vorhandene Notizen, z. B. `"[[UC-3 Kreislauf-Fasern]]"`), Notizen-Bereich → `description`.
- Die Vorlage `_Vorlagen/Neue Aufgabe.md` enthält das passende Frontmatter (für das Kern-Plugin „Vorlagen“).
- Beim Laden bekommt die Aufgabe eine neue ID; beim anschließenden Speichern wird die Datei auf
  `A-<id> <Titel>.md` umbenannt und `mid_uid`/`mid_id` eingetragen (einmalig; danach gilt 5.1).
- Bezüge, die sich nicht auflösen lassen, werden ignoriert und als Hinweis gezeigt.
- Bei bestehenden Aufgaben werden Änderungen an `bezuege` in v1 ignoriert (Dashboard führend).

### 5.5 Löschen

- **Im Dashboard gelöscht** → beim nächsten Speichern wird die Notiz nach `MiD-PCT/_Archiv/` verschoben,
  freier Text bleibt so erhalten. Links aus anderen Notizen zeigen dann ins Archiv
  (bzw. sind gebrochen, falls Obsidian nicht mitzieht – vertretbar).
- **In Obsidian gelöscht** → im Dashboard passiert nichts; Hinweis in der Vorschau. Beim nächsten
  Speichern wird die Notiz neu angelegt.

### 5.6 Übersicht und Ansichten

- `00 Übersicht.md`: Stand des letzten Abgleichs, Kennzahlen (offene Aufgaben, überfällige Fristen,
  Use Cases je Reifegrad), Links auf die Ordner, eingebettete Ansichten (`![[Aufgaben.base#Offen]]`).
- Bases (benötigen Obsidian ≥ 1.9):
  - `Use Cases.base`: Tabelle; Karten gruppiert nach Reifegrad; Filter „kritisch“.
  - `Aufgaben.base`: „Offen“ (nach Frist sortiert), „Überfällig“ (frist < heute, nicht erledigt), „Nach Kategorie“.
  - `Vergaben.base`: nach Status gruppiert, mit Abgabefrist.
  - `Partner.base`: nach Typ und Status.
  - `Fristen.base`: alle Notizen mit Datumseigenschaft in den nächsten 60 Tagen.
  - `Rechnungen.base`: nicht übergeben / seit über 14 Tagen offen.
- Ansichten und Übersicht werden bei jedem Speichern neu geschrieben. Wer sie anpassen will, kopiert sie
  aus `MiD-PCT/` heraus. *Entscheidung des Entwicklers.*

### 5.7 Einbindung in den übrigen Vault

Der Rest des Vaults bleibt unverändert. Aus beliebigen eigenen Notizen (z. B. Tagesnotizen, Besprechungen)
lässt sich auf `[[UC-3 …]]` oder `[[P-12 …]]` verlinken; die Rückverweise erscheinen in Obsidian an der
Dashboard-Notiz. Die README beschreibt das kurz.

## 6. Abgleich und Konflikte

### 6.1 Manifest `_System/abgleich.json`

```json
{
  "version": 1,
  "gespeichertAm": "2026-12-08T14:32:00Z",
  "eintraege": {
    "6f1c2e0a-…": { "typ": "usecase", "pfad": "Use Cases/UC-3 Kreislauf-Fasern.md", "basis": { "status": "aktiv", "reifegrad": "Prototyp", "deadline": "2027-03-31", "erfolgswahrscheinlichkeit": 60, "notizen": "…" } }
  }
}
```

`basis` = Stand der **änderbaren** Felder beim letzten Speichern bzw. Laden. Das Manifest liegt im Vault,
damit der Abgleich unabhängig davon funktioniert, von welchem Browser oder Server aus das Dashboard läuft.

### 6.2 Vergleich je änderbarem Feld

| Vault ≟ Basis | Dashboard ≟ Basis | Ergebnis beim Laden |
|---|---|---|
| gleich | egal | nichts |
| geändert | gleich | Obsidian-Wert übernehmen |
| geändert | geändert, gleicher Wert | nichts |
| geändert | geändert, anderer Wert | **Konflikt**: Auswahl in der Vorschau, Standard Dashboard |

- Beim Speichern gilt: Felder mit „Vault ≠ Basis“ sind *noch nicht geladene Änderungen* → Dialog aus 4.3.
- Fehlt das Manifest oder ein Eintrag (erster Abgleich, gelöschte Datei): kein Laden für diesen Eintrag,
  nur Speichern. *Entscheidung des Entwicklers: lieber nichts übernehmen als falsch übernehmen.*
- Vergleich von Texten nach Normalisierung (Zeilenenden, Leerzeichen am Ende).
- **Geleerte Werte** (Entscheidung der Projektleitung, Variante c):
  - Datumsfelder (`frist`, `deadline`, `abgabefrist`), `kategorien` und `wiederholung`: Leeren oder Entfernen der
    Eigenschaft gilt als Änderung und leert das Feld im Dashboard. Die Vorschau hebt das als „wird geleert“ hervor.
  - Texte (Notizen-Bereich, `titel`) sowie Pflicht-Auswahlfelder (status, reifegrad, prioritaet) und
    `erfolgswahrscheinlichkeit`: Leer oder entfernt gilt als „keine Änderung“; das Feld im Dashboard bleibt.
    Hinweis in der Vorschau, damit es nicht unbemerkt bleibt.
  - `datum` eines Meilensteins ist Pflicht und lässt sich nicht leeren (wie Texte behandelt).

### 6.3 Protokoll (GoBD)

- Speichern: `writeLog('OBSIDIAN', 'EXPORT', 'N Notizen geschrieben …')`.
- Laden: je geändertem Eintrag `writeLog('OBSIDIAN', 'IMPORT', …, { entityType, entityId, beforeJson, afterJson })`,
  plus Sammeleintrag. Neue Aufgaben: `CREATE`-Eintrag mit Quelle „Obsidian“.
- Aufgaben aus Obsidian bekommen `quelle: 'obsidian:<pfad>'` (nur bei neu angelegten).

### 6.4 Automatik

- Schalter „automatisch speichern“: 30 Sekunden nach der letzten Datenänderung, nur wenn die Berechtigung
  ohne Nachfrage vorliegt (`queryPermission` = `granted`); sonst Status „Freigabe nötig“.
  Wenn im Vault ungeladene Änderungen liegen, speichert die Automatik **nicht**, sondern setzt das Badge.
- Prüfung auf Änderungen im Vault beim Start und alle 5 Minuten (nur lesend) → Badge am Laden-Button.
- Laden geschieht nie automatisch (immer mit Vorschau).

## 7. Technik

- **Module (rein, testbar)** unter `src/obsidian/`:
  - `notiz.ts` – Frontmatter lesen/schreiben, Zonen zerlegen und zusammensetzen.
  - `abbildung.ts` – je Kategorie: Eintrag → Notiz (Frontmatter + generierter Bereich), Notiz → änderbare Felder,
    Validierung der Werte, Dateinamen.
  - `abgleich.ts` – aus Dashboard-Stand, Vault-Inhalt und Manifest einen Speicher-Plan
    (schreiben/neu/archivieren/ungeladene Änderungen) bzw. Lade-Plan (Änderungen, Neue, Konflikte, Hinweise) berechnen.
  - `ansichten.ts` – Übersicht, `.base`-Dateien, Vorlage.
  - `vault.ts` – dünne Schicht über die File System Access API (Ordner lesen, Datei lesen/schreiben/verschieben,
    Handle in IndexedDB) hinter einer Schnittstelle, damit Tests einen Speicher im Arbeitsspeicher nutzen.
- **UI:** Buttons + Status in der Kopfleiste (`App.tsx`), Vorschau-Dialog als eigene Komponente,
  Abschnitt in `SettingsPage.tsx`.
- **YAML:** Bibliothek `yaml` (eemeli) statt Eigenbau, weil von Hand bearbeitetes Frontmatter robust geparst
  werden muss. *Entscheidung des Entwicklers.*
- Dateien UTF-8, Zeilenende LF.
- Übernahme beim Laden über die vorhandenen Setter (`setTasksGestempelt`, `setUsecases`, `updatePm` …),
  damit Zeitstempel, Folgeaufgaben, Server-Sync und Protokoll wie bei Bedienung im Dashboard laufen.
- **Browserprüfung:** `'showDirectoryPicker' in window` und `isSecureContext`. Sonst Buttons gesperrt mit
  Hinweis „Obsidian-Abgleich geht in Chrome oder Edge“. Server (http://localhost, später https) ist sicherer Kontext.
- **Offline-HTML (`file://`):** Annahme, dass die API dort verfügbar ist; im Test prüfen. Falls nicht, Buttons
  dort gesperrt mit Hinweis.
- Der Dashboard-Server braucht keine Änderung (das neue Feld `uid` reist im normalen Zustand mit).
- `_Archiv/` und `_System/` werden bei der Identitätssuche nicht berücksichtigt; vom Nutzer ergänzte
  Frontmatter-Eigenschaften und Tags bleiben beim Speichern erhalten.
- **Bekanntes Altproblem:** Beim Start werden Seed-Use-Cases und -Partner anhand des Namens wieder ergänzt;
  `deletedUcs` wird dabei nicht beachtet. Ein gelöschter Seed-Eintrag kehrt so zurück und würde wieder
  exportiert. Das wird vor oder mit dem Abgleich behoben.

## 8. Tests

- Vitest: Hin- und Rückweg je Kategorie (Eintrag → Notiz → Felder = Ausgangswerte), Zonen-Erhalt von freiem
  Text, fehlende Markierungen, ungültige Werte, Dateinamen-Bereinigung, alle Zeilen der Tabelle 6.2,
  neue Aufgabe mit Bezügen, Archivierung, Manifest fehlt.
- Playwright: `showDirectoryPicker` per Skript durch das Origin Private File System ersetzen
  (`navigator.storage.getDirectory()` liefert einen Ordner-Handle mit derselben API). Damit:
  Speichern → Dateien prüfen → Datei ändern → Badge → Laden → Vorschau → Übernehmen → Dashboard-Werte und
  Protokoll prüfen; Konflikt-Fall; Dialog „ungeladene Änderungen“ beim Speichern.
- Manuell beim Nutzer: einmal mit dem echten Vault in Chrome/Edge und Obsidian (Bases sichtbar, Links klickbar).

## 9. Dem Entwickler überlassen

- Genaues Aussehen von Buttons, Status und Vorschau-Dialog im bestehenden Gestaltungssystem.
- Reihenfolge und Formatierung der Abschnitte im generierten Bereich.
- Exakte Bases-Formeln und Spalten.
- Fehlertexte, Umgang mit gesperrten Dateien (Datei in Obsidian gerade gespeichert → einmal erneut versuchen).
