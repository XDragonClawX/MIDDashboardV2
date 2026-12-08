// Reine Hilfen für die Obsidian-Oberfläche (Vorschau, Status, Meldungen).
import { datumDE } from '../dokument';
import { RHYTHMUS_LABEL } from '../wiederholung';
import type { Rhythmus } from '../types';
import { TYPEN, type MidTyp, type Wert } from './abbildung';
import type { Aenderung, Konflikt, LadePlan, Manifest, ManifestZustand, NeueAufgabe, SpeicherPlan } from './abgleich';

export type ObsidianStatus = 'nicht-unterstuetzt' | 'nicht-eingerichtet' | 'freigabe-noetig' | 'bereit' | 'arbeitet';
export type Entscheidungen = Record<string, 'dashboard' | 'obsidian'>;
export interface Zuletzt { gespeichert?: string; geladen?: string }
/** Warum die Automatik pausiert */
export type Pause = 'archiv' | 'abgleichsdatei';
export type Rueckfrage = { art: 'abgleichsdatei' | 'ungeladen' | 'archiv'; anzahl: number };

export const FELD_LABEL: Record<string, string> = {
  status: 'Status', reifegrad: 'Reifegrad', deadline: 'Deadline', erfolgswahrscheinlichkeit: 'Erfolgswahrscheinlichkeit',
  notizen: 'Notizen', titel: 'Titel', prioritaet: 'Priorität', frist: 'Frist', kategorien: 'Kategorien',
  wiederholung: 'Wiederholung', abgabefrist: 'Abgabefrist', datum: 'Datum', erledigt: 'Erledigt',
};

const DATUMSFELDER = ['frist', 'deadline', 'abgabefrist', 'datum'];
const istLeer = (w: unknown) => w === null || w === undefined || w === '' || (Array.isArray(w) && w.length === 0);

export const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

/** Wert für die Anzeige: Datum DE, ja/nein, Listen mit Komma, leer „—“, lange Texte gekürzt. */
export function zeigeWert(feld: string, w: Wert | undefined): string {
  if (istLeer(w)) return '—';
  if (typeof w === 'boolean') return w ? 'ja' : 'nein';
  if (Array.isArray(w)) return w.join(', ');
  if (typeof w === 'number') return feld === 'erfolgswahrscheinlichkeit' ? `${w} %` : String(w);
  const s = String(w);
  if (DATUMSFELDER.includes(feld) && /^\d{4}-\d{2}-\d{2}/.test(s)) return datumDE(s);
  if (feld === 'wiederholung' && Object.hasOwn(RHYTHMUS_LABEL, s)) return RHYTHMUS_LABEL[s as Rhythmus];
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 80 ? `${t.slice(0, 79)}…` : t;
}

export const eintragName = (a: { typ: MidTyp; id: number; titel: string }) => `${TYPEN[a.typ].kuerzel}-${a.id} „${a.titel}“`;

export interface VorschauFeld { feld: string; label: string; alt: string; neu: string; geleert: boolean }
export interface VorschauEintrag { uid: string; name: string; felder: VorschauFeld[] }
export interface VorschauGruppe { typ: MidTyp; label: string; eintraege: VorschauEintrag[]; neu: NeueAufgabe[] }

export function vorschauFeld(a: Aenderung): VorschauFeld {
  return {
    feld: a.feld, label: FELD_LABEL[a.feld] ?? a.feld, alt: zeigeWert(a.feld, a.alt),
    neu: istLeer(a.neu) ? 'wird geleert' : zeigeWert(a.feld, a.neu), geleert: istLeer(a.neu),
  };
}

/** Änderungen je Kategorie (Reihenfolge wie TYPEN), Felder je Eintrag gebündelt; neue Aufgaben bei „Aufgaben“. */
export function gruppiereVorschau(plan: LadePlan): VorschauGruppe[] {
  return (Object.keys(TYPEN) as MidTyp[]).flatMap((typ) => {
    const eintraege: VorschauEintrag[] = [];
    for (const a of plan.aenderungen.filter((x) => x.typ === typ)) {
      let e = eintraege.find((x) => x.uid === a.uid);
      if (!e) eintraege.push((e = { uid: a.uid, name: eintragName(a), felder: [] }));
      e.felder.push(vorschauFeld(a));
    }
    const neu = typ === 'aufgabe' ? plan.neu : [];
    return eintraege.length || neu.length ? [{ typ, label: TYPEN[typ].ordner, eintraege, neu }] : [];
  });
}

export const konfliktSchluessel = (k: Konflikt) => `${k.uid}:${k.feld}`;

/** Alles, was die Vorschau anbietet (Felder, Konflikte, neue Aufgaben). */
export const ladeAnzahl = (p: LadePlan) => p.aenderungen.length + p.konflikte.length + p.neu.length;

/** Was mit den Entscheidungen tatsächlich übernommen wird. */
export const uebernahmeAnzahl = (p: LadePlan, e: Entscheidungen) =>
  p.aenderungen.length + p.neu.length + p.konflikte.filter((k) => e[konfliktSchluessel(k)] === 'obsidian').length;

/** Konflikte, die beim Bestätigen für das Dashboard entschieden wurden: Schlüssel → damaliger Obsidian-Wert. */
export function dashboardEntscheidungen(p: LadePlan, e: Entscheidungen): Record<string, Wert> {
  return Object.fromEntries(p.konflikte.filter((k) => e[konfliktSchluessel(k)] !== 'obsidian').map((k) => [konfliktSchluessel(k), k.neu]));
}

/** Plan ohne bereits entschiedene Felder – nur wenn der Obsidian-Wert seither gleich geblieben ist. */
export function ohneEntschiedene(p: LadePlan, entschieden: Record<string, Wert>): LadePlan {
  const offen = (a: Aenderung) => {
    const key = `${a.uid}:${a.feld}`;
    return !Object.hasOwn(entschieden, key) || JSON.stringify(entschieden[key]) !== JSON.stringify(a.neu);
  };
  return { ...p, aenderungen: p.aenderungen.filter(offen), konflikte: p.konflikte.filter(offen) };
}

/** Auswahl nur für Konflikte, die es im (neuen) Plan noch gibt. */
export function behalteWahl(p: LadePlan, e: Entscheidungen): Entscheidungen {
  const da = new Set(p.konflikte.map(konfliktSchluessel));
  return Object.fromEntries(Object.entries(e).filter(([k]) => da.has(k)));
}

export function ladeProtokoll(p: LadePlan, e: Entscheidungen): string {
  const fuerObsidian = p.konflikte.filter((k) => e[konfliktSchluessel(k)] === 'obsidian').length;
  const n = uebernahmeAnzahl(p, e);
  const teile = [anzahl(p.aenderungen.length + fuerObsidian, 'Feld', 'Felder'), anzahl(p.neu.length, 'neue Aufgabe', 'neue Aufgaben')];
  if (p.konflikte.length) teile.push(`${anzahl(p.konflikte.length, 'Konflikt', 'Konflikte')}, davon ${fuerObsidian} für Obsidian entschieden`);
  return `${anzahl(n, 'Änderung', 'Änderungen')} aus Obsidian übernommen (${teile.join(', ')})`;
}

export const speicherText = (z: SpeicherPlan['zaehler']) =>
  `${z.aktualisiert} Notizen aktualisiert, ${z.neu} neu, ${z.archiviert} archiviert`;

/** Nichts zu tun: keine Verschiebung, nur das Manifest, und dessen Einträge sind gleich. */
export function istUnveraendert(plan: SpeicherPlan, alt: Manifest): boolean {
  return plan.verschieben.length === 0 && plan.schreiben.length === 1 &&
    JSON.stringify(plan.manifest.eintraege) === JSON.stringify(alt.eintraege);
}

export interface SpeicherLage {
  zustand: ManifestZustand;
  /** ungeladene Änderungen, wie sie für diese Prüfung zählen */
  ungeladen: number;
  archiviert: number;
  unveraendert: boolean;
}
export interface SpeicherFreigaben {
  automatisch?: boolean;
  /** „Trotzdem speichern“ trotz unlesbarer Abgleichsdatei */
  abgleichsdateiOk?: boolean;
  /** false nach „Trotzdem speichern“ und nach dem Laden */
  pruefeUngeladen?: boolean;
  /** bestätigte Zahl zu archivierender Notizen */
  archivOk?: number;
}
export type SpeicherSchritt =
  | { art: 'pause'; grund: Pause }
  | { art: 'warten'; anzahl: number }
  | { art: 'rueckfrage'; frage: Rueckfrage }
  | { art: 'aktuell' }
  | { art: 'ausfuehren' };

/** Was Speichern als Nächstes tut. Die Automatik fragt nie, überschreibt nie und archiviert nie. */
export function speicherSchritt(l: SpeicherLage, f: SpeicherFreigaben): SpeicherSchritt {
  if (f.automatisch) {
    if (l.zustand === 'unlesbar') return { art: 'pause', grund: 'abgleichsdatei' };
    if (l.ungeladen > 0) return { art: 'warten', anzahl: l.ungeladen };
    if (l.archiviert > 0) return { art: 'pause', grund: 'archiv' };
  } else {
    if (l.zustand === 'unlesbar' && !f.abgleichsdateiOk) return { art: 'rueckfrage', frage: { art: 'abgleichsdatei', anzahl: 0 } };
    if ((f.pruefeUngeladen ?? true) && l.ungeladen > 0) return { art: 'rueckfrage', frage: { art: 'ungeladen', anzahl: l.ungeladen } };
    if (l.archiviert > (f.archivOk ?? 0)) return { art: 'rueckfrage', frage: { art: 'archiv', anzahl: l.archiviert } };
  }
  return l.unveraendert ? { art: 'aktuell' } : { art: 'ausfuehren' };
}

/** „14:32“ am selben Tag, sonst „07.12. 14:32“. */
export function zeitDE(iso: string, jetzt: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const zwei = (n: number) => String(n).padStart(2, '0');
  const uhr = `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
  return d.toDateString() === jetzt.toDateString() ? uhr : `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}. ${uhr}`;
}

export function statusZeile(status: ObsidianStatus, zuletzt: Zuletzt, pause: Pause | null, jetzt: Date = new Date()): string {
  switch (status) {
    case 'nicht-unterstuetzt': return 'Obsidian-Abgleich geht in Chrome oder Edge';
    case 'nicht-eingerichtet': return 'Obsidian · nicht eingerichtet';
    case 'freigabe-noetig': return 'Obsidian · Freigabe nötig';
    case 'arbeitet': return 'Obsidian · arbeitet …';
    case 'bereit':
      if (pause === 'abgleichsdatei') return 'Automatik pausiert – Abgleichsdatei unlesbar';
      if (pause === 'archiv') return 'Automatik pausiert – bitte manuell speichern';
      return zuletzt.gespeichert ? `Obsidian · gespeichert ${zeitDE(zuletzt.gespeichert, jetzt)}` : 'Obsidian · bereit';
  }
}

export function liesZuletzt(text: string | null): Zuletzt {
  try {
    const roh: unknown = text ? JSON.parse(text) : null;
    if (typeof roh !== 'object' || roh === null) return {};
    const r = roh as Record<string, unknown>;
    return {
      ...(typeof r.gespeichert === 'string' ? { gespeichert: r.gespeichert } : {}),
      ...(typeof r.geladen === 'string' ? { geladen: r.geladen } : {}),
    };
  } catch {
    return {};
  }
}
