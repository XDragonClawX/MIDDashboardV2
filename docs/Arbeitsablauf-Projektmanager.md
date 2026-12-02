# Arbeitsablauf für Projektmanager – MiD-PCT / Zukunftsstoff

Abgeleitet aus einer Analyse des Dashboards (Code-Stand: Branch `claude/vigilant-wright-o46xmw`, Basis Commit `cd69257`).
Aussagen ohne Kennzeichnung sind im Code belegt. **[Annahme]** markiert Schlussfolgerungen, die der Code nur nahelegt und die fachlich bestätigt werden sollten.

---

## 1. Was das Dashboard abbildet

| Aspekt | Befund | Quelle |
|---|---|---|
| Projekt | MiD-PCT „Zukunftsstoff“, Träger WIN.DN GmbH Düren | `App.tsx`, `data.ts` |
| Laufzeit | 04/2025 – 03/2029, fünf Förderjahre (2025 ab April, 2029 bis März) | `data.ts` (`AZA_JAHRE`) |
| Planvolumen | 1.545.876,29 € (im Cockpit fest eingetragen, nicht berechnet) | `ExecutiveCockpit.tsx` |
| Finanzierung | 90 % BAFA (Bund), 7,5 % LHO (Land NRW), 2,5 % Eigenanteil | `ExecutiveCockpit.tsx`, `SettingsPage.tsx` |
| Förderfähige Basis | Personalkosten (AG-Kosten) + 10 % Pauschale | `ExecutiveCockpit.tsx` |
| Arbeitspakete | AP1 Projektmanagement, AP2 Technologietransfer, AP3 Netzwerk, AP4 Öffentlichkeitsarbeit, AP5 Use-Cases | `VergabePage.tsx`, `RechnungsPage.tsx` |
| Kostenarten (AZA-Plan) | F0824 Personal, F0839 Geschäftsbedarf, F0835 Vergabe/Aufträge, F0832 Mieten, F0831 Gegenstände, F0844 Reisen | `data.ts` (`AZA_PLAN`) |
| Geplante Großposten | 12 „Transformations-Booster“ à 37.000 € (4× 2026, 4× 2027, 4× 2028) | `data.ts` |
| Datenhaltung | Nur im Browser (`localStorage`), ein Nutzer, kein Server-Backend für Fachdaten | `utils.ts`, `README_offline.txt` |

### Module

| Gruppe | Modul | Zweck für den PM |
|---|---|---|
| Prozess | Executive Cockpit | Tageseinstieg: Mittelzufluss, Sachkosten-Ausschöpfung, offene Tasks, Drill-down per Klick auf Diagramme |
| Prozess | Budget & AZA-Plan | Plan/Ist je Kostenart und Förderjahr, manuelle Buchungen |
| Prozess | Personalkosten F0824 | Monatliche Lohnbelege je Mitarbeiter/in |
| Prozess | Sachbelege F0835 | Rechnungen mit Kategorie, AP, Förderjahr, Quartal |
| Prozess | Mittelabrufe | BAFA- und LHO-Abrufe, Kassenschluss-Countdown und -Checkliste |
| Prozess | Liquiditätsüberwachung | Monatlicher Zu-/Abfluss, kumulierter Verlauf, Vorfinanzierungsbedarf |
| Netzwerk | Vergabevorgänge | Kanban mit 6 Stufen, BAFA-Freigabe-Warnung |
| Netzwerk | Use-Case-Management | Pilotprojekte, Timeline-Notizen, Rechnungs- und Aufgabenbezug |
| Netzwerk | Partner-Datenbank | Partner, Matchmaking-Matrix Industrie × Lösungsanbieter |
| Netzwerk | Aufgaben & To-Dos | Board/Liste, verknüpfbar mit Use-Case, Vergabe, Rechnung |
| Werkzeuge | Excel/CSV-Importer | 3-Stufen-Assistent (Upload → Mapping → Review & Merge) |
| Werkzeuge | Berichte & Exporte | Quartalsbericht-Synthesizer, Forecast, CSV-Register |
| Werkzeuge | Revisions-Änderungslog | Protokoll aller Änderungen |
| Werkzeuge | Systemeinstellungen | JSON-Snapshot, Backup-Slots, Reset, Regelwerte |

---

## 2. Statusmodelle

| Objekt | Stufen |
|---|---|
| Personal-, Sach-, Mittelabruf-Beleg | `ENTWURF` → `IN_PRUEFUNG` → `EINGEREICHT` → `ARCHIVIERT` |
| Manuelle Buchung | `geplant` → `reserviert` → `gebucht` → `geprüft` → `freigegeben` |
| Vergabe | `Vorbereitung` → `Veröffentlichung` → `Angebotsphase` → `Prüfung` → `Zuschlag` → `abgeschlossen` |
| Use Case | `Pipeline` → `in Prüfung` → `aktiv` (oder `kritisch`) → `abgeschlossen`; Reifegrad: Idee → Konzept → Prototyp → Pilotbetrieb → Produktiv → Skalierung |
| Aufgabe | `offen` → `in_bearbeitung` → `erledigt` (Prio: niedrig / mittel / hoch) |
| Partner | `in Kontakt` → `aktiv` → `Pilot läuft` → `abgeschlossen` (oder `abgelehnt`) |

Das Reporting wertet Belege nach Status aus: **`EINGEREICHT`/`ARCHIVIERT` = Ist**, **`ENTWURF`/`IN_PRUEFUNG` = Entwurf/Prognose** (`ReportingPage.tsx`). Der Status steuert also direkt, was im Quartalsbericht als bestätigt zählt.

## 3. Regeln, die das Dashboard kennt

| Regel | Wo sichtbar | Wird erzwungen? |
|---|---|---|
| Kassenschluss jährlich 15. November | Mittelabrufe (Countdown, Warnung ≤ 30 Tage) | Nur Anzeige |
| 10 %-Obergrenze Sachkostenpauschale | Cockpit (rot > 100 %), Mittelabruf-Checkliste | Nur Anzeige |
| Freihändige Vergabe bis 25.000 € netto | Systemeinstellungen | **Nein** |
| Schriftliche BAFA-Zustimmung vor Vergabe | Vergabe: Checkbox, rote Warnbox, Karten-Badge „BAFA fehlt“ | Nur Warnung |
| Budgetüberschreitung je Kostenart | Budget: roter Balken „Budget übergelaufen!“ | Nur Anzeige |
| LHO parallel zum BAFA-Abruf beantragen | Mittelabruf-Checkliste, Punkt 6 | Nur Checkliste |
| Mittelabruf von der Geschäftsführung unterzeichnet | Mittelabruf-Checkliste, Punkt 5 | Nur Checkliste |

---

## 4. Rollen **[Annahme]**

Abgeleitet aus den Planstellen (`AZA_PLAN.personal`) und der Checkliste:

| Rolle | Verantwortung im Ablauf |
|---|---|
| Projektleitung (Innovations-Manager/in) | Gesamtsteuerung, Cockpit, Quartalsfreigabe, Eskalation kritischer Use Cases |
| Netzwerk-Manager/in | Use Cases, Partner, Veranstaltungen (AP3) |
| Vergabe-Manager/in | Vergabevorgänge, BAFA-Freigaben, Rechnungszuordnung |
| Studentische Hilfskraft | Belegerfassung, Datenpflege |
| Geschäftsführung WIN.DN | Unterschrift Mittelabruf |
| Controlling/Buchhaltung | Beleg- und Lohnprüfung, Zahlungseingänge |

---

## 5. Ablauf im Takt

### 5.1 Laufend (bei Eingang)

1. **Rechnung eingegangen** → *Sachbelege*: erfassen mit Rechnungssteller, Nummer, Datum, Netto, Kategorie, **AP**, **Förderjahr**, **Quartal**. Status `ENTWURF`.
2. **Zahlung erfolgt** → Das Zahlungsdatum lässt sich nur beim Erfassen eintragen (kein Bearbeiten, Befund 5): Beleg deshalb erst anlegen, wenn Rechnungs- und Zahlungsdatum feststehen. Sobald Controlling prüft, Status auf `IN_PRUEFUNG` setzen.
3. **Beleg gehört zu einem Pilot** → *Use-Case-Management* → Detailansicht → Rechnung verknüpfen.
4. **Neue Aufgabe** → *Aufgaben*: mit Frist, Priorität und Verknüpfung (Use Case / Vergabe / Rechnung) anlegen. Aufgaben erscheinen auch direkt in der Vergabe-Karte und im Use-Case-Detail und lassen sich dort abhaken.
5. **Neuigkeit zu einem Pilot** → Timeline-Notiz im Use Case (Typ `update`, `meilenstein`, `problem`, `meeting`). Probleme immer als Typ `problem` erfassen.

### 5.2 Wöchentlich (ca. 30 Min., fester Termin)

1. **Cockpit** öffnen, Förderjahr in der Seitenleiste passend wählen. Prüfen: Mittelrückstand, Sachkosten-Ausschöpfung, offene Tasks.
2. **Aufgaben**: Filter `offen` und `hoch`; überfällige Fristen neu terminieren oder erledigen. Das Cockpit zeigt nur die ersten drei offenen Aufgaben, **ungeordnet** – für die Wochenrunde deshalb die Aufgabenseite nutzen.
3. **Vergabe-Kanban**: Roter Hinweis „BAFA fehlt“ → Zustimmung einholen, bevor die Vergabe über `Vorbereitung` hinausgeht. Stufen nachziehen.
4. **Use Cases**: Status `kritisch` besprechen; Deadlines und Erfolgswahrscheinlichkeit aktualisieren.
5. **Partner**: Statusänderungen und neue Kontakte nachtragen.
6. **Sicherung**: *Systemeinstellungen* → Snapshot exportieren (siehe 8, Befund 6).

### 5.3 Monatlich

1. **Lohnbelege** der Monatsabrechnung in *Personalkosten* erfassen (AG-Kosten je Mitarbeiter/in). Jahressonderzahlungen in der Bemerkung vermerken.
2. **Budget**: Plan vs. Ist je Kostenart prüfen. Bei „Budget übergelaufen!“ vor weiteren Bestellungen mit Projektleitung klären.
3. **Liquidität**: Kumulierten Verlauf und Vorfinanzierungsbedarf ansehen.
4. **Belege nachziehen**: Alles, was inhaltlich geprüft ist, von `ENTWURF` auf `IN_PRUEFUNG` setzen.

### 5.4 Quartalsabschluss

```
Belege vollständig? → Prüfung → Status EINGEREICHT → Quartalsbericht → Mittelabruf BAFA + LHO → Zahlungseingang → ARCHIVIERT
```

1. **Vollständigkeit**: Alle Lohn- und Sachbelege des Quartals erfasst (Quartalsfilter im Cockpit-Drill-down nutzen).
2. **Prüfung**: Förderfähigkeit, Kategorie, AP, 10 %-Pauschale; Vergaben mit BAFA-Freigabe.
3. **Status** der geprüften Belege auf `EINGEREICHT`.
4. **Berichte & Exporte** → Quartalsbericht-Synthesizer: Förderjahr und Quartal wählen, „Synthese berechnen“, Text prüfen, ins S-BAFA-Portal übernehmen. Optional CSV-Register (Lohn, Rechnungen) für Prüfer exportieren.
5. **Forecast** im selben Modul: Ist, Entwürfe und simulierte Kosten gegen das Quartals-Soll (Jahresplan ÷ 4) vergleichen.
6. **Mittelabruf** registrieren (BAFA und LHO getrennt, **vorher** das richtige Förderjahr in der Seitenleiste wählen, siehe Befund 3). Checkliste Kassenschluss abarbeiten, Unterschrift der Geschäftsführung einholen.
7. **Zahlungseingang**: Der Eingang lässt sich nach dem Anlegen eines Abrufs nicht mehr eintragen, nur der Status ändert sich (Befund 5). Zwei Wege, die Fachseite entscheidet (Frage 5): (a) Abruf erst bei Zahlungseingang registrieren, dann direkt `ARCHIVIERT`; der Zwischenstand „beantragt, offen“ fehlt dann; (b) Abruf sofort mit Eingang 0 anlegen und bei Zahlung den Snapshot exportieren, `eingegangen` und `differenz` in der JSON anpassen und wieder einspielen. Nicht eingegangene Beträge bleiben als Differenz sichtbar.
8. **Lenkungskreis/Berichtswesen**: Cockpit-Stand und Berichtstext als Grundlage.

### 5.5 Jährlich (Kassenschluss 15. November)

| Zeitpunkt | Aufgabe |
|---|---|
| ab September | Checkliste Kassenschluss durchgehen, offene Belege identifizieren, Aufgaben anlegen |
| spätestens Ende Oktober | Alle Lohn- und Sachbelege des Jahres erfasst und `IN_PRUEFUNG` |
| bis 15. November | Belege `EINGEREICHT`, Jahres-Mittelabruf unterzeichnet, LHO parallel beantragt |
| Dezember | Jahres-Snapshot sichern, Förderjahr wechseln, Planung der nächsten Vergaben (Booster) und Budgets |

---

## 6. Ereignisgesteuerte Abläufe

### 6.1 Vergabe

```
Bedarf → BAFA-Zustimmung → Vergabe anlegen (Vorbereitung) → Veröffentlichung → Angebotsphase → Prüfung → Zuschlag → Vertragsdurchführung → abgeschlossen
```

| Schritt | Aktion im Dashboard | Prüfpunkt |
|---|---|---|
| 1 | Bedarf klären, Wert schätzen | Vergabeart passend zum Wert (freihändig nur ≤ 25.000 € netto) |
| 2 | Schriftliche BAFA-Zustimmung einholen | Checkbox „BAFA-Zustimmung erhalten“ erst danach setzen |
| 3 | Vergabe anlegen: Titel, AP, Auftragswert, Fristen | Status `Vorbereitung` |
| 4 | Stufen nachziehen; Aufgaben an die Vergabe hängen | Abgabefrist, Zuschlagsdatum, Vertragsende gepflegt |
| 5 | Zuschlag: Auftragnehmer eintragen | Status `Zuschlag` |
| 6 | Rechnungen des Auftragnehmers erfassen | Kategorie und AP wie in der Vergabe |
| 7 | Vertrag erfüllt | Status `abgeschlossen`, Partner ggf. auf `abgeschlossen` |

### 6.2 Use Case (Transformationspilot)

1. Anlegen mit Branche, Batch, Ansprechpartner, Deadline, Risiken → `Pipeline`.
2. Prüfung → `in Prüfung`; bei Freigabe → `aktiv`.
3. Während der Laufzeit: Reifegrad, Erfolgswahrscheinlichkeit, Timeline-Notizen, SharePoint-Link pflegen. Lösungspartner in der Partner-Datenbank anlegen und in der Matchmaking-Matrix mit dem Industriepartner verbinden.
4. Kosten zuordnen: relevante Rechnungen mit dem Use Case verknüpfen.
5. Gefährdung: Status `kritisch` setzen, Notiz Typ `problem`, Aufgabe mit hoher Priorität.
6. Abschluss: Status `abgeschlossen`, Ergebnis als Meilenstein-Notiz.

> Hinweis: Bei laufendem Server synchronisiert die Seite beim Öffnen Use Cases von zukunftsstoff.de (ohne Batch 1; manuell gelöschte Titel kommen nicht zurück). In der Offline-HTML gibt es keine Synchronisierung, dort werden Use Cases von Hand angelegt.

### 6.3 Altdaten importieren (Excel/CSV)

1. Zielmodul wählen, Datei hochladen.
2. Spalten zuordnen.
3. Review: Zeilen mit fehlenden Pflichtangaben werden markiert; korrigieren, dann zusammenführen.
4. Alle importierten Belege landen als `ENTWURF`. **Danach stichprobenartig prüfen** (Befund 4).

---

## 7. Qualitäts-Gates (Definition of Done je Status)

| Status | Beleg gilt als fertig, wenn … |
|---|---|
| `ENTWURF` | Erfasst, alle Pflichtfelder gefüllt, Quartal/Förderjahr/AP gesetzt |
| `IN_PRUEFUNG` | Förderfähigkeit und Kategorie fachlich geprüft, Originalbeleg liegt vor **[Annahme]** |
| `EINGEREICHT` | Im Quartalsbericht / Mittelabruf enthalten |
| `ARCHIVIERT` | Mittel eingegangen, Differenz = 0 oder begründet |

| Vergabe-Stufe | Weiter nur, wenn … |
|---|---|
| `Vorbereitung` → `Veröffentlichung` | BAFA-Zustimmung liegt schriftlich vor, Vergabeart passt zum Wert |
| `Prüfung` → `Zuschlag` | Auftragnehmer und Auftragswert eingetragen, Zuschlagsdatum gesetzt |
| `Zuschlag` → `abgeschlossen` | Alle Rechnungen erfasst, Vertragsende erreicht |

---

## 8. Lücken im Dashboard und Workarounds

Diese Punkte wirken sich direkt auf den Ablauf aus. Sie sind im Code belegt.

| # | Befund | Auswirkung | Workaround im Ablauf |
|---|---|---|---|
| 1 | Kassenschluss-Checkliste liegt nur im Komponenten-State (`MittelabrufePage.tsx`) | Haken sind nach Neuladen weg | Fortschritt parallel als Aufgaben im Aufgabenmodul führen |
| 2 | Der Kassenschluss-Countdown rechnet nur gegen den 15.11. des laufenden Jahres | Nach dem 15.11. steht „Frist fällig“ bis Jahresende, kein Hinweis auf das Folgejahr | Nächsten Kassenschluss als Aufgabe mit Frist anlegen |
| 3 | Neuer Mittelabruf bekommt das Förderjahr aus der Seitenleiste; bei „Alle“ oder 2029 fest **2025** | Falsche Zuordnung zu Förderjahr, später nicht mehr änderbar | Vor dem Registrieren das richtige Jahr wählen (2029 ist nicht korrekt abbildbar) |
| 4 | Import setzt feste Standardwerte: Mittelabrufe immer BAFA / 2025 / Q2; Rechnungen Förderjahr 2025, Q4, AP2, Brutto = Netto × 1,19; Personal ohne 10 %-Pauschale | Verfälschte Auswertungen | Import nur mit vollständigen Spalten nutzen oder Datensätze nach Import prüfen; im Zweifel manuell erfassen |
| 5 | Mittelabrufe, Personal- und Sachbelege: in der Oberfläche nur **Neuanlage und Statuswechsel**, kein Bearbeiten oder Löschen (Props in `App.tsx`) | Fehler und nachträgliche Zahlungseingänge lassen sich nicht korrigieren | Vor dem Speichern prüfen; Zahlungseingang siehe 5.4 Schritt 7; Korrekturen nur über Snapshot-Export, JSON anpassen, Snapshot-Import |
| 6 | Snapshot enthält **keine Aufgaben und kein Audit-Log**; „Reset“ lässt Aufgaben stehen | Backup ist unvollständig | Zusätzlich Aufgaben extern festhalten, z. B. Screenshot oder Export in Excel |
| 7 | Alle Daten liegen im Browser eines Rechners | Kein Mehrbenutzerbetrieb, Verlust bei gelöschtem Browser-Speicher | Genau **einen** Arbeitsplatz als Pflegestelle benennen, wöchentlich Snapshot, Datei auf dem Laufwerk ablegen |
| 8 | Audit-Log schreibt immer denselben Benutzer (`WIN.DN-Controller`) | Keine Verantwortlichkeit nachvollziehbar | Wer was ändert, in der Aufgaben-Beschreibung oder im Teamprotokoll festhalten |
| 9 | Vergabegrenze 25.000 € wird nicht geprüft; Beispieldaten enthalten freihändige Vergabe über 29.750 € | Verstoß wird nicht gemeldet | Wert-Check manuell im Schritt 1 der Vergabe; Beispieldaten fachlich klären |
| 10 | „Projektvolumen“, „Liquiditätsprognose: Valide“ und „Maximalrechnung gesichert“ im Cockpit sind feste Texte; die Liquiditätsseite füllt fehlende Abrufe mit Platzhalterwerten | Grüne Anzeigen sagen nichts über den echten Stand | Cockpit-Zahlen nur für berechnete Werte verwenden, Liquidität nur mit erfassten Abrufen deuten |
| 11 | Sachkosten-Auslastung im Cockpit vergleicht **alle** Rechnungen mit der 10 %-Pauschale; die Budgetseite vergleicht Aufträge mit dem F0835-Plan | Zwei unterschiedliche Maßstäbe | Fachlich klären, welcher gilt (siehe Fragen) |

## 9. Offene Fragen an die Fachseite

1. Gilt die 25.000 €-Grenze je Auftrag oder je Teilrechnung? Wie ist der Crolla-Lowis-Auftrag (29.750 €) einzuordnen?
2. Soll die Sachkosten-Auslastung gegen die 10 %-Pauschale (F0839) oder gegen die Plan-Positionen (F0835) laufen?
3. Wer prüft Belege (`IN_PRUEFUNG`) und wer gibt sie frei? Gibt es ein Vier-Augen-Prinzip?
4. Reicht ein Arbeitsplatz für die Datenpflege, oder braucht das Team gleichzeitigen Zugriff?
5. Wie werden Zahlungseingänge der Mittelgeber verbucht, wenn Abrufe nicht nachträglich bearbeitbar sind?
6. Sollen Fristen (Abgabefrist, Zuschlag, Use-Case-Deadline) automatisch zu Aufgaben werden?
