/**
 * Gremienbericht: zwei DIN-A4-Seiten für Aufsichtsrat oder Lenkungskreis.
 * Seite 1: Finanzen (Plan, Ist, Abrufe, Verlauf je Förderjahr).
 * Seite 2: Fristen, Prüfstatus, Vergaben, Use Cases und Wirkung.
 *
 * Erzeugt ein eigenständiges HTML-Dokument, das im Browser gedruckt bzw. als
 * PDF gespeichert wird. Alle Werte werden HTML-maskiert.
 */
import type { AzaPlanType } from './data';
import type { Mittelabruf, PersonalEintrag, Rechnungsbeleg, UseCase, Vergabe } from './types';
import { addEuro, getFoerderfaehigerRechnungsBetrag, splitPercent9010, subEuro, sumEuro } from './utils';
import { PLAN_JAHRE } from './szenario';
import type { Frist } from './fristen';
import { tageBis } from './fristen';
import type { WirkungsKennzahlen } from './wirkung';

export interface BerichtEingabe {
  heuteISO: string;
  planstandLabel: string;
  fkz: string;
  plan: AzaPlanType;
  personal: PersonalEintrag[];
  rechnungen: Rechnungsbeleg[];
  mittelabrufe: Mittelabruf[];
  vergaben: Vergabe[];
  usecases: UseCase[];
  vorsteuerabzugsberechtigt: boolean;
  fristen: Frist[];
  compliance: { score: number; quests: { title: string; detail: string }[] };
  gobdIntakt: boolean;
  wirkung: WirkungsKennzahlen;
  /** Personennamen weglassen (Gehälter-Maskierung aktiv) */
  datenschutz: boolean;
}

export interface BerichtDaten {
  planGesamt: number;
  istGesamt: number;
  quote: number;
  bund: { plan: number; ist: number };
  eigen: { plan: number; ist: number };
  abrufBeantragt: number;
  abrufEingegangen: number;
  jahre: { label: string; plan: number; ist: number; rest: number; quote: number }[];
  verlauf: number[];
  verlaufLabels: string[];
}

export function computeBerichtDaten(e: BerichtEingabe): BerichtDaten {
  const ff = (r: Rechnungsbeleg) => getFoerderfaehigerRechnungsBetrag(r, e.vorsteuerabzugsberechtigt);
  const foerder = e.plan.foerder as Record<string, { gesamt: number }>;
  const jahre = PLAN_JAHRE.map((y) => {
    const jahr = y.key === 'gesamt25' ? 2025 : y.key === 'mrz29' ? 2029 : Number(y.key);
    const plan = foerder[y.key]?.gesamt || 0;
    const ist = addEuro(
      sumEuro(e.personal.filter((p) => p.foerderjahr === jahr).map((p) => p.foerderfaehig || 0)),
      sumEuro(e.rechnungen.filter((r) => r.foerderjahr === jahr).map(ff))
    );
    return { label: y.label, plan, ist, rest: subEuro(plan, ist), quote: plan > 0 ? (ist / plan) * 100 : 0 };
  });
  const planGesamt = sumEuro(jahre.map((j) => j.plan));
  const istGesamt = sumEuro(jahre.map((j) => j.ist));
  const ps = splitPercent9010(planGesamt);
  const is = splitPercent9010(istGesamt);

  // Monatsverlauf kumuliert
  const proMonat = new Map<string, number>();
  e.personal.forEach((p) => {
    const k = `${p.jahr}-${String(p.monat).padStart(2, '0')}`;
    proMonat.set(k, addEuro(proMonat.get(k) || 0, p.foerderfaehig || 0));
  });
  e.rechnungen.forEach((r) => {
    if (!r.rechnungsdatum) return;
    const k = r.rechnungsdatum.slice(0, 7);
    proMonat.set(k, addEuro(proMonat.get(k) || 0, ff(r)));
  });
  const monate = [...proMonat.keys()].sort();
  let lauf = 0;
  const verlauf = monate.map((m) => (lauf = addEuro(lauf, proMonat.get(m) || 0)));

  return {
    planGesamt,
    istGesamt,
    quote: planGesamt > 0 ? (istGesamt / planGesamt) * 100 : 0,
    bund: { plan: ps.bund90, ist: is.bund90 },
    eigen: { plan: ps.eigen10, ist: is.eigen10 },
    abrufBeantragt: sumEuro(e.mittelabrufe.map((a) => a.beantragt || 0)),
    abrufEingegangen: sumEuro(e.mittelabrufe.map((a) => a.eingegangen || 0)),
    jahre,
    verlauf,
    verlaufLabels: monate,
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
const pct = (v: number) => `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(v)} %`;
const zahl = (v: number) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(v);
const datumDE = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

function sparkSvg(werte: number[], w = 640, h = 120): string {
  if (werte.length < 2) return '<p class="muted">Noch zu wenige Monatswerte für einen Verlauf.</p>';
  const max = Math.max(...werte) || 1;
  const pts = werte.map((v, i) => [(i / (werte.length - 1)) * w, h - 6 - (v / max) * (h - 16)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Kumuliertes Ist je Monat">
    <path d="${line} L${w},${h} L0,${h} Z" fill="#0E5A63" fill-opacity="0.10"/>
    <path d="${line}" fill="none" stroke="#0E5A63" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${lx}" cy="${ly}" r="3.5" fill="#fff" stroke="#0E5A63" stroke-width="2"/>
  </svg>`;
}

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
  const abrufOffen = subEuro(d.abrufBeantragt, d.abrufEingegangen);
  const w = e.wirkung;

  const fristZeile = (f: Frist) => {
    const t = tageBis(f.datum, e.heuteISO);
    const rel = t < 0 ? `<span class="warn">seit ${-t} T.</span>` : t === 0 ? 'heute' : `in ${t} T.`;
    return `<tr><td class="num">${datumDE(f.datum)}</td><td>${esc(f.titel)}</td><td>${esc(f.kategorie)}</td><td class="num">${rel}</td></tr>`;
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
</style></head>
<body>
<section class="page">
  <div class="kopf">
    <div>
      <div class="small muted">STARK-Projekt „Zukunftsstoff – Made in Düren“ · FKZ ${esc(e.fkz)}</div>
      <h1>Gremienbericht Fördermittel</h1>
    </div>
    <div class="small muted" style="text-align:right">Stand ${datumDE(e.heuteISO)}<br>${esc(e.planstandLabel)}</div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="l">Gesamtplan (100 %)</div><div class="v">${eur(d.planGesamt)}</div><div class="s">alle Förderjahre</div></div>
    <div class="kpi"><div class="l">Ist kumuliert</div><div class="v">${eur(d.istGesamt)}</div><div class="s">${pct(d.quote)} des Plans</div></div>
    <div class="kpi"><div class="l">Bundesmittel-Rest (90 %)</div><div class="v">${eur(subEuro(d.bund.plan, d.bund.ist))}</div><div class="s">von ${eur(d.bund.plan)}</div></div>
    <div class="kpi"><div class="l">Eigenanteil erbracht (10 %)</div><div class="v">${eur(d.eigen.ist)}</div><div class="s">Soll ${eur(d.eigen.plan)}</div></div>
  </div>

  <h2>Verlauf des förderfähigen Ist</h2>
  ${sparkSvg(d.verlauf)}
  <div class="small muted">${d.verlaufLabels.length ? `${esc(d.verlaufLabels[0])} bis ${esc(d.verlaufLabels[d.verlaufLabels.length - 1])}, kumuliert` : ''}</div>

  <h2>Plan und Ist je Förderjahr</h2>
  <table>
    <thead><tr><th>Förderjahr</th><th class="num">Plan</th><th class="num">Ist</th><th class="num">Rest</th><th style="width:28%">Auslastung</th></tr></thead>
    <tbody>
      ${d.jahre
        .map(
          (j) => `<tr><td>${esc(j.label)}</td><td class="num">${eur(j.plan)}</td><td class="num">${eur(j.ist)}</td><td class="num">${eur(j.rest)}</td>
          <td><div class="bar"><span style="width:${Math.min(100, j.quote).toFixed(1)}%"></span></div><span class="small muted">${pct(j.quote)}</span></td></tr>`
        )
        .join('')}
      <tr><td><strong>Summe</strong></td><td class="num"><strong>${eur(d.planGesamt)}</strong></td><td class="num"><strong>${eur(d.istGesamt)}</strong></td><td class="num"><strong>${eur(subEuro(d.planGesamt, d.istGesamt))}</strong></td><td><span class="small muted">${pct(d.quote)}</span></td></tr>
    </tbody>
  </table>

  <h2>Mittelabrufe</h2>
  <table>
    <tbody>
      <tr><td>Beantragt</td><td class="num">${eur(d.abrufBeantragt, 2)}</td></tr>
      <tr><td>Eingegangen</td><td class="num">${eur(d.abrufEingegangen, 2)}</td></tr>
      <tr><td>Offen</td><td class="num">${abrufOffen > 0.01 ? `<span class="warn">${eur(abrufOffen, 2)}</span>` : eur(0, 2)}</td></tr>
    </tbody>
  </table>
  <div class="fuss">Ist = förderfähige Personalausgaben und Sachbelege (§ 15 UStG: ${e.vorsteuerabzugsberechtigt ? 'netto, vorsteuerabzugsberechtigt' : 'brutto, nicht vorsteuerabzugsberechtigt'}). Erstellt mit dem MiD-PCT Fördermittel-ERP.</div>
</section>

<section class="page">
  <div class="kopf">
    <h1>Steuerung, Risiken und Wirkung</h1>
    <div class="small muted">Stand ${datumDE(e.heuteISO)}</div>
  </div>

  <div class="grid2">
    <div class="box">
      <h2 style="margin-top:0">Prüfstatus</h2>
      <div>ANBest-P-Konformität: <strong class="${e.compliance.score >= 90 ? 'ok' : 'warn'}">${e.compliance.score} %</strong></div>
      <div>GoBD-Hash-Kette: <strong class="${e.gobdIntakt ? 'ok' : 'warn'}">${e.gobdIntakt ? 'intakt' : 'unterbrochen'}</strong></div>
      ${
        e.compliance.quests.length
          ? `<div class="small" style="margin-top:6px"><strong>Offene Maßnahmen</strong><ul>${e.compliance.quests
              .slice(0, 5)
              .map((q) => `<li>${esc(q.title)} <span class="muted">– ${esc(q.detail)}</span></li>`)
              .join('')}</ul></div>`
          : '<div class="small ok" style="margin-top:6px">Keine offenen Maßnahmen.</div>'
      }
    </div>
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
  </div>

  <h2>Fristen</h2>
  ${
    ueber.length || naechste.length
      ? `<table><thead><tr><th class="num" style="width:16%">Datum</th><th>Frist</th><th style="width:18%">Bereich</th><th class="num" style="width:12%">Abstand</th></tr></thead><tbody>
      ${ueber.slice(0, 8).map(fristZeile).join('')}${naechste.slice(0, 8).map(fristZeile).join('')}</tbody></table>
      ${ueber.length > 8 || naechste.length > 8 ? '<div class="small muted">Gekürzt; vollständige Liste unter „Fristen &amp; Termine“.</div>' : ''}`
      : '<p class="small ok">Keine überfälligen und keine in den nächsten 60 Tagen fälligen Fristen.</p>'
  }

  <div class="grid2">
    <div>
      <h2>Vergaben</h2>
      <table><thead><tr><th>Status</th><th class="num">Anzahl</th><th class="num">Volumen</th></tr></thead><tbody>
        ${[...vergabeStatus.entries()].map(([s, v]) => `<tr><td>${esc(s)}</td><td class="num">${v.n}</td><td class="num">${eur(v.summe)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Keine Vergaben</td></tr>'}
      </tbody></table>
    </div>
    <div>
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
    </div>
  </div>
  <div class="fuss">Vertraulich – nur für den internen Gebrauch der Gremien. Grundlage: Datenstand des MiD-PCT Fördermittel-ERP zum ${datumDE(e.heuteISO)}.</div>
</section>
</body></html>`;
}
