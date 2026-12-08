import { datumDE } from '../dokument';
import type { Kontakt, Meilenstein } from '../pmDaten';
import type { OekoprofitCheckup, Partner, Rechnungsbeleg, Rhythmus, Task, UCNotiz, UseCase, Vergabe } from '../types';
import type { WirkungDaten } from '../wirkung';
import { normalisiereText, type NotizTeile } from './notiz';

export type MidTyp = 'usecase' | 'aufgabe' | 'vergabe' | 'partner' | 'meilenstein' | 'oekoprofit' | 'rechnung';

export interface DashboardStand {
  usecases: UseCase[];
  tasks: Task[];
  vergaben: Vergabe[];
  partners: Partner[];
  meilensteine: Meilenstein[];
  oekoprofit: OekoprofitCheckup[];
  rechnungen: Rechnungsbeleg[];
  kontakte: Kontakt[];
  ucNotes: Record<number, UCNotiz[]>;
  wirkung: WirkungDaten;
}

export type Wert = string | number | boolean | string[] | null;
export type Felder = Record<string, Wert>;

export interface TypDef {
  typ: MidTyp;
  kuerzel: string;
  ordner: string;
  tag: string;
  aenderbar: string[];
  leerbar: string[];
}

const def = (typ: MidTyp, kuerzel: string, ordner: string, aenderbar: string[], leerbar: string[] = []): TypDef => ({
  typ, kuerzel, ordner, tag: `mid-pct/${typ}`, aenderbar, leerbar,
});

export const TYPEN: Record<MidTyp, TypDef> = {
  usecase: def('usecase', 'UC', 'Use Cases', ['status', 'reifegrad', 'deadline', 'erfolgswahrscheinlichkeit', 'notizen'], ['deadline']),
  aufgabe: def('aufgabe', 'A', 'Aufgaben', ['titel', 'status', 'prioritaet', 'frist', 'kategorien', 'wiederholung', 'notizen'], ['frist', 'kategorien', 'wiederholung']),
  vergabe: def('vergabe', 'V', 'Vergaben', ['status', 'abgabefrist', 'notizen'], ['abgabefrist']),
  partner: def('partner', 'P', 'Partner', ['status', 'notizen']),
  meilenstein: def('meilenstein', 'M', 'Meilensteine', ['datum', 'erledigt']),
  oekoprofit: def('oekoprofit', 'OP', 'Ökoprofit', ['status', 'notizen']),
  rechnung: def('rechnung', 'R', 'Rechnungen', []),
};

export interface Eintrag {
  typ: MidTyp;
  uid: string;
  id: number;
  titel: string;
  quelle: object;
}

export type Verlinker = (typ: MidTyp, id: number) => string | null;

// Einträge ohne uid werden übersprungen (kommen erst nach ergaenzeUids)
export function eintraegeVon(s: DashboardStand): Eintrag[] {
  const aus = <T extends { id: number; uid?: string }>(typ: MidTyp, liste: T[], titel: (x: T) => string): Eintrag[] =>
    liste.flatMap((x) => (x.uid ? [{ typ, uid: x.uid, id: x.id, titel: titel(x), quelle: x }] : []));
  return [
    ...aus('usecase', s.usecases, (x) => x.titel),
    ...aus('aufgabe', s.tasks, (x) => x.title),
    ...aus('vergabe', s.vergaben, (x) => x.titel),
    ...aus('partner', s.partners, (x) => x.name),
    ...aus('meilenstein', s.meilensteine, (x) => x.titel),
    ...aus('oekoprofit', s.oekoprofit, (x) => x.startupName),
    ...aus('rechnung', s.rechnungen, (x) => `${x.rechnungssteller} ${x.rechnungsnummer}`.trim()),
  ];
}

const MAX_NAME = 80;

export function dateiname(e: Eintrag): string {
  const titel = e.titel.replace(/[\\/:*?"<>|#^[\]%\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim();
  const basis = `${TYPEN[e.typ].kuerzel}-${e.id}`;
  return (titel ? `${basis} ${titel}` : basis).slice(0, MAX_NAME).replace(/[\s.]+$/, '');
}

// ── Auswahllisten und Prüfung beim Laden ──────────────────────────────

const UC_STATUS: UseCase['status'][] = ['Pipeline', 'in Prüfung', 'in Vorbereitung', 'aktiv', 'kritisch', 'abgeschlossen'];
const REIFEGRAD = ['Idee', 'Konzept', 'Prototyp', 'Pilotbetrieb', 'Produktiv', 'Skalierung'];
const TASK_STATUS: Task['status'][] = ['offen', 'in_bearbeitung', 'erledigt'];
const PRIO: Task['priority'][] = ['niedrig', 'mittel', 'hoch'];
const RHYTHMUS: Rhythmus[] = ['woechentlich', 'zweiwoechentlich', 'monatlich', 'quartalsweise', 'jaehrlich'];
const VERGABE_STATUS: Vergabe['status'][] = ['Vorbereitung', 'Veröffentlichung', 'Angebotsphase', 'Prüfung', 'Zuschlag', 'abgeschlossen'];
const PARTNER_STATUS: Partner['status'][] = ['in Kontakt', 'aktiv', 'Pilot läuft', 'Vorbereitung', 'abgeschlossen', 'abgelehnt'];
const OEKO_STATUS: OekoprofitCheckup['status'][] = ['Geplant', 'In Beratung', 'Reporting offen', 'Abgeschlossen'];

type Spez = { art: 'text' | 'datum' | 'zahl' | 'bool' | 'liste' } | { art: 'auswahl'; werte: readonly string[] };
const TEXT: Spez = { art: 'text' };
const DATUM: Spez = { art: 'datum' };
const auswahl = (werte: readonly string[]): Spez => ({ art: 'auswahl', werte });

const SPEZ: Record<MidTyp, Record<string, Spez>> = {
  usecase: { status: auswahl(UC_STATUS), reifegrad: auswahl(REIFEGRAD), deadline: DATUM, erfolgswahrscheinlichkeit: { art: 'zahl' }, notizen: TEXT },
  aufgabe: {
    titel: TEXT, status: auswahl(TASK_STATUS), prioritaet: auswahl(PRIO), frist: DATUM, kategorien: { art: 'liste' },
    wiederholung: auswahl(RHYTHMUS), notizen: TEXT,
  },
  vergabe: { status: auswahl(VERGABE_STATUS), abgabefrist: DATUM, notizen: TEXT },
  partner: { status: auswahl(PARTNER_STATUS), notizen: TEXT },
  meilenstein: { datum: DATUM, erledigt: { art: 'bool' } },
  oekoprofit: { status: auswahl(OEKO_STATUS), notizen: TEXT },
  rechnung: {},
};

// Vault-Name → Eigenschaft im Dashboard
const EIGENSCHAFT: Record<MidTyp, Record<string, string>> = {
  usecase: {},
  aufgabe: { titel: 'title', prioritaet: 'priority', frist: 'dueDate', notizen: 'description' },
  vergabe: { abgabefrist: 'abgabeFrist' },
  partner: {},
  meilenstein: {},
  oekoprofit: {},
  rechnung: {},
};

const UNGUELTIG = Symbol('ungueltig');

// undefined = leer, UNGUELTIG = Wert nicht zulässig
function pruefe(spez: Spez, roh: unknown): Wert | undefined | typeof UNGUELTIG {
  if (roh === undefined || roh === null) return undefined;
  switch (spez.art) {
    case 'text': {
      const t = normalisiereText(String(roh));
      return t === '' ? undefined : t;
    }
    case 'auswahl': {
      const t = String(roh).trim();
      return t === '' ? undefined : spez.werte.includes(t) ? t : UNGUELTIG;
    }
    case 'datum': {
      const t = String(roh).trim();
      if (t === '') return undefined;
      const d = new Date(`${t}T00:00:00Z`);
      return /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : UNGUELTIG;
    }
    case 'zahl': {
      if (typeof roh === 'string' && roh.trim() === '') return undefined;
      const n = typeof roh === 'number' ? roh : typeof roh === 'string' ? Number(roh) : NaN;
      return Number.isFinite(n) && n >= 0 && n <= 100 ? n : UNGUELTIG;
    }
    case 'bool':
      return typeof roh === 'boolean' ? roh : UNGUELTIG;
    case 'liste': {
      const teile = Array.isArray(roh) ? roh : typeof roh === 'string' ? roh.split(',') : null;
      if (!teile) return UNGUELTIG;
      const l = teile.map((x) => String(x ?? '').trim()).filter(Boolean);
      return l.length ? l : undefined;
    }
  }
}

export interface NotizFelder {
  felder: Felder;
  /** nur Notiz-Ebene: defekte Eigenschaften oder Marken */
  hinweise: string[];
  /** nicht leerbare Felder, deren Vault-Wert leer ist (fehlen in felder) */
  leer: string[];
  /** Feld → roher Vault-Wert, der nicht zulässig ist (fehlt in felder) */
  ungueltig: Record<string, unknown>;
}

export function felderAusNotiz(typ: MidTyp, teile: NotizTeile): NotizFelder {
  const r: NotizFelder = { felder: {}, hinweise: [], leer: [], ungueltig: {} };
  if (teile.fmFehler) {
    r.hinweise.push('Eigenschaften fehlerhaft – Notiz übersprungen');
    return r;
  }
  if (teile.markenFehler) r.hinweise.push('Markierungen beschädigt – Notizen-Bereich ignoriert');
  const def = TYPEN[typ];
  for (const f of def.aenderbar) {
    const roh = f === 'notizen' ? (teile.markenFehler ? undefined : teile.notizen ?? undefined) : teile.fm[f];
    const wert = pruefe(SPEZ[typ][f], roh);
    if (wert === UNGUELTIG) r.ungueltig[f] = roh;
    else if (wert !== undefined) r.felder[f] = wert;
    else if (def.leerbar.includes(f)) r.felder[f] = null;
    else if (roh !== undefined) r.leer.push(f);
  }
  return r;
}

const txt = (s: string | undefined | null) => normalisiereText(s ?? '');
const oderNull = (s: string | null | undefined) => (s ? s : null);

export function felderAusDashboard(e: Eintrag): Felder {
  switch (e.typ) {
    case 'usecase': {
      const u = e.quelle as UseCase;
      return { status: u.status, reifegrad: u.reifegrad, deadline: oderNull(u.deadline), erfolgswahrscheinlichkeit: u.erfolgswahrscheinlichkeit, notizen: txt(u.notizen) };
    }
    case 'aufgabe': {
      const t = e.quelle as Task;
      return {
        titel: txt(t.title), status: t.status, prioritaet: t.priority, frist: oderNull(t.dueDate),
        kategorien: t.kategorien?.length ? t.kategorien : null, wiederholung: oderNull(t.wiederholung), notizen: txt(t.description),
      };
    }
    case 'vergabe': {
      const v = e.quelle as Vergabe;
      return { status: v.status, abgabefrist: oderNull(v.abgabeFrist), notizen: txt(v.notizen) };
    }
    case 'partner': {
      const p = e.quelle as Partner;
      return { status: p.status, notizen: txt(p.notizen) };
    }
    case 'meilenstein': {
      const m = e.quelle as Meilenstein;
      return { datum: m.datum, erledigt: m.erledigt };
    }
    case 'oekoprofit': {
      const o = e.quelle as OekoprofitCheckup;
      return { status: o.status, notizen: txt(o.notizen) };
    }
    case 'rechnung':
      return {};
  }
}

export function wendeFelderAn<T>(typ: MidTyp, objekt: T, felder: Felder): T {
  const neu: Record<string, unknown> = { ...(objekt as Record<string, unknown>) };
  for (const f of TYPEN[typ].aenderbar) {
    if (!(f in felder)) continue;
    const prop = EIGENSCHAFT[typ][f] ?? f;
    let w: unknown = felder[f];
    if (w === null) {
      // geleert: je Feld der passende Leerwert
      if (typ === 'usecase' && f === 'deadline') w = '';
      else if (f === 'kategorien') w = [];
      else if (f === 'wiederholung') { delete neu[prop]; continue; }
    }
    neu[prop] = w;
  }
  return neu as T;
}

// ── Notiz aufbauen ────────────────────────────────────────────────────

// Freitext für den generierten Bereich: einzeilig, ohne Marken-Zeichen
const z = (s: unknown) => String(s ?? '').replace(/%{2,}/g, '%').replace(/\s+/g, ' ').trim();
const feld = (name: string, v: unknown) => `**${name}:** ${z(v) || '–'}`;
const zahlDE = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const abschnitt = (titel: string, zeilen: string[]) => (zeilen.length ? `## ${titel}\n${zeilen.join('\n')}` : '');
const ref = (link: Verlinker, typ: MidTyp, id: number, fallback: string) => {
  const n = link(typ, id);
  return n ? `[[${n}]]` : z(fallback) || `${TYPEN[typ].kuerzel}-${id}`;
};
const wiki = (n: string | null) => (n ? `[[${n}]]` : null);

const gleich = (a: string | undefined, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

// Dashboard-Freitext → Wikilink, wenn er genau einem Partnernamen entspricht
function partnerLink(text: string | undefined, stand: DashboardStand, link: Verlinker): string | null {
  if (!text || !text.trim()) return null;
  const p = stand.partners.find((x) => gleich(x.name, text));
  return (p && wiki(link('partner', p.id))) || text;
}

function bezieht(bez: { typ: string; id: number }[] | undefined, typ: string, id: number): boolean {
  return Array.isArray(bez) && bez.some((b) => b.typ === typ && b.id === id);
}

function aufgabenZu(stand: DashboardStand, typ: 'usecase' | 'vergabe' | 'rechnung' | 'meilenstein' | 'partner' | 'oekoprofit', id: number, link: Verlinker): string[] {
  return stand.tasks
    .filter((t) => bezieht(t.bezuege, typ, id) || (typ === 'usecase' && t.useCaseId === id) || (typ === 'vergabe' && t.vergabeId === id) || (typ === 'rechnung' && t.rechnungId === id))
    .sort((a, b) => a.id - b.id)
    .map((t) => {
      const erledigt = t.status === 'erledigt';
      const rest = erledigt ? (t.erledigtAm ? `erledigt ${datumDE(t.erledigtAm)}` : '') : [t.dueDate ? `fällig ${datumDE(t.dueDate)}` : '', t.priority].filter(Boolean).join(' · ');
      return `- [${erledigt ? 'x' : ' '}] ${ref(link, 'aufgabe', t.id, t.title)}${rest ? ` · ${rest}` : ''}`;
    });
}

function rechnungenZu(stand: DashboardStand, typ: 'usecase' | 'vergabe' | 'meilenstein', id: number, link: Verlinker): string[] {
  return stand.rechnungen
    .filter((r) => bezieht(r.bezuege, typ, id) || (typ === 'usecase' && r.useCaseId === id) || (typ === 'vergabe' && r.vergabeId === id))
    .sort((a, b) => a.id - b.id)
    .map((r) => `- ${ref(link, 'rechnung', r.id, `${r.rechnungssteller} ${r.rechnungsnummer}`)} · ${datumDE(r.rechnungsdatum)}`);
}

interface Teil { fm: Record<string, unknown>; generiert: string[]; notizen: string | null }

function usecaseTeil(u: UseCase, s: DashboardStand, link: Verlinker): Teil {
  const wk = s.wirkung?.[u.id];
  const verlauf = Array.isArray(s.ucNotes?.[u.id]) ? [...s.ucNotes[u.id]].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id) : [];
  return {
    fm: {
      status: u.status, reifegrad: u.reifegrad, deadline: oderNull(u.deadline), unternehmen: partnerLink(u.unternehmen, s, link),
      startup: partnerLink(u.startupPartner, s, link), branche: oderNull(u.branche), batch: oderNull(u.batch),
      erfolgswahrscheinlichkeit: u.erfolgswahrscheinlichkeit, politische_relevanz: u.politischeRelevanz, ansprechpartner: oderNull(u.ansprechpartner),
    },
    generiert: [
      `## Steckbrief\n${[feld('Problemstellung', u.problemstellung), feld('Lösungsansatz', u.loesungsansatz), feld('Nächste Schritte', u.statusNextSteps), feld('Standortmehrwert', u.standortMehrwert)].join('\n')}`,
      abschnitt('Aufgaben', aufgabenZu(s, 'usecase', u.id, link)),
      abschnitt('Vergaben', s.vergaben.filter((v) => v.useCaseId === u.id).sort((a, b) => a.id - b.id).map((v) => `- ${ref(link, 'vergabe', v.id, v.titel)} · ${v.status}`)),
      abschnitt('Rechnungen', rechnungenZu(s, 'usecase', u.id, link)),
      abschnitt('Wirkung', wk ? [[`CO₂ ${zahlDE(wk.co2)} t/a`, `Ressourcen ${zahlDE(wk.ressourcen)} t/a`, `${zahlDE(wk.arbeitsplaetze)} Arbeitsplätze`, `${zahlDE(wk.investition)} € Folgeinvestition`].join(' · ') + (wk.quelle ? ` (Quelle: ${z(wk.quelle)})` : '')] : []),
      abschnitt('Verlauf', verlauf.map((n) => `- ${datumDE(n.date)} · ${z(n.type)} · ${z(n.text)}`)),
    ],
    notizen: txt(u.notizen),
  };
}

function aufgabeTeil(t: Task, s: DashboardStand, link: Verlinker): Teil {
  const ziele = (t.bezuege ?? []).filter((b) => b.typ !== 'za' && b.typ !== 'personal').map((b) => wiki(link(b.typ as MidTyp, b.id))).filter((x): x is string => !!x);
  const folge = t.folgeId ? wiki(link('aufgabe', t.folgeId)) : null;
  return {
    fm: {
      status: t.status, prioritaet: t.priority, frist: oderNull(t.dueDate), kategorien: t.kategorien?.length ? t.kategorien : null,
      wiederholung: oderNull(t.wiederholung), bezuege: ziele, erledigt_am: oderNull(t.erledigtAm), quelle: oderNull(t.quelle),
    },
    generiert: [abschnitt('Bezüge', ziele.map((x) => `- ${x}`)), folge ? `## Folgeaufgabe\n- ${folge}` : ''],
    notizen: txt(t.description),
  };
}

function vergabeTeil(v: Vergabe, s: DashboardStand, link: Verlinker): Teil {
  const termine = [['Ausschreibung', v.ausschreibungsDatum], ['Abgabefrist', v.abgabeFrist], ['Zuschlag', v.zuschlagsDatum], ['Vertragsende', v.vertragsende]]
    .filter(([, d]) => d).map(([n, d]) => `- ${n}: ${datumDE(d)}`);
  return {
    fm: {
      status: v.status, abgabefrist: oderNull(v.abgabeFrist), vergabeart: oderNull(v.vergabeart), auftragnehmer: oderNull(v.auftragnehmer),
      auftragswert: v.auftragswert, zuschlag: oderNull(v.zuschlagsDatum), vertragsende: oderNull(v.vertragsende),
      use_case: v.useCaseId ? wiki(link('usecase', v.useCaseId)) : null,
    },
    generiert: [abschnitt('Termine', termine), abschnitt('Aufgaben', aufgabenZu(s, 'vergabe', v.id, link)), abschnitt('Rechnungen', rechnungenZu(s, 'vergabe', v.id, link))],
    notizen: txt(v.notizen),
  };
}

const zelle = (x: unknown) => z(x).replace(/\|/g, '\\|');

function partnerTeil(p: Partner, s: DashboardStand, link: Verlinker): Teil {
  const kontakte = s.kontakte.filter((k) => k.partnerId === p.id).sort((a, b) => a.datum.localeCompare(b.datum) || a.id - b.id);
  const steck = [['Rolle', p.rolle], ['Funktion', p.funktion], ['E-Mail', p.email], ['Telefon', p.tel], ['Gründung', p.gruendung], ['Technologie', p.tech], ['Beschreibung', p.beschr]]
    .filter(([, v]) => v).map(([n, v]) => feld(n as string, v));
  const ucs = s.usecases.filter((u) => gleich(u.unternehmen, p.name) || gleich(u.startupPartner, p.name)).sort((a, b) => a.id - b.id)
    .map((u) => `- ${ref(link, 'usecase', u.id, u.titel)}`);
  const tabelle = kontakte.length
    ? ['| Datum | Art | Notiz | Nächster Schritt | fällig |', '|---|---|---|---|---|',
      ...kontakte.map((k) => `| ${datumDE(k.datum)} | ${zelle(k.art)} | ${zelle(k.notiz)} | ${zelle(k.naechsterSchritt)} | ${k.faelligAm ? datumDE(k.faelligAm) : ''}${k.erledigt ? ' (erledigt)' : ''} |`)]
    : [];
  return {
    fm: { status: p.status, typ: p.typ, branche: oderNull(p.branche), ort: oderNull(p.ort), ansprechpartner: oderNull(p.ap), web: oderNull(p.web), bewertung: p.bewertung ?? null },
    generiert: [abschnitt('Steckbrief', steck), abschnitt('Use Cases', ucs), abschnitt('Kontakthistorie', tabelle)],
    notizen: txt(p.notizen),
  };
}

function meilensteinTeil(m: Meilenstein, s: DashboardStand, link: Verlinker): Teil {
  return {
    fm: { datum: m.datum, erledigt: m.erledigt, budget: m.budget },
    generiert: [abschnitt('Aufgaben', aufgabenZu(s, 'meilenstein', m.id, link)), abschnitt('Rechnungen', rechnungenZu(s, 'meilenstein', m.id, link))],
    notizen: null,
  };
}

function oekoTeil(o: OekoprofitCheckup, s: DashboardStand, link: Verlinker): Teil {
  const haken = (ok: boolean, text: string) => `- [${ok ? 'x' : ' '}] ${text}`;
  return {
    fm: {
      status: o.status, berater: oderNull(o.berater), branche: oderNull(o.branche), termin_1: oderNull(o.termin1Datum), termin_2: oderNull(o.termin2Datum),
      termin_3: oderNull(o.termin3Datum), pitch: oderNull(o.pitchDatum),
      kooperation: o.kooperationPartnerId ? wiki(link('partner', o.kooperationPartnerId)) : null,
      use_case: o.useCaseId ? wiki(link('usecase', o.useCaseId)) : null,
    },
    generiert: [
      abschnitt('Fortschritt', [
        haken(o.protokoll1Abgegeben, 'Protokoll 1'), haken(o.protokoll2Abgegeben, 'Protokoll 2'), haken(o.abschlussReportingAbgegeben, 'Abschluss-Reporting'),
        haken(o.abschlag1Freigegeben, 'Abschlag 1'), haken(o.abschlag2Freigegeben, 'Abschlag 2'), haken(o.schlusszahlungFreigegeben, 'Schlusszahlung'),
      ]),
      abschnitt('Empfehlungen', (o.empfehlungen ?? []).filter(Boolean).map((x) => `- ${z(x)}`)),
    ],
    notizen: txt(o.notizen),
  };
}

function rechnungTeil(r: Rechnungsbeleg, _s: DashboardStand, link: Verlinker): Teil {
  const ziele = (r.bezuege ?? []).filter((b) => b.typ !== 'za' && b.typ !== 'personal').map((b) => wiki(link(b.typ as MidTyp, b.id))).filter((x): x is string => !!x);
  return {
    fm: {
      rechnungssteller: oderNull(r.rechnungssteller), nummer: oderNull(r.rechnungsnummer), datum: oderNull(r.rechnungsdatum), brutto: r.betragBrutto,
      status: r.status, uebergeben_am: oderNull(r.uebergebenAm), bezuege: ziele,
    },
    generiert: [
      `## Leistung\n${z(r.leistungsbeschreibung) || '–'}`, abschnitt('Bezüge', ziele.map((x) => `- ${x}`)),
      r.datei ? `Beleg-PDF (${z(r.datei.name)}) liegt im Dashboard.` : '',
    ],
    notizen: null,
  };
}

const TEIL = {
  usecase: usecaseTeil, aufgabe: aufgabeTeil, vergabe: vergabeTeil, partner: partnerTeil,
  meilenstein: meilensteinTeil, oekoprofit: oekoTeil, rechnung: rechnungTeil,
} as unknown as Record<MidTyp, (q: object, s: DashboardStand, l: Verlinker) => Teil>;

export function renderNotiz(e: Eintrag, stand: DashboardStand, link: Verlinker): {
  fm: Record<string, unknown>; verwaltet: string[]; vereinigen: string[]; generiert: string; notizen: string | null;
} {
  const t = TEIL[e.typ](e.quelle, stand, link);
  const q = e.quelle as { updatedAt?: string; createdAt?: string };
  const titel = normalisiereText(e.titel);
  const aktualisiert = q.updatedAt || q.createdAt;
  const fm: Record<string, unknown> = {
    mid_typ: e.typ, mid_uid: e.uid, mid_id: e.id, titel, aliases: titel ? [titel] : [], ...t.fm,
    ...(aktualisiert ? { aktualisiert } : {}), tags: [TYPEN[e.typ].tag],
  };
  // fester Schlüsselsatz je Typ, damit weggefallene Eigenschaften nicht als fremde stehen bleiben
  const verwaltet = [...Object.keys(fm).filter((k) => k !== 'aktualisiert' && k !== 'tags'), 'aktualisiert', 'tags'];
  // Eigene Tags und Aliasse aus Obsidian bleiben; alte Titel bleiben so als Alias erhalten (§7)
  return { fm, verwaltet, vereinigen: ['aliases', 'tags'], generiert: t.generiert.filter(Boolean).join('\n\n'), notizen: t.notizen };
}
