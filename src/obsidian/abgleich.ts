import type { BezugTyp, Task, TaskBezug } from '../types';
import { neueUid } from '../uid';
import { baueNotiz, liesNotiz, normalisiereText, type NotizTeile } from './notiz';
import {
  TYPEN, dateiname, eintraegeVon, felderAusDashboard, felderAusNotiz, renderNotiz, wendeFelderAn,
  type DashboardStand, type Eintrag, type Felder, type MidTyp, type Verlinker, type Wert,
} from './abbildung';
import { VORLAGE_PFAD, ansichtsDateien, type VaultDatei } from './ansichten';

// ── Manifest ──────────────────────────────────────────────────────────

export const MANIFEST_PFAD = '_System/abgleich.json';

export interface ManifestEintrag { typ: MidTyp; pfad: string; basis: Felder }
export interface Manifest { version: 1; gespeichertAm: string; eintraege: Record<string, ManifestEintrag> }

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** fehlt = keine Datei (noch nie gespeichert, §6.2); unlesbar = Datei da, aber kaputt oder unbekannte Version */
export type ManifestZustand = 'fehlt' | 'lesbar' | 'unlesbar';
export const MANIFEST_UNLESBAR = `Abgleichsdatei ${MANIFEST_PFAD} ist unlesbar – Änderungen in Obsidian können nicht erkannt werden.`;

export function liesManifest(text: string | null): { manifest: Manifest; zustand: ManifestZustand } {
  const leer = (zustand: ManifestZustand) => ({ manifest: { version: 1 as const, gespeichertAm: '', eintraege: {} }, zustand });
  if (text === null) return leer('fehlt');
  let roh: unknown;
  try {
    roh = JSON.parse(text);
  } catch {
    return leer('unlesbar');
  }
  if (!istObjekt(roh) || roh.version !== 1 || !istObjekt(roh.eintraege)) return leer('unlesbar');
  // fromEntries legt eigene Eigenschaften an (kein __proto__-Problem); fehlerhafte Einträge fallen weg
  const eintraege = Object.fromEntries(
    Object.entries(roh.eintraege).flatMap(([uid, e]): [string, ManifestEintrag][] =>
      uid && uid !== '__proto__' && istObjekt(e) && typeof e.typ === 'string' && Object.hasOwn(TYPEN, e.typ) &&
      typeof e.pfad === 'string' && e.pfad && istObjekt(e.basis)
        ? [[uid, { typ: e.typ as MidTyp, pfad: e.pfad, basis: e.basis as Felder }]]
        : []),
  );
  const manifest: Manifest = { version: 1, gespeichertAm: typeof roh.gespeichertAm === 'string' ? roh.gespeichertAm : '', eintraege };
  return { manifest, zustand: 'lesbar' };
}

const eintragVon = (m: Manifest, uid: string): ManifestEintrag | undefined =>
  Object.hasOwn(m.eintraege, uid) ? m.eintraege[uid] : undefined;

// ── Pläne ─────────────────────────────────────────────────────────────

export interface Aenderung { uid: string; typ: MidTyp; id: number; titel: string; pfad: string; feld: string; alt: Wert; neu: Wert }
export interface Konflikt extends Aenderung { dashboard: Wert }
export interface NeueAufgabe { pfad: string; task: Omit<Task, 'id' | 'createdAt'> }
export interface LadePlan { aenderungen: Aenderung[]; konflikte: Konflikt[]; neu: NeueAufgabe[]; hinweise: string[] }
/**
 * Ausführen in dieser Reihenfolge: schreiben (ohne Manifest; Pfade vor dem Verschieben), verschieben, Manifest zuletzt.
 * So trägt eine übernommene Datei ihre Kennung schon, bevor sie umbenannt wird.
 */
export interface SpeicherPlan {
  schreiben: VaultDatei[];
  verschieben: { von: string; nach: string }[];
  manifest: Manifest;
  ungeladen: number;
  zaehler: { neu: number; aktualisiert: number; archiviert: number };
  hinweise: string[];
}
export interface ProtokollEintrag {
  aktion: 'IMPORT' | 'CREATE'; entityType: string; entityId: number; details: string; beforeJson?: string; afterJson?: string;
}

// ── Vault einlesen und Notizen zuordnen ───────────────────────────────

/** uid: bei fehlerhaften Eigenschaften aus der Zeile `mid_uid:` gerettet */
interface Notiz { pfad: string; inhalt: string; teile: NotizTeile; uid: string | null }

// Nie Identität, nie Laden, nie neue Aufgabe
const IGNORIERT = ['_Archiv/', '_System/', '_Vorlagen/', '_Ansichten/'];
const istNotiz = (p: string) => p.endsWith('.md') && p !== '00 Übersicht.md' && !IGNORIERT.some((o) => p.startsWith(o));
const basisname = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.md$/, '');
const name = (e: { typ: MidTyp; id: number; titel: string }) => `${TYPEN[e.typ].kuerzel}-${e.id} „${e.titel}“`;
const KAPUTT = 'Eigenschaften fehlerhaft – übersprungen';

/** ok = Notiz gehört zur Kennung; kaputt = Datei am Manifest-Pfad mit fehlerhaften Eigenschaften */
type Fund = { art: 'ok'; notiz: Notiz } | { art: 'kaputt'; pfad: string };

interface Zuordnung {
  alle: Map<string, string>;
  notizen: Map<string, Notiz>;
  fund: Map<string, Fund>;
  /** Pfade, die einer Kennung gehören (inkl. Kopien) – nie neue Aufgabe */
  belegt: Set<string>;
  hinweise: string[];
}

// YAML kaputt: Kennung trotzdem erkennen, damit die Notiz als kaputt gilt statt als fehlend
function geretteteUid(text: string): string | null {
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!t.startsWith('---\n')) return null;
  const ende = t.indexOf('\n---', 3);
  const m = /^mid_uid:[ \t]*["']?([^\s"']+)["']?[ \t]*$/m.exec(ende < 0 ? t : t.slice(0, ende));
  return m ? m[1] : null;
}

function ordneZu(vault: VaultDatei[], manifest: Manifest, imStand: Set<string>): Zuordnung {
  const z: Zuordnung = { alle: new Map(), notizen: new Map(), fund: new Map(), belegt: new Set(), hinweise: [] };
  const jeUid = new Map<string, Notiz[]>();
  for (const d of vault) {
    z.alle.set(d.pfad, d.inhalt);
    if (!istNotiz(d.pfad)) continue;
    const teile = liesNotiz(d.inhalt);
    const roh = teile.fm.mid_uid;
    const uid = teile.fmFehler
      ? geretteteUid(d.inhalt)
      : (typeof roh === 'string' || typeof roh === 'number') && String(roh).trim() ? String(roh).trim() : null;
    const n: Notiz = { pfad: d.pfad, inhalt: d.inhalt, teile, uid };
    z.notizen.set(d.pfad, n);
    if (uid) jeUid.set(uid, [...(jeUid.get(uid) ?? []), n]);
  }
  // Doppelte Kennung: Datei am Manifest-Pfad gilt, sonst der erste lesbare, sonst der erste Pfad
  for (const [uid, liste] of jeUid) {
    const mp = eintragVon(manifest, uid)?.pfad;
    const sortiert = [...liste].sort((a, b) => (a.pfad < b.pfad ? -1 : a.pfad > b.pfad ? 1 : 0));
    const sieger = sortiert.find((n) => n.pfad === mp) ?? sortiert.find((n) => !n.teile.fmFehler) ?? sortiert[0];
    z.fund.set(uid, sieger.teile.fmFehler ? { art: 'kaputt', pfad: sieger.pfad } : { art: 'ok', notiz: sieger });
    for (const n of sortiert) {
      z.belegt.add(n.pfad);
      // kaputte Kopien meldet die Schleife unten
      if (n !== sieger && !n.teile.fmFehler) z.hinweise.push(`${n.pfad}: doppelte Kennung – Kopie wird ignoriert`);
    }
  }
  // Ohne Kennungstreffer: Datei am Manifest-Pfad, wenn sie keiner anderen Kennung gehört
  const uids = [...imStand, ...Object.keys(manifest.eintraege).filter((u) => !imStand.has(u))];
  for (const uid of uids) {
    if (z.fund.has(uid)) continue;
    const mp = eintragVon(manifest, uid)?.pfad;
    const n = mp ? z.notizen.get(mp) : undefined;
    if (!n || n.uid !== null || z.belegt.has(n.pfad)) continue;
    z.belegt.add(n.pfad);
    z.fund.set(uid, n.teile.fmFehler ? { art: 'kaputt', pfad: n.pfad } : { art: 'ok', notiz: n });
  }
  // Kaputte Dateien, die keinem Dashboard-Eintrag zugeordnet sind, nur melden
  const benannt = new Set([...imStand].map((u) => z.fund.get(u)).flatMap((f) => (f?.art === 'kaputt' ? [f.pfad] : [])));
  for (const n of z.notizen.values()) {
    if (n.teile.fmFehler && !benannt.has(n.pfad)) z.hinweise.push(`${n.pfad}: ${KAPUTT}`);
  }
  return z;
}

const nieGespeichert = (uid: string, m: Manifest, z: Zuordnung) => !eintragVon(m, uid) && !z.fund.has(uid);

// ── Vergleich ─────────────────────────────────────────────────────────

const istLeer = (w: unknown) => w === null || w === undefined || w === '' || (Array.isArray(w) && w.length === 0);

function gleich(a: unknown, b: unknown): boolean {
  if (istLeer(a) || istLeer(b)) return istLeer(a) && istLeer(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => gleich(x, b[i]));
  }
  if (typeof a === 'string' && typeof b === 'string') return normalisiereText(a) === normalisiereText(b);
  // Altdaten: Zahl als Text im Dashboard
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return a === b;
}

// ── Laden ─────────────────────────────────────────────────────────────

export function planeLaden(stand: DashboardStand, vault: VaultDatei[], manifest: Manifest, zustand: ManifestZustand = 'lesbar'): LadePlan {
  const eintraege = eintraegeVon(stand);
  const z = ordneZu(vault, manifest, new Set(eintraege.map((e) => e.uid)));
  // Ohne lesbare Basis wird nichts geladen; das soll man sehen statt „keine Änderungen“
  const plan: LadePlan = { aenderungen: [], konflikte: [], neu: [], hinweise: [...(zustand === 'unlesbar' ? [MANIFEST_UNLESBAR] : []), ...z.hinweise] };

  for (const e of eintraege) {
    const m = eintragVon(manifest, e.uid);
    const f = z.fund.get(e.uid);
    if (f?.art === 'kaputt') {
      plan.hinweise.push(`${name(e)}: ${KAPUTT}`);
      continue;
    }
    if (!f) {
      if (m) plan.hinweise.push(`${name(e)}: Notiz fehlt im Vault – bleibt im Dashboard erhalten`);
      continue;
    }
    if (f.notiz.teile.markenFehler) plan.hinweise.push(`${name(e)}: Markierungen beschädigt – Notizen-Bereich ignoriert`);
    // Ohne Basis kein Laden: lieber nichts übernehmen als falsch übernehmen
    if (!m) continue;
    const vault = felderAusNotiz(e.typ, f.notiz.teile);
    const dash = felderAusDashboard(e);
    const basis = m.basis;
    for (const feld of TYPEN[e.typ].aenderbar) {
      if (!(feld in vault.felder) || !Object.hasOwn(basis, feld)) continue;
      const neu = vault.felder[feld];
      if (gleich(neu, basis[feld]) || gleich(dash[feld], neu)) continue;
      const kopf = { uid: e.uid, typ: e.typ, id: e.id, titel: e.titel, pfad: f.notiz.pfad, feld, neu };
      if (gleich(dash[feld], basis[feld])) plan.aenderungen.push({ ...kopf, alt: dash[feld] });
      else plan.konflikte.push({ ...kopf, alt: basis[feld] as Wert, dashboard: dash[feld] });
    }
    for (const feld of vault.leer) {
      if (!istLeer(basis[feld])) plan.hinweise.push(`${name(e)}: ${feld} ist leer – bleibt unverändert`);
    }
    for (const [feld, roh] of Object.entries(vault.ungueltig)) {
      if (String(roh) !== String(basis[feld])) plan.hinweise.push(`${name(e)}: ${feld}: „${String(roh)}“ ist kein gültiger Wert – ignoriert`);
    }
  }

  plan.neu = neueAufgaben(stand, eintraege, manifest, z, plan.hinweise);
  return plan;
}

const BEZUG_TYPEN: readonly string[] = ['usecase', 'vergabe', 'rechnung', 'partner', 'oekoprofit', 'meilenstein'] satisfies BezugTyp[];

const flach = (x: unknown): unknown[] => (Array.isArray(x) ? x.flatMap(flach) : x === null || x === undefined ? [] : [x]);

// "[[Name|Alias]]", [[Name]] (YAML: verschachtelte Liste) oder Klartext → Name
function linkNamen(roh: unknown): string[] {
  return flach(roh).flatMap((x) => {
    const s = String(x).trim();
    const links = [...s.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
    return (links.length ? links : [s])
      .map((l) => basisname(l.split('|')[0].split('#')[0].trim()).trim())
      .filter(Boolean);
  });
}

function neueAufgaben(stand: DashboardStand, eintraege: Eintrag[], manifest: Manifest, z: Zuordnung, hinweise: string[]): NeueAufgabe[] {
  // quelle gilt nur, solange die Aufgabe noch nie im Vault stand (§5.4: einmalig)
  const geladen = new Set(stand.tasks.filter((t) => !t.uid || nieGespeichert(t.uid, manifest, z)).map((t) => t.quelle).filter(Boolean));
  // Notiznamen → Kennung, aus Manifest-Pfaden und gefundenen Notizen
  const zuUid = new Map<string, string>();
  for (const [uid, m] of Object.entries(manifest.eintraege)) zuUid.set(basisname(m.pfad).toLowerCase(), uid);
  for (const [uid, f] of z.fund) if (f.art === 'ok') zuUid.set(basisname(f.notiz.pfad).toLowerCase(), uid);
  const proUid = new Map(eintraege.map((e) => [e.uid, e]));

  const neu: NeueAufgabe[] = [];
  for (const n of z.notizen.values()) {
    if (!n.pfad.startsWith('Aufgaben/') || n.uid !== null || n.teile.fmFehler || z.belegt.has(n.pfad)) continue;
    if (geladen.has(`obsidian:${n.pfad}`)) continue; // schon geladen, wartet aufs Umbenennen
    const nf = felderAusNotiz('aufgabe', n.teile);
    const titel = typeof nf.felder.titel === 'string' ? nf.felder.titel : basisname(n.pfad);
    const vor = `Neue Aufgabe „${titel}“`;
    if (n.teile.markenFehler) hinweise.push(`${vor}: Markierungen beschädigt – Notizen-Bereich ignoriert`);
    for (const [feld, roh] of Object.entries(nf.ungueltig)) hinweise.push(`${vor}: ${feld}: „${String(roh)}“ ist kein gültiger Wert – ignoriert`);

    const bezuege: TaskBezug[] = [];
    for (const l of linkNamen(n.teile.fm.bezuege)) {
      const uid = zuUid.get(l.toLowerCase());
      const e = uid ? proUid.get(uid) : undefined;
      if (!e) hinweise.push(`${vor}: Bezug „${l}“ nicht gefunden – ignoriert`);
      else if (!BEZUG_TYPEN.includes(e.typ)) hinweise.push(`${vor}: Bezug „${l}“ ist eine Aufgabe – ignoriert`);
      else if (!bezuege.some((b) => b.typ === e.typ && b.id === e.id)) bezuege.push({ typ: e.typ as BezugTyp, id: e.id });
    }
    const leer: Omit<Task, 'id' | 'createdAt'> = {
      uid: neueUid(), title: titel, description: '', dueDate: null, status: 'offen', priority: 'mittel',
      kategorien: [], bezuege, quelle: `obsidian:${n.pfad}`,
    };
    neu.push({ pfad: n.pfad, task: wendeFelderAn('aufgabe', leer, nf.felder) });
  }
  return neu;
}

// ── Speichern ─────────────────────────────────────────────────────────

interface Ziel { e: Eintrag; von: string | null; nach: string; alt: string | null }

export function planeSpeichern(stand: DashboardStand, vault: VaultDatei[], manifest: Manifest, jetztISO: string): SpeicherPlan {
  const eintraege = eintraegeVon(stand);
  const imStand = new Set(eintraege.map((e) => e.uid));
  const z = ordneZu(vault, manifest, imStand);
  const plan: SpeicherPlan = {
    schreiben: [], verschieben: [], manifest: { version: 1, gespeichertAm: jetztISO, eintraege: {} },
    ungeladen: 0, zaehler: { neu: 0, aktualisiert: 0, archiviert: 0 }, hinweise: [...z.hinweise],
  };
  const lade = planeLaden(stand, vault, manifest);
  plan.ungeladen = lade.aenderungen.length + lade.konflikte.length + lade.neu.length;
  const behalte = (uid: string) => {
    const alt = eintragVon(manifest, uid);
    if (alt) plan.manifest.eintraege[uid] = alt;
  };

  // Belegte Namen ohne Groß-/Kleinschreibung (Windows); nie eine vorhandene Datei überschreiben
  const vergeben = new Set([...z.alle.keys()].map((p) => p.toLowerCase()));
  const reserviere = (wunsch: string) => {
    const punkt = wunsch.lastIndexOf('.');
    let p = wunsch;
    for (let i = 2; vergeben.has(p.toLowerCase()); i++) p = `${wunsch.slice(0, punkt)} (${i})${wunsch.slice(punkt)}`;
    vergeben.add(p.toLowerCase());
    return p;
  };

  // 1. Jedem Eintrag seinen Pfad zuweisen
  const ziele: Ziel[] = [];
  const namen = new Map<string, string>();
  const uebernommen = new Set<string>();
  for (const e of eintraege) {
    const f = z.fund.get(e.uid);
    if (f?.art === 'kaputt') {
      plan.hinweise.push(`${name(e)}: ${KAPUTT}`);
      namen.set(`${e.typ}:${e.id}`, basisname(f.pfad));
      behalte(e.uid);
      continue;
    }
    let ziel: Ziel;
    if (f) ziel = { e, von: f.notiz.pfad, nach: f.notiz.pfad, alt: f.notiz.inhalt };
    else {
      // aus Obsidian angelegte Aufgabe: ihre Datei wird diese Notiz und bekommt den festen Namen
      const q = e.typ === 'aufgabe' ? (e.quelle as Task).quelle : undefined;
      const qp = q?.startsWith('obsidian:') ? q.slice('obsidian:'.length) : null;
      const qn = qp ? z.notizen.get(qp) : undefined;
      const kanonisch = `${TYPEN[e.typ].ordner}/${dateiname(e)}.md`;
      if (qn && qn.uid === null && !z.belegt.has(qn.pfad) && !uebernommen.has(qn.pfad) && nieGespeichert(e.uid, manifest, z)) {
        uebernommen.add(qn.pfad);
        if (qn.teile.fmFehler) { // Hinweis zum Pfad kommt aus ordneZu
          namen.set(`${e.typ}:${e.id}`, basisname(qn.pfad));
          behalte(e.uid);
          continue;
        }
        // hat sie den festen Namen schon, bleibt sie, wo sie ist (sonst „ (2)“ gegen sich selbst)
        const nach = qn.pfad.toLowerCase() === kanonisch.toLowerCase() ? qn.pfad : reserviere(kanonisch);
        ziel = { e, von: qn.pfad, nach, alt: qn.inhalt };
      } else ziel = { e, von: null, nach: reserviere(kanonisch), alt: null };
    }
    ziele.push(ziel);
    namen.set(`${e.typ}:${e.id}`, basisname(ziel.nach));
  }
  const link: Verlinker = (typ, id) => namen.get(`${typ}:${id}`) ?? null;

  // 2. Notizen bauen; nur Geändertes schreiben
  for (const { e, von, nach, alt } of ziele) {
    let inhalt: string;
    try {
      inhalt = baueNotiz({ alt, ...renderNotiz(e, stand, link) });
    } catch (err) {
      plan.hinweise.push(`${name(e)}: ${err instanceof Error ? err.message : String(err)} – übersprungen`);
      behalte(e.uid);
      continue;
    }
    if (von && von !== nach) plan.verschieben.push({ von, nach });
    if (alt === null) plan.zaehler.neu++;
    if (alt === null || inhalt !== alt) {
      // vorhandene Datei am alten Pfad schreiben, verschoben wird danach
      plan.schreiben.push({ pfad: von ?? nach, inhalt });
      if (alt !== null) plan.zaehler.aktualisiert++;
    }
    plan.manifest.eintraege[e.uid] = { typ: e.typ, pfad: nach, basis: felderAusDashboard(e) };
  }

  // 3. Im Dashboard gelöscht → ins Archiv verschieben (Inhalt bleibt unverändert)
  for (const [uid, f] of z.fund) {
    if (imStand.has(uid)) continue;
    if (f.art === 'kaputt') {
      behalte(uid);
      continue;
    }
    plan.verschieben.push({ von: f.notiz.pfad, nach: reserviere(`_Archiv/${basisname(f.notiz.pfad)}.md`) });
    plan.zaehler.archiviert++;
  }

  // 4. Ansichten bei Änderung, Manifest immer und zuletzt
  // Vorlage nur, wenn sie fehlt: eigene Anpassungen bleiben
  for (const d of ansichtsDateien(stand, jetztISO)) {
    const vorhanden = z.alle.get(d.pfad);
    if (d.pfad === VORLAGE_PFAD ? vorhanden === undefined : vorhanden !== d.inhalt) plan.schreiben.push(d);
  }
  plan.schreiben.push({ pfad: MANIFEST_PFAD, inhalt: `${JSON.stringify(plan.manifest, null, 2)}\n` });
  return plan;
}

// ── Übernehmen ────────────────────────────────────────────────────────

type ListenSchluessel = 'usecases' | 'tasks' | 'vergaben' | 'partners' | 'meilensteine' | 'oekoprofit' | 'rechnungen';
const LISTE: Record<MidTyp, ListenSchluessel> = {
  usecase: 'usecases', aufgabe: 'tasks', vergabe: 'vergaben', partner: 'partners',
  meilenstein: 'meilensteine', oekoprofit: 'oekoprofit', rechnung: 'rechnungen',
};

/** entityType im Änderungslog: dieselben Bezeichnungen wie das übrige Dashboard (UseCase, Vergabe, Rechnungsbeleg …) */
export const ENTITY_TYP: Record<MidTyp, string> = {
  usecase: 'UseCase', aufgabe: 'Task', vergabe: 'Vergabe', partner: 'Partner',
  meilenstein: 'Meilenstein', oekoprofit: 'OekoprofitCheckup', rechnung: 'Rechnungsbeleg',
};

const zeige = (w: unknown): string => {
  if (istLeer(w)) return 'leer';
  const s = Array.isArray(w) ? w.join(', ') : String(w);
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 60 ? `${t.slice(0, 59)}…` : t;
};

export function wendeLadenAn(
  stand: DashboardStand, plan: LadePlan, entscheidungen: Record<string, 'dashboard' | 'obsidian'>,
): { stand: DashboardStand; protokoll: ProtokollEintrag[]; neueAufgaben: NeueAufgabe[] } {
  const je = new Map<string, { typ: MidTyp; vorher: Felder; nachher: Felder }>();
  const nimm = (a: Aenderung, vorher: Wert) => {
    const x = je.get(a.uid) ?? { typ: a.typ, vorher: {}, nachher: {} };
    x.vorher[a.feld] = vorher;
    x.nachher[a.feld] = a.neu;
    je.set(a.uid, x);
  };
  for (const a of plan.aenderungen) nimm(a, a.alt);
  // Konflikt ohne Entscheidung: Dashboard bleibt, das folgende Speichern überschreibt den Vault
  for (const k of plan.konflikte) if (entscheidungen[`${k.uid}:${k.feld}`] === 'obsidian') nimm(k, k.dashboard);

  const neu: DashboardStand = { ...stand };
  const protokoll: ProtokollEintrag[] = [];
  for (const [uid, x] of je) {
    const schluessel = LISTE[x.typ];
    const liste = neu[schluessel] as { id: number; uid?: string }[];
    const i = liste.findIndex((o) => o.uid === uid);
    if (i < 0) continue;
    const kopie = [...liste];
    kopie[i] = wendeFelderAn(x.typ, liste[i], x.nachher);
    (neu as unknown as Record<ListenSchluessel, unknown[]>)[schluessel] = kopie;
    protokoll.push({
      aktion: 'IMPORT', entityType: ENTITY_TYP[x.typ], entityId: liste[i].id,
      details: `Aus Obsidian übernommen: ${Object.keys(x.nachher).map((f) => `${f} ${zeige(x.vorher[f])} → ${zeige(x.nachher[f])}`).join(', ')}`,
      beforeJson: JSON.stringify(x.vorher), afterJson: JSON.stringify(x.nachher),
    });
  }
  return { stand: neu, protokoll, neueAufgaben: plan.neu };
}
