/**
 * Gremienbericht (Light): zwei DIN-A4-Seiten für Aufsichtsrat oder Lenkungskreis.
 * Seite 1: Projektfortschritt (Meilensteine, Fristen, Aufgaben, Use Cases).
 * Seite 2: Vergaben, Wirkung, Rechnungsablage und Prüfspur.
 *
 * Finanzkennzahlen (Plan, Ist, Mittelabrufe) liefert in der Light-Version das
 * Finanzteam; der Bericht weist darauf hin. Alle Werte werden HTML-maskiert.
 */
import type { Rechnungsbeleg, Task, UseCase, Vergabe } from './types';
import type { Meilenstein } from './pmDaten';
import type { Frist } from './fristen';
import { tageBis } from './fristen';
import type { WirkungsKennzahlen } from './wirkung';
import { addEuro } from './utils';
import { belegBezuege } from './belege';

export interface BerichtEingabe {
  heuteISO: string;
  fkz: string;
  vergaben: Vergabe[];
  usecases: UseCase[];
  tasks: Task[];
  meilensteine: Meilenstein[];
  rechnungen: Rechnungsbeleg[];
  fristen: Frist[];
  gobdIntakt: boolean;
  wirkung: WirkungsKennzahlen;
  /** Unternehmensnamen weglassen */
  datenschutz: boolean;
}

export interface BerichtDaten {
  aufgabenOffen: number;
  aufgabenUeberfaellig: number;
  aufgabenErledigt: number;
  meilensteineErledigt: number;
  meilensteineGesamt: number;
  belegeGesamt: number;
  belegeOhneZuordnung: number;
  belegeNichtUebergeben: number;
}

export function computeBerichtDaten(e: BerichtEingabe): BerichtDaten {
  const offen = e.tasks.filter((t) => t.status !== 'erledigt');
  return {
    aufgabenOffen: offen.length,
    aufgabenUeberfaellig: offen.filter((t) => t.dueDate && t.dueDate < e.heuteISO).length,
    aufgabenErledigt: e.tasks.length - offen.length,
    meilensteineErledigt: e.meilensteine.filter((m) => m.erledigt).length,
    meilensteineGesamt: e.meilensteine.length,
    belegeGesamt: e.rechnungen.length,
    belegeOhneZuordnung: e.rechnungen.filter((r) => belegBezuege(r).length === 0).length,
    belegeNichtUebergeben: e.rechnungen.filter((r) => !r.uebergebenAm).length,
  };
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const eur = (v: number, d = 0) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: d, minimumFractionDigits: d }).format(v || 0);
const zahl = (v: number) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(v);
const datumDE = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;


export function buildGremienberichtHtml(e: BerichtEingabe): string {
  const d = computeBerichtDaten(e);
  const offen = e.fristen.filter((f) => !f.erledigt);
  const ueber = offen.filter((f) => tageBis(f.datum, e.heuteISO) < 0);
  const naechste = offen.filter((f) => {
    const t = tageBis(f.datum, e.heuteISO);
    return t >= 0 && t <= 60;
  });
  const vergabeStatus = new Map<string, { n: number; summe: number }>();
  e.vergaben.forEach((v) => {
    const s = vergabeStatus.get(v.status) || { n: 0, summe: 0 };
    vergabeStatus.set(v.status, { n: s.n + 1, summe: addEuro(s.summe, v.auftragswert || 0) });
  });
  const ucStatus = new Map<string, number>();
  e.usecases.forEach((u) => ucStatus.set(u.status, (ucStatus.get(u.status) || 0) + 1));
  const kritisch = e.usecases.filter((u) => u.status === 'kritisch');
  const msOffen = [...e.meilensteine].filter((m) => !m.erledigt).sort((a, b) => a.datum.localeCompare(b.datum));
  const w = e.wirkung;

  const fristZeile = (f: Frist) => {
    const t = tageBis(f.datum, e.heuteISO);
    const rel = t < 0 ? `<span class="warn">seit ${-t} T.</span>` : t === 0 ? 'heute' : `in ${t} T.`;
    return `<tr><td class="num">${datumDE(f.datum)}</td><td>${esc(f.titel)}</td><td>${esc(f.kategorie)}</td><td class="num">${rel}</td></tr>`;
  };
  const msZeile = (m: Meilenstein) => {
    const t = tageBis(m.datum, e.heuteISO);
    const rel = t < 0 ? `<span class="warn">überfällig</span>` : `in ${t} T.`;
    return `<tr><td class="num">${datumDE(m.datum)}</td><td>${esc(m.titel)}</td><td class="num">${rel}</td></tr>`;
  };

  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<title>Gremienbericht MiD-PCT ${datumDE(e.heuteISO)}</title>
<style>
  @page { size: A4; margin: 16mm 15mm 16mm 15mm; }
  * { box-sizing: border-box; }
  body { font: 10pt/1.45 "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #041422; margin: 0; }
  h1, h2 { font-family: Georgia, "Times New Roman", serif; font-weight: 600; letter-spacing: -0.01em; margin: 0; }
  h1 { font-size: 20pt; }
  h2 { font-size: 12.5pt; margin: 14px 0 6px; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .kopf { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #041422; padding-bottom: 8px; margin-bottom: 12px; }
  .muted { color: #5b5b63; }
  .small { font-size: 8.5pt; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0 4px; }
  .kpi { border: 1px solid #e4e4e7; border-radius: 8px; padding: 8px 10px; }
  .kpi .l { font-size: 8pt; color: #5b5b63; }
  .kpi .v { font-size: 15pt; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .kpi .s { font-size: 8pt; color: #5b5b63; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 600; font-size: 8.5pt; color: #5b5b63; border-bottom: 1px solid #d4d4d8; padding: 4px 6px; }
  td { border-bottom: 1px solid #f0f0f2; padding: 4px 6px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  th.num { text-align: right; }
  .bar { height: 6px; background: #ececef; border-radius: 3px; overflow: hidden; }
  .bar > span { display: block; height: 100%; background: #0E5A63; }
  .warn { color: #a12a22; font-weight: 600; }
  .ok { color: #1d6b55; font-weight: 600; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .box { border: 1px solid #e4e4e7; border-radius: 8px; padding: 8px 10px; }
  ul { margin: 4px 0 0 16px; padding: 0; }
  li { margin: 2px 0; }
  .fuss { margin-top: 14px; font-size: 7.5pt; color: #71717a; border-top: 1px solid #e4e4e7; padding-top: 6px; }
  @media screen { body { background: #f6f5f2; } .page { background: #fff; width: 210mm; min-height: 297mm; margin: 12px auto; padding: 16mm 15mm; box-shadow: 0 1px 3px rgba(0,0,0,.08); } }
</style>
</head>
<body>
<section class="page">
  <div class="kopf">
    <div>
      <div class="small muted">STARK-Projekt „Zukunftsstoff – Made in Düren“ · FKZ ${esc(e.fkz)}</div>
      <h1>Gremienbericht Projektstand</h1>
    </div>
    <div class="small muted" style="text-align:right">Stand ${datumDE(e.heuteISO)}</div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="l">Use Cases ab Pilotbetrieb</div><div class="v">${w.pilotprojekte} / ${w.useCasesGesamt}</div><div class="s">${kritisch.length} kritisch</div></div>
    <div class="kpi"><div class="l">Meilensteine erreicht</div><div class="v">${d.meilensteineErledigt} / ${d.meilensteineGesamt}</div><div class="s">${msOffen.length} offen</div></div>
    <div class="kpi"><div class="l">Fristen überfällig</div><div class="v ${ueber.length ? 'warn' : 'ok'}">${ueber.length}</div><div class="s">${naechste.length} in 60 Tagen</div></div>
    <div class="kpi"><div class="l">Offene Aufgaben</div><div class="v">${d.aufgabenOffen}</div><div class="s">${d.aufgabenUeberfaellig} überfällig · ${d.aufgabenErledigt} erledigt</div></div>
  </div>

  <h2>Nächste Meilensteine</h2>
  ${
    msOffen.length
      ? `<table><thead><tr><th class="num" style="width:16%">Datum</th><th>Meilenstein</th><th class="num" style="width:14%">Abstand</th></tr></thead><tbody>${msOffen.slice(0, 6).map(msZeile).join('')}</tbody></table>`
      : '<p class="small muted">Keine offenen Meilensteine erfasst.</p>'
  }

  <h2>Fristen</h2>
  ${
    ueber.length || naechste.length
      ? `<table><thead><tr><th class="num" style="width:16%">Datum</th><th>Frist</th><th style="width:18%">Bereich</th><th class="num" style="width:12%">Abstand</th></tr></thead><tbody>
      ${ueber.slice(0, 8).map(fristZeile).join('')}${naechste.slice(0, 8).map(fristZeile).join('')}</tbody></table>
      ${ueber.length > 8 || naechste.length > 8 ? '<div class="small muted">Gekürzt; vollständige Liste unter „Fristen &amp; Termine“.</div>' : ''}`
      : '<p class="small ok">Keine überfälligen und keine in den nächsten 60 Tagen fälligen Fristen.</p>'
  }

  <h2>Use Cases</h2>
  <table><thead><tr><th>Status</th><th class="num">Anzahl</th></tr></thead><tbody>
    ${[...ucStatus.entries()].map(([s, n]) => `<tr><td>${esc(s)}</td><td class="num">${n}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Keine Use Cases</td></tr>'}
  </tbody></table>
  ${
    kritisch.length
      ? `<div class="small" style="margin-top:6px"><strong class="warn">Kritisch:</strong> ${kritisch
          .map((u) => esc(e.datenschutz ? u.titel : `${u.titel} (${u.unternehmen})`))
          .join('; ')}</div>`
      : ''
  }
  <div class="fuss">Finanzkennzahlen (Plan, Ist, Mittelabrufe) sind nicht Teil dieses Berichts und werden vom Finanzteam berichtet. Erstellt mit MiD-PCT Light.</div>
</section>

<section class="page">
  <div class="kopf">
    <h1>Vergaben, Wirkung und Ablage</h1>
    <div class="small muted">Stand ${datumDE(e.heuteISO)}</div>
  </div>

  <div class="grid2">
    <div class="box">
      <h2 style="margin-top:0">Wirkung</h2>
      <table><tbody>
        <tr><td>Pilotprojekte (ab Pilotbetrieb)</td><td class="num">${w.pilotprojekte} / ${w.useCasesGesamt}</td></tr>
        <tr><td>Beteiligte Unternehmen / Start-ups</td><td class="num">${w.unternehmen} / ${w.startups}</td></tr>
        <tr><td>Transformations-Booster bezuschlagt</td><td class="num">${w.boosterVergeben} (${eur(w.boosterVolumen)})</td></tr>
        <tr><td>CO₂-Einsparung</td><td class="num">${zahl(w.co2)} t/Jahr</td></tr>
        <tr><td>Arbeitsplätze gesichert/neu</td><td class="num">${zahl(w.arbeitsplaetze)}</td></tr>
        <tr><td>Folgeinvestitionen</td><td class="num">${eur(w.investition)}</td></tr>
      </tbody></table>
      <div class="small muted">Wirkungen für ${w.useCasesMitWirkung} von ${w.useCasesGesamt} Use Cases erfasst.</div>
    </div>
    <div class="box">
      <h2 style="margin-top:0">Rechnungsablage &amp; Prüfspur</h2>
      <table><tbody>
        <tr><td>Abgelegte Rechnungen</td><td class="num">${d.belegeGesamt}</td></tr>
        <tr><td>ohne Zuordnung</td><td class="num">${d.belegeOhneZuordnung ? `<span class="warn">${d.belegeOhneZuordnung}</span>` : 0}</td></tr>
        <tr><td>noch nicht an das Finanzteam übergeben</td><td class="num">${d.belegeNichtUebergeben}</td></tr>
        <tr><td>GoBD-Hash-Kette</td><td class="num"><strong class="${e.gobdIntakt ? 'ok' : 'warn'}">${e.gobdIntakt ? 'intakt' : 'unterbrochen'}</strong></td></tr>
      </tbody></table>
    </div>
  </div>

  <h2>Vergaben</h2>
  <table><thead><tr><th>Status</th><th class="num">Anzahl</th><th class="num">Volumen</th></tr></thead><tbody>
    ${[...vergabeStatus.entries()].map(([s, v]) => `<tr><td>${esc(s)}</td><td class="num">${v.n}</td><td class="num">${eur(v.summe)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Keine Vergaben</td></tr>'}
  </tbody></table>
  <div class="fuss">Vertraulich – nur für den internen Gebrauch der Gremien. Grundlage: Datenstand von MiD-PCT Light zum ${datumDE(e.heuteISO)}.</div>
</section>
</body></html>`;
}
