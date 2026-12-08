# Obsidian-Abgleich (Light) – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zwei Buttons im Light-Dashboard schreiben den Projektstand als verlinkte Markdown-Notizen in einen Obsidian-Vault und laden dort gemachte Änderungen mit Vorschau zurück.

**Architecture:** Reine, getestete Module unter `src/obsidian/` erzeugen Notizen und berechnen Speicher- und Lade-Pläne aus (Dashboard-Stand, Vault-Dateien, Manifest). Eine dünne Schicht über die File System Access API liest und schreibt nur im Unterordner `MiD-PCT/` des gewählten Vault-Ordners. `App.tsx` übernimmt Ergebnisse über die vorhandenen Setter, damit Zeitstempel, Folgeaufgaben, Server-Sync und GoBD-Protokoll wie bei normaler Bedienung laufen.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4, lucide-react, Vitest, Playwright (vorinstalliert, `require('playwright')`), neue Abhängigkeit `yaml` (eemeli).

**Spec:** `docs/superpowers/specs/2026-12-08-obsidian-abgleich-design.md` – Abschnittsnummern unten (§) verweisen darauf.

## Global Constraints

- Repo `/home/user/xdragonclawx/middashboard-light`, Branch `claude/light-version`; nur Light-Version.
- Alle Oberflächentexte Deutsch, Stil der vorhandenen Seiten (Petrol `#0E5A63`, Signalgelb `#F9FF00`, Fraunces/Instrument Sans).
- Das Dashboard schreibt **ausschließlich** unterhalb von `<gewählter Ordner>/MiD-PCT/`.
- Dateien UTF-8, Zeilenende LF; Datumswerte `YYYY-MM-DD`.
- Dateinamen: `<Kürzel>-<id> <Titel>`, Zeichen `<>:"/\|?*#^[]` entfernt, höchstens 80 Zeichen, nach erstem Export nie umbenannt (§5.1).
- Identität einer Notiz = Frontmatter `mid_uid`; `_Archiv/` und `_System/` zählen nicht.
- Geleerte Werte: Datumsfelder, `kategorien`, `wiederholung` leerbar; Texte, Pflicht-Auswahlfelder, `erfolgswahrscheinlichkeit`, Meilenstein-`datum` nicht (§6.2).
- Automatisch speichern 30 s nach der letzten Änderung; Vault-Prüfung beim Start und alle 5 min; Laden nie automatisch (§6.4).
- Bases benötigen Obsidian ≥ 1.9; nur Chrome/Edge (`'showDirectoryPicker' in window && isSecureContext`).
- Tests: `npm test` (Vitest, Node-Umgebung); E2E gegen `NODE_ENV=production PORT=3101 node dist/server.cjs` nach `npm run build`, vorher `rm -rf /home/user/xdragonclawx/middashboard-light/data` als eigener Befehl.
- Commits enden mit
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und
  `Claude-Session: https://claude.ai/code/session_01EvcJFJP7asVKHCHoVp7Ze7`; Push `git push -u origin claude/light-version` (bis 4 Versuche).

## Review Focus

1. **Kaputtes Frontmatter** (vom Nutzer falsch bearbeitetes YAML): Notiz wird beim Laden übersprungen und beim Speichern **nicht** überschrieben, Hinweis „Eigenschaften fehlerhaft“ – kein Absturz. → Test in Task 5.
2. **Notiz in Obsidian umbenannt oder in Unterordner verschoben:** wird über `mid_uid` gefunden und an ihrem neuen Ort aktualisiert, nicht neu angelegt. → Test in Task 5.
3. **Notiz in Obsidian dupliziert** (zwei Dateien mit gleicher `mid_uid`): die Datei am Manifest-Pfad gilt, die andere wird ignoriert und als Hinweis gemeldet. → Test in Task 5.
4. **Titel mit Sonderzeichen, Umlauten, Überlänge oder gleichem Namen** wie ein anderer Eintrag: gültige, eindeutige Dateinamen. → Tests in Task 3 und 5.
5. **CRLF-Zeilenenden oder BOM** (Datei auf Windows anderweitig bearbeitet): wird korrekt gelesen, gilt nicht als Änderung. → Test in Task 2.

---

### Task 1: Stabile Kennung je Eintrag und gelöschte Seed-Einträge

**Files:**
- Create: `src/uid.ts`, `src/uid.test.ts`
- Modify: `src/types.ts` (Feld `uid?: string` in `UseCase`, `Task`, `Vergabe`, `Partner`, `OekoprofitCheckup`, `Rechnungsbeleg`), `src/pmDaten.ts` (`Meilenstein.uid?: string`, `sanitizePm` übernimmt `uid`), `src/App.tsx`

**Interfaces:**
- Produces: `neueUid(): string`; `ergaenzeUids<T extends { uid?: string }>(liste: T[]): T[]` (gibt dieselbe Referenz zurück, wenn nichts fehlt).

- [ ] **Step 1: Failing test** `src/uid.test.ts`
```ts
it('vergibt fehlende uids und lässt vorhandene stehen', () => {
  const r = ergaenzeUids([{ id: 1, uid: 'a' }, { id: 2 }]);
  expect(r[0].uid).toBe('a');
  expect(r[1].uid).toMatch(/^[0-9a-f-]{36}$/);
});
it('doppelte uid: der erste behält sie, der zweite bekommt eine neue', () => {
  const r = ergaenzeUids([{ id: 1, uid: 'a' }, { id: 2, uid: 'a' }]);
  expect(r[0].uid).toBe('a'); expect(r[1].uid).not.toBe('a');
});
it('unverändert → gleiche Referenz', () => { const l = [{ uid: 'a' }]; expect(ergaenzeUids(l)).toBe(l); });
```
- [ ] **Step 2:** `npx vitest run src/uid.test.ts` → FAIL (Modul fehlt).
- [ ] **Step 3:** `src/uid.ts` implementieren (`crypto.randomUUID()`).
- [ ] **Step 4:** In `App.tsx` `ergaenzeUids` anwenden: in den `useState`-Initialisierern von `usecases`, `tasks`, `vergaben`, `partners`, `oekoprofitCheckups`, `rechnungen`; in `applyFullStateSnapshot` für dieselben Listen; für Meilensteine in einem einmaligen `useEffect`, der `updatePm({ meilensteine })` nur ruft, wenn `ergaenzeUids` eine neue Referenz liefert. In allen Anlege-Funktionen (`handleAddTask`, `handleAddVergabe`, `handleAddOekoprofit`, `handleAddUseCase`, `handleAddPartner`, `handleBelegAblegen`, `handleCreateBoosterPipeline`, Meilenstein-Anlage in `src/components/pages/SteuerungPage.tsx:115`) `uid: neueUid()` setzen.
- [ ] **Step 5: Seed-Fehler beheben.** Im `usecases`-Initialisierer `missingSeeds` zusätzlich gegen `loadFromStorage<string[]>('midlight_deleted_usecases', [])` (bzw. `injected?.deletedUcs`) filtern (Vergleich `titel.toLowerCase()`). Für Partner analog neuen State `deletedPartners` (Schlüssel `midlight_deleted_partners`, Namen klein geschrieben), gefüllt in `handleDeletePartner`, beachtet im `partners`-Initialisierer, enthalten in `buildStatePayload` und `applyFullStateSnapshot`; `handleResetDatabase` leert ihn.
- [ ] **Step 6:** `npm test && npm run lint` → alles grün.
- [ ] **Step 7:** Commit `Light: feste Kennung je Eintrag, gelöschte Seed-Einträge bleiben gelöscht`.

### Task 2: Notiz-Format (Frontmatter und Zonen)

**Files:**
- Create: `src/obsidian/notiz.ts`, `src/obsidian/notiz.test.ts`
- Modify: `package.json` (`npm install yaml`)

**Interfaces:**
- Produces:
  - Konstanten `MARKE_ANFANG = '%% mid-pct:anfang – Dieser Bereich wird vom Dashboard geschrieben. Änderungen hier gehen verloren. %%'`, `MARKE_ENDE = '%% mid-pct:ende %%'`, `NOTIZEN_ANFANG = '%% mid-pct:notizen-anfang %%'`, `NOTIZEN_ENDE = '%% mid-pct:notizen-ende %%'`.
  - `interface NotizTeile { fm: Record<string, unknown>; fmFehler: boolean; notizen: string | null }`
  - `liesNotiz(text: string): NotizTeile` – BOM und CRLF werden vorab normalisiert; `notizen` = getrimmter Text zwischen den Notizen-Marken, `null` wenn Marken fehlen; ungültiges YAML → `fmFehler: true`, `fm: {}`.
  - `baueNotiz(a: { alt: string | null; fm: Record<string, unknown>; verwaltet: string[]; generiert: string; notizen: string | null }): string` – Frontmatter: Schlüssel aus `alt`, die nicht in `verwaltet` stehen, bleiben (Reihenfolge: verwaltete zuerst); generierter Bereich und Notizen-Bereich werden zwischen ihren Marken ersetzt, fehlende Marken am Ende angefügt; aller übrige Text bleibt zeichengleich. `notizen: null` bedeutet „kein Notizen-Bereich“ (Meilenstein, Rechnung). Neue Notiz (`alt: null`): Frontmatter, generierter Bereich, `## Notizen` mit Notizen-Marken.
  - `normalisiereText(s: string): string` – CRLF→LF, Leerzeichen am Zeilenende entfernt, getrimmt.

- [ ] **Step 1: Failing tests** `notiz.test.ts`, u. a.:
```ts
it('erhält freien Text und fremde Eigenschaften', () => {
  const alt = baueNotiz({ alt: null, fm: { mid_uid: 'u', status: 'aktiv' }, verwaltet: ['mid_uid','status'], generiert: 'ALT', notizen: 'n' })
    .replace('---\n', '---\neigene: ja\n') + '\n\nMein Text\n';
  const neu = baueNotiz({ alt, fm: { mid_uid: 'u', status: 'kritisch' }, verwaltet: ['mid_uid','status'], generiert: 'NEU', notizen: 'n2' });
  expect(neu).toContain('Mein Text'); expect(neu).toContain('NEU'); expect(neu).not.toContain('ALT');
  expect(liesNotiz(neu).fm).toMatchObject({ status: 'kritisch', eigene: 'ja' });
  expect(liesNotiz(neu).notizen).toBe('n2');
});
it('fehlende Marken: Bereich wird angefügt, Text bleibt', () => { /* alt ohne Marken → beide Bereiche am Ende, Originaltext unverändert davor */ });
it('CRLF und BOM', () => { expect(liesNotiz('﻿---\r\nstatus: aktiv\r\n---\r\n' + NOTIZEN_ANFANG + '\r\nx\r\n' + NOTIZEN_ENDE).notizen).toBe('x'); });
it('kaputtes YAML', () => { expect(liesNotiz('---\nstatus: [offen\n---\n').fmFehler).toBe(true); });
it('Datum bleibt Zeichenkette', () => { expect(liesNotiz('---\nfrist: 2026-12-12\n---\n').fm.frist).toBe('2026-12-12'); });
```
- [ ] **Step 2:** `npx vitest run src/obsidian/notiz.test.ts` → FAIL.
- [ ] **Step 3:** Implementieren mit `yaml` (`parse(text, { schema: 'core' })` liefert Datumswerte als String; `stringify` mit `lineWidth: 0`).
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5:** Commit `Light: Obsidian-Notizformat mit erhaltenen eigenen Bereichen`.

### Task 3: Abbildung der Kategorien

**Files:**
- Create: `src/obsidian/abbildung.ts`, `src/obsidian/abbildung.test.ts`

**Interfaces:**
- Consumes: `baueNotiz`, `liesNotiz` (Task 2); Typen aus `types.ts`, `pmDaten.ts`, `wirkung.ts`.
- Produces:
  - `type MidTyp = 'usecase' | 'aufgabe' | 'vergabe' | 'partner' | 'meilenstein' | 'oekoprofit' | 'rechnung'`
  - `interface DashboardStand { usecases: UseCase[]; tasks: Task[]; vergaben: Vergabe[]; partners: Partner[]; meilensteine: Meilenstein[]; oekoprofit: OekoprofitCheckup[]; rechnungen: Rechnungsbeleg[]; kontakte: Kontakt[]; ucNotes: Record<number, UCNotiz[]>; wirkung: WirkungDaten }`
  - `type Wert = string | number | boolean | string[] | null; type Felder = Record<string, Wert>`
  - `interface TypDef { typ: MidTyp; kuerzel: string; ordner: string; tag: string; aenderbar: string[]; leerbar: string[] }` und `TYPEN: Record<MidTyp, TypDef>` mit Werten aus §5.3:

    | typ | kuerzel | ordner | aenderbar (Vault-Namen) | leerbar |
    |---|---|---|---|---|
    | usecase | UC | Use Cases | status, reifegrad, deadline, erfolgswahrscheinlichkeit, notizen | deadline |
    | aufgabe | A | Aufgaben | titel, status, prioritaet, frist, kategorien, wiederholung, notizen | frist, kategorien, wiederholung |
    | vergabe | V | Vergaben | status, abgabefrist, notizen | abgabefrist |
    | partner | P | Partner | status, notizen | – |
    | meilenstein | M | Meilensteine | datum, erledigt | – |
    | oekoprofit | OP | Ökoprofit | status, notizen | – |
    | rechnung | R | Rechnungen | – | – |

    `notizen` ↔ `UseCase.notizen`, `Task.description`, `Vergabe.notizen`, `Partner.notizen`, `OekoprofitCheckup.notizen`; `titel`↔`Task.title`, `prioritaet`↔`priority`, `frist`↔`dueDate`, `wiederholung`↔`wiederholung`, `abgabefrist`↔`Vergabe.abgabeFrist`. Tag = `mid-pct/<typ>`.
  - `interface Eintrag { typ: MidTyp; uid: string; id: number; titel: string; quelle: object }` und `eintraegeVon(stand: DashboardStand): Eintrag[]` (Einträge ohne `uid` werden übersprungen).
  - `dateiname(e: Eintrag): string` (ohne `.md`).
  - `type Verlinker = (typ: MidTyp, id: number) => string | null` (liefert Basisnamen der Zielnotiz).
  - `renderNotiz(e: Eintrag, stand: DashboardStand, link: Verlinker): { fm: Record<string, unknown>; verwaltet: string[]; generiert: string; notizen: string | null }` – Frontmatter enthält immer `mid_typ`, `mid_uid`, `mid_id`, `titel`, `aliases`, `aktualisiert`, `tags` und die Felder aus §5.3; leerbare leere Werte als `null`. Generierter Bereich je §5.3 (Gestaltung dem Entwickler überlassen). `unternehmen`/`startup` als `"[[…]]"`, wenn der Text exakt (ohne Groß-/Kleinschreibung) einem Partnernamen entspricht.
  - `felderAusDashboard(e: Eintrag): Felder` – nur `aenderbar`-Felder.
  - `felderAusNotiz(typ: MidTyp, teile: NotizTeile): { felder: Felder; hinweise: string[] }` – Regel c: fehlender/leerer Wert bei leerbarem Feld → `null`; bei nicht leerbarem Feld → Feld fehlt im Ergebnis + kein Hinweis bei fehlendem, Hinweis „… ist leer – bleibt unverändert“ bei leerem Text; ungültiger Auswahlwert, Nicht-Datum, `erfolgswahrscheinlichkeit` außerhalb 0–100 → Feld fehlt + Hinweis „<feld>: „<wert>“ ist kein gültiger Wert – ignoriert“. Auswahllisten aus `types.ts`; Reifegrad `Idee|Konzept|Prototyp|Pilotbetrieb|Produktiv|Skalierung`.
  - `wendeFelderAn<T>(typ: MidTyp, objekt: T, felder: Felder): T`.

- [ ] **Step 1: Failing tests**, u. a.:
```ts
it.each(ALLE_TYPEN)('Hin- und Rückweg %s', (typ) => {
  const e = beispiel(typ);           // Testfabrik je Typ mit gesetzten Werten
  const r = renderNotiz(e, stand, () => null);
  const teile = liesNotiz(baueNotiz({ alt: null, ...r }));
  expect(felderAusNotiz(typ, teile).felder).toEqual(felderAusDashboard(e));
});
it('Regel c', () => {
  const t = teileMit({ mid_typ: 'aufgabe', frist: null, status: '', kategorien: [] }, '');
  const { felder, hinweise } = felderAusNotiz('aufgabe', t);
  expect(felder.frist).toBeNull(); expect(felder.kategorien).toBeNull();
  expect('status' in felder).toBe(false); expect('notizen' in felder).toBe(false);
  expect(hinweise.length).toBeGreaterThan(0);
});
it('ungültiger Wert', () => { /* prioritaet: dringend → fehlt, Hinweis enthält „dringend“ */ });
it('Dateiname', () => {
  expect(dateiname(aufgabe(42, 'Bericht: Q3/Q4 #wichtig [neu]?'))).toBe('A-42 Bericht Q3Q4 wichtig neu');
  expect(dateiname(aufgabe(1, 'x'.repeat(200))).length).toBeLessThanOrEqual(80);
});
it('Partnerlink', () => { /* usecase.unternehmen „Musterfirma GmbH“ + Partner gleichen Namens → fm.unternehmen = "[[P-12 Musterfirma GmbH]]" */ });
```
- [ ] **Step 2:** Tests → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5:** Commit `Light: Abbildung der Dashboard-Kategorien als Obsidian-Notizen`.

### Task 4: Übersicht, Ansichten, Vorlage

**Files:**
- Create: `src/obsidian/ansichten.ts`, `src/obsidian/ansichten.test.ts`

**Interfaces:**
- Consumes: `DashboardStand`, `TYPEN` (Task 3).
- Produces: `interface VaultDatei { pfad: string; inhalt: string }` (Pfad relativ zu `MiD-PCT/`, `/` als Trenner) und `ansichtsDateien(stand: DashboardStand, jetztISO: string): VaultDatei[]` mit genau diesen Pfaden: `00 Übersicht.md`, `_Ansichten/Use Cases.base`, `_Ansichten/Aufgaben.base`, `_Ansichten/Vergaben.base`, `_Ansichten/Partner.base`, `_Ansichten/Fristen.base`, `_Ansichten/Rechnungen.base`, `_Vorlagen/Neue Aufgabe.md`.

Ansichten (§5.6), Filter jeweils `file.inFolder("MiD-PCT/<Ordner>")`:
- Use Cases: `table` „Alle“; `cards` „Nach Reifegrad“ (`groupBy: reifegrad`); `table` „Kritisch“ (`status == "kritisch"`).
- Aufgaben: `table` „Offen“ (`status != "erledigt"`, sort `frist` ASC); „Überfällig“ (`frist && date(frist) < today() && status != "erledigt"`); „Nach Kategorie“ (`groupBy: kategorien`).
- Vergaben: `table` gruppiert nach `status`, Spalte `abgabefrist`.
- Partner: `table` gruppiert nach `typ`, Spalte `status`.
- Fristen: Filter `file.inFolder("MiD-PCT")` und nicht `_Archiv`; Formel `termin: 'if(frist, frist, if(deadline, deadline, if(abgabefrist, abgabefrist, datum)))'`; Ansicht „Nächste 60 Tage“ (`formula.termin` zwischen `today()` und `today() + "60d"`), sortiert nach `formula.termin`.
- Rechnungen: „Nicht übergeben“ (`!uebergeben_am`), „Seit über 14 Tagen offen“ (`!uebergeben_am && (today() - date(datum)).days > 14`).
- Übersicht: Stand (`jetztISO` als Datum DE), Zahl offener Aufgaben, überfälliger Fristen, Use Cases je Reifegrad, Links auf die Ordner, Einbettungen `![[Aufgaben.base#Offen]]`, `![[Fristen.base#Nächste 60 Tage]]`, `![[Use Cases.base#Nach Reifegrad]]`, Hinweis aus §5.7.
- Vorlage: Frontmatter `titel`, `status: offen`, `prioritaet: mittel`, `frist`, `kategorien: []`, `bezuege: []`, `tags: [mid-pct/aufgabe]` plus Notizen-Marken.

- [ ] **Step 1: Failing tests:** jede `.base` ist gültiges YAML (`yaml.parse`), hat `views` mit den oben genannten Namen; jede `formula.X` in `order`/`sort` ist in `formulas` definiert; Übersicht enthält die drei Einbettungen; Vorlage hat kein `mid_uid`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren. **Step 4:** Grün.
- [ ] **Step 5:** Commit `Light: Obsidian-Übersicht, Bases-Ansichten und Aufgabenvorlage`.

### Task 5: Abgleich – Speicher- und Lade-Plan

**Files:**
- Create: `src/obsidian/abgleich.ts`, `src/obsidian/abgleich.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `interface Manifest { version: 1; gespeichertAm: string; eintraege: Record<string, { typ: MidTyp; pfad: string; basis: Felder }> }` (Schlüssel = uid), `MANIFEST_PFAD = '_System/abgleich.json'`, `liesManifest(text: string | null): Manifest` (ungültig/fehlend → leeres Manifest).
  - `interface Aenderung { uid: string; typ: MidTyp; id: number; titel: string; pfad: string; feld: string; alt: Wert; neu: Wert }`
  - `interface Konflikt extends Aenderung { dashboard: Wert }` – Schlüssel für Entscheidungen: `` `${uid}:${feld}` ``.
  - `interface NeueAufgabe { pfad: string; task: Omit<Task, 'id' | 'createdAt'> }` (`quelle: 'obsidian:<pfad>'`, `uid` neu, Bezüge aus Wikilinks über Manifest-Pfade aufgelöst).
  - `interface LadePlan { aenderungen: Aenderung[]; konflikte: Konflikt[]; neu: NeueAufgabe[]; hinweise: string[] }`
  - `planeLaden(stand: DashboardStand, vault: VaultDatei[], manifest: Manifest): LadePlan` – Vergleich je Feld nach Tabelle §6.2; ohne Manifest-Eintrag kein Laden; Texte über `normalisiereText` verglichen.
  - `interface SpeicherPlan { schreiben: VaultDatei[]; verschieben: { von: string; nach: string }[]; manifest: Manifest; ungeladen: number; zaehler: { neu: number; aktualisiert: number; archiviert: number }; hinweise: string[] }`
  - `planeSpeichern(stand: DashboardStand, vault: VaultDatei[], manifest: Manifest, jetztISO: string): SpeicherPlan` – `ungeladen` = Anzahl Änderungen + Konflikte aus `planeLaden`; `schreiben` enthält nur Dateien mit geändertem Inhalt plus Ansichten (Task 4) und Manifest; Pfad einer bestehenden Notiz = ihr gefundener Pfad; neue Notiz `<ordner>/<dateiname>.md`, bei Kollision ` (2)`, ` (3)` …; Eintrag nicht mehr im Stand + Datei vorhanden → `verschieben` nach `_Archiv/<Dateiname>`; Aufgaben-Datei ohne `mid_uid`, deren Pfad als `quelle: 'obsidian:<pfad>'` einer Aufgabe auftaucht → wird diese Notiz, Verschieben auf den kanonischen Namen. Neue `basis` = `felderAusDashboard`.
  - `interface ProtokollEintrag { aktion: 'IMPORT' | 'CREATE'; entityType: string; entityId: number; details: string; beforeJson?: string; afterJson?: string }`
  - `wendeLadenAn(stand: DashboardStand, plan: LadePlan, entscheidungen: Record<string, 'dashboard' | 'obsidian'>): { stand: DashboardStand; protokoll: ProtokollEintrag[]; neueAufgaben: NeueAufgabe[] }` – Konflikte ohne Entscheidung = Dashboard; neue Aufgaben werden **nicht** hier angelegt (IDs vergibt App über `handleAddTask`-Logik), sondern zurückgegeben.

- [ ] **Step 1: Failing tests** (mit `vault`-Arrays aus Task-3-Notizen):
```ts
it.each([
  ['nur Obsidian geändert', 'kritisch', 'aktiv', 'aenderung'],
  ['beide gleich geändert', 'kritisch', 'kritisch', 'nichts'],
  ['beide verschieden', 'kritisch', 'abgeschlossen', 'konflikt'],
  ['nur Dashboard geändert', 'aktiv', 'abgeschlossen', 'nichts'],
])('§6.2 %s', (_, vaultWert, dashWert, erwartet) => { /* basis status 'aktiv' */ });
it('erstes Speichern legt Struktur an', () => { /* leerer Vault → schreiben enthält je Eintrag eine Notiz, alle Ansichten, Manifest; zaehler.neu = Anzahl Einträge */ });
it('zweites Speichern ohne Änderung schreibt nur Manifest', () => {});
it('ungeladene Änderungen werden gezählt', () => {});
it('freier Text bleibt beim Speichern', () => {});
it('gelöschter Eintrag wird archiviert', () => {});
it('ohne Manifest wird nichts geladen', () => {});
it('Notiz fehlt im Vault → Hinweis „bleibt im Dashboard erhalten“, beim Speichern neu angelegt', () => {});
it('neue Aufgabe mit Bezug', () => { /* Aufgaben/Pressetermin.md, bezuege: ["[[UC-3 …]]"] → neu[0].task.bezuege = [{typ:'usecase',id:3}], quelle 'obsidian:Aufgaben/Pressetermin.md' */ });
it('neue Aufgabe wird beim nächsten Speichern umbenannt, nicht verdoppelt', () => {});
it('nicht auflösbarer Bezug → Hinweis', () => {});
// Review Focus
it('kaputtes Frontmatter: nicht geladen, nicht überschrieben, Hinweis', () => {});
it('umbenannte/verschobene Notiz wird über uid gefunden', () => {});
it('doppelte uid: Manifest-Pfad gilt, Hinweis zur Kopie', () => {});
it('zwei Einträge mit gleichem Titel → eindeutige Dateinamen', () => {});
it('Dateien in _Archiv/ zählen nicht', () => {});
```
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren. **Step 4:** Grün.
- [ ] **Step 5:** Commit `Light: Speicher- und Lade-Plan für den Obsidian-Abgleich`.

### Task 6: Vault-Zugriff im Browser

**Files:**
- Create: `src/obsidian/vault.ts`, `src/obsidian/vault.test.ts`, `src/obsidian/fs-access.d.ts`

**Interfaces:**
- Produces:
  - `interface VaultZugriff { lesen(): Promise<VaultDatei[]>; schreiben(pfad: string, inhalt: string): Promise<void>; verschieben(von: string, nach: string): Promise<void> }`
  - `vaultAusHandle(wurzel: FileSystemDirectoryHandle): VaultZugriff` – arbeitet in `wurzel/MiD-PCT` (anlegen mit `getDirectoryHandle(..., { create: true })`); `lesen` liefert alle `.md` und `_System/abgleich.json` rekursiv; Unterordner beginnend mit `.` übersprungen; `verschieben` = lesen + schreiben + `removeEntry`; Schreibfehler einmal nach 500 ms wiederholen.
  - `speicherVault(start?: VaultDatei[]): VaultZugriff & { dateien(): VaultDatei[] }` (für Tests).
  - `wirdUnterstuetzt(): boolean`; `waehleOrdner(): Promise<FileSystemDirectoryHandle>`; `gespeicherterOrdner(): Promise<FileSystemDirectoryHandle | null>`; `merkeOrdner(h: FileSystemDirectoryHandle | null): Promise<void>` (IndexedDB `midlight_obsidian`, Store `handles`, Schlüssel `vault`); `hatBerechtigung(h, fragen: boolean): Promise<boolean>` (`queryPermission`/`requestPermission` mit `{ mode: 'readwrite' }`).
  - `fs-access.d.ts`: Deklarationen für `showDirectoryPicker`, `queryPermission`, `requestPermission`, soweit `lib.dom` sie nicht kennt.

- [ ] **Step 1: Failing test** für `speicherVault` (schreiben/lesen/verschieben, Verschieben auf vorhandenen Pfad überschreibt nicht stillschweigend → Fehler).
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren (Handle-Teil wird in Task 8 per OPFS geprüft). **Step 4:** Grün, `npm run lint` grün.
- [ ] **Step 5:** Commit `Light: Vault-Zugriff über File System Access API`.

### Task 7: Oberfläche und Verdrahtung

**Files:**
- Create: `src/obsidian/useObsidian.ts`, `src/components/obsidian/ObsidianLeiste.tsx`, `src/components/obsidian/ObsidianVorschau.tsx`, `src/components/obsidian/ObsidianEinstellungen.tsx`
- Modify: `src/App.tsx` (Kopfleiste ab Zeile ~1623, Übergabe an Einstellungen ~1967), `src/components/pages/SettingsPage.tsx`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: `useObsidian(a: { stand: DashboardStand; uebernehmen: (s: DashboardStand, neu: NeueAufgabe[], protokoll: ProtokollEintrag[]) => void; protokolliere: (aktion: string, text: string) => void }): { status: 'nicht-unterstuetzt' | 'nicht-eingerichtet' | 'freigabe-noetig' | 'bereit' | 'arbeitet'; ordnerName: string | null; zuletzt: string | null; wartend: number; auto: boolean; setAuto(v: boolean): void; speichern(): Promise<void>; laden(): Promise<void>; einrichten(): Promise<void>; aufheben(): Promise<void>; vorschau: LadePlan | null; bestaetigen(e: Record<string, 'dashboard' | 'obsidian'>): void; verwerfen(): void; rueckfrage: { ungeladen: number } | null; rueckfrageAntwort(a: 'laden' | 'speichern' | 'abbrechen'): void; meldung: string | null }`

Verhalten (§4, §6.4):
- Buttons „Aus Obsidian laden“ (Badge = `wartend`, `aria-label` mit Zahl) und „In Obsidian speichern“ in der Kopfleiste rechts, Statuszeile darunter („gespeichert 14:32“, „Freigabe nötig“, „nicht eingerichtet“, „Obsidian-Abgleich geht in Chrome oder Edge“). Ohne Einrichtung öffnet ein Klick die Ordnerauswahl.
- Speichern: bei `ungeladen > 0` Rückfrage-Dialog („In Obsidian wurden N Einträge geändert, die noch nicht im Dashboard sind.“ – **Erst laden** (Standard), **Trotzdem speichern**, Abbrechen); danach `verschieben`, `schreiben`, Meldung „N Notizen aktualisiert, N neu, N archiviert“, Protokoll `OBSIDIAN`/`EXPORT`.
- Laden: Vorschau-Dialog gruppiert nach Kategorie wie §4.4 (Änderungen, Neue, Konflikte mit Radio Dashboard/Obsidian, Hinweise; Leeren als „wird geleert“ hervorgehoben); keine Änderungen → Meldung „Keine Änderungen in Obsidian“. Bestätigen → `uebernehmen`, danach automatisch speichern.
- `uebernehmen` in `App.tsx`: `setUsecases`, `setTasksGestempelt(() => s.tasks)` (Folgeaufgaben!), `setVergaben`, `setPartners`, `updatePm({ meilensteine })`, `setOekoprofitCheckups`; neue Aufgaben mit ID `max+1` je Aufgabe und `writeLog('TASKS','CREATE', …)`; je `ProtokollEintrag` `writeLog('OBSIDIAN', aktion, details, { entityType, entityId, beforeJson, afterJson })` plus Sammeleintrag.
- Automatik (Schalter in Einstellungen, `localStorage` `midlight_obsidian_auto`, Standard aus): 30 s nach letzter Änderung von `stand` speichern, nur wenn `hatBerechtigung(h, false)`; bei `ungeladen > 0` nicht speichern, nur `wartend` setzen. Prüfung (nur lesen) beim Start und alle 5 min. Protokolleinträge dürfen die Automatik nicht erneut auslösen (`stand` enthält keine Logs).
- Einstellungen: Abschnitt „Obsidian-Abgleich“ mit Ordnername, letztem Speichern/Laden, „Vault-Ordner wählen …“, Schalter, „Freigabe aufheben“, Kurzerklärung (nur in `MiD-PCT/`, Chrome/Edge).
- Dialoge: Fokusfalle, Esc schließt, `role="dialog"` + `aria-labelledby`, wie vorhandene Modals.

- [ ] **Step 1:** Komponenten und Hook bauen, verdrahten.
- [ ] **Step 2:** `npm test && npm run lint && npm run build` → grün.
- [ ] **Step 3:** Commit `Light: Buttons, Vorschau und Einstellungen für den Obsidian-Abgleich`.

### Task 8: Ende-zu-Ende-Test, Offline-HTML, Doku

**Files:**
- Create: `/tmp/claude-0/s/707371929853/scratchpad/review/obsidian.js`
- Modify: `README.md` (Abschnitt „Obsidian-Abgleich“: Einrichtung, drei Bereiche einer Notiz, neue Aufgaben, Löschen, Verlinken aus eigenen Notizen, Grenzen)

- [ ] **Step 1: E2E-Skript** im Stil von `review/opt.js`. Vor `goto` per `addInitScript` `window.showDirectoryPicker = () => navigator.storage.getDirectory()` setzen; Dateien über OPFS (`navigator.storage.getDirectory()`) in `page.evaluate` lesen/ändern. Prüfungen:
  1. Erster Klick „In Obsidian speichern“ → `MiD-PCT/00 Übersicht.md`, `_Ansichten/Aufgaben.base`, `_System/abgleich.json`, je eine Notiz in `Use Cases/` und `Aufgaben/` vorhanden.
  2. Eigener Text unter einer Aufgaben-Notiz anhängen, `status: erledigt` setzen → nach Neuladen der Seite Badge „1“ am Laden-Button.
  3. Laden → Vorschau zeigt „offen → erledigt“; Übernehmen → Aufgabe im Dashboard erledigt, Protokoll enthält `OBSIDIAN`-Eintrag; Datei enthält eigenen Text weiterhin.
  4. Wiederkehrende Aufgabe in Obsidian erledigt → nach Laden existiert die Folgeaufgabe.
  5. Konflikt: Status in Dashboard und Datei verschieden ändern → Vorschau zeigt Konflikt, Wahl „Obsidian“ wird übernommen.
  6. Neue Datei `Aufgaben/Pressetermin.md` aus Vorlage → nach Laden neue Aufgabe; nach Speichern heißt die Datei `A-<id> Pressetermin.md`, keine Kopie.
  7. Datei ändern, dann „Speichern“ → Rückfrage-Dialog erscheint.
  8. Keine Konsolenfehler.
- [ ] **Step 2:** Build, Datenordner löschen (eigener Befehl), Server auf 3101 starten, `node .../review/obsidian.js` → alle OK. Bisherige Skripte `raster.js`, `charts.js`, `opt.js` (je frischer Server), `light/ablage.js` laufen weiterhin grün.
- [ ] **Step 3: Offline-HTML:** `MiD-PCT_Light_OFFLINE.html` per `file://` öffnen, `isSecureContext && 'showDirectoryPicker' in window` prüfen. Ist es nicht verfügbar, zeigt die Leiste den Hinweis statt Buttons (Test im Skript ergänzen).
- [ ] **Step 4:** README ergänzen; `npm test`, `npm run lint` grün.
- [ ] **Step 5:** Commit `Light: Obsidian-Abgleich getestet und dokumentiert`, Push.
