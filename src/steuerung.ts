/**
 * Projektsteuerung (Paket B): Stellenbesetzung, Meilensteinplan und
 * Sachbericht-Vorlage. Reine Funktionen, testbar ohne React.
 */
import { AZA_JAHRE, AzaPlanType } from './data';
import type { MitarbeiterStamm, OekoprofitCheckup, Partner, PersonalEintrag, UseCase, Vergabe, Zahlungsanforderung } from './types';
import { addDaysISO, addEuro, roundEuro, subEuro, sumEuro } from './utils';
import { gleichePerson } from './foerderrecht';
import type { Meilenstein } from './pmDaten';
import type { WirkungsKennzahlen } from './wirkung';
import { datumDE, euroDE } from './dokument';

// ─────────────────────────────────────────────────────────────────────────────
// 5. Stellenbesetzung
// ─────────────────────────────────────────────────────────────────────────────

export interface ProjektMonat {
  jahr: number;
  monat: number;
  key: string; // Planspalte
  iso: string; // YYYY-MM
}

/** Alle Monate der Laufzeit 04/2025 – 03/2029 mit zugehöriger Planspalte. */
export function projektMonate(): ProjektMonat[] {
  const out: ProjektMonat[] = [];
  AZA_JAHRE.forEach((j) => {
    const [y, m1] = j.von.split('-').map(Number);
    const m2 = Number(j.bis.split('-')[1]);
    for (let m = m1; m <= m2; m++) out.push({ jahr: y, monat: m, key: j.key, iso: `${y}-${String(m).padStart(2, '0')}` });
  });
  return out;
}

const MONATE_JE_KEY: Record<string, number> = Object.fromEntries(
  AZA_JAHRE.map((j) => [j.key, Number(j.bis.split('-')[1]) - Number(j.von.split('-')[1]) + 1])
);

const ROLLEN = ['innovations', 'netzwerk', 'vergabe', 'hilfskraft'];
const rollenSchluessel = (s: string) => ROLLEN.find((r) => s.toLowerCase().includes(r)) ?? null;

export const defaultSollVzae = (pos: string) => (rollenSchluessel(pos) === 'hilfskraft' ? 0.5 : 1);

export interface BesetzungsMonat {
  iso: string;
  plan: number;
  ist: number;
  abgelaufen: boolean;
}

export interface StellenZeile {
  pos: string;
  mitarbeiter: string[];
  sollVzae: number;
  monate: BesetzungsMonat[];
  planBisher: number;
  istBisher: number;
  /** Ist / Plan der abgelaufenen Monate (0…), null ohne Plan */
  besetzungsgrad: number | null;
  /** rechnerische Ist-VZÄ = Soll-VZÄ × Besetzungsgrad */
  istVzae: number;
  /** nicht verausgabte Personalmittel der abgelaufenen Monate */
  minderausgabe: number;
  ersterIstMonat: string | null;
  planRest: number;
}

export interface StellenErgebnis {
  zeilen: StellenZeile[];
  nichtZugeordnet: string[];
  minderausgabeGesamt: number;
  letzterAbgelaufenerMonat: string | null;
}

export function stellenbesetzung(params: {
  plan: AzaPlanType;
  personal: PersonalEintrag[];
  stamm: MitarbeiterStamm[];
  sollVzae: Record<string, number>;
  heuteISO: string;
}): StellenErgebnis {
  const monate = projektMonate();
  const aktuellerMonat = params.heuteISO.slice(0, 7);
  // Personen → Planzeile über die Rolle im Mitarbeiterstamm, sonst über den Namen der Buchung
  const zeileVon = (name: string): number => {
    const st = params.stamm.find((s) => gleichePerson(s.name, name));
    const key = rollenSchluessel(st?.rolle ?? '') ?? rollenSchluessel(name);
    return key ? params.plan.personal.findIndex((r) => rollenSchluessel(r.pos) === key) : -1;
  };
  const nichtZugeordnet = new Set<string>();
  const istJeZeile = params.plan.personal.map(() => new Map<string, number>());
  const namenJeZeile = params.plan.personal.map(() => new Set<string>());
  params.personal.forEach((p) => {
    const idx = zeileVon(p.mitarbeiter);
    if (idx < 0) {
      nichtZugeordnet.add(p.mitarbeiter);
      return;
    }
    const iso = `${p.jahr}-${String(p.monat).padStart(2, '0')}`;
    istJeZeile[idx].set(iso, addEuro(istJeZeile[idx].get(iso) || 0, p.agKosten || 0));
    namenJeZeile[idx].add(p.mitarbeiter);
  });

  const zeilen: StellenZeile[] = params.plan.personal.map((row, idx) => {
    const r = row as unknown as Record<string, number>;
    const ms: BesetzungsMonat[] = monate.map((m) => ({
      iso: m.iso,
      plan: roundEuro((r[m.key] || 0) / MONATE_JE_KEY[m.key]),
      ist: istJeZeile[idx].get(m.iso) || 0,
      abgelaufen: m.iso < aktuellerMonat,
    }));
    const vergangen = ms.filter((m) => m.abgelaufen);
    const planBisher = sumEuro(vergangen.map((m) => m.plan));
    const istBisher = sumEuro(vergangen.map((m) => m.ist));
    const grad = planBisher > 0 ? istBisher / planBisher : null;
    const soll = params.sollVzae[row.pos] ?? defaultSollVzae(row.pos);
    return {
      pos: row.pos,
      mitarbeiter: [...namenJeZeile[idx]],
      sollVzae: soll,
      monate: ms,
      planBisher,
      istBisher,
      besetzungsgrad: grad,
      istVzae: grad === null ? 0 : Math.round(soll * grad * 100) / 100,
      minderausgabe: Math.max(0, subEuro(planBisher, istBisher)),
      ersterIstMonat: ms.find((m) => m.ist > 0)?.iso ?? null,
      planRest: sumEuro(ms.filter((m) => !m.abgelaufen).map((m) => m.plan)),
    };
  });
  const letzter = [...monate].reverse().find((m) => m.iso < aktuellerMonat)?.iso ?? null;
  return {
    zeilen,
    nichtZugeordnet: [...nichtZugeordnet],
    minderausgabeGesamt: sumEuro(zeilen.map((z) => z.minderausgabe)),
    letzterAbgelaufenerMonat: letzter,
  };
}

const monatDE = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Begründungstext für den Änderungsantrag aus der Stellenbesetzung. */
export function leerstandBegruendung(e: StellenErgebnis): string {
  const relevante = e.zeilen.filter((z) => z.minderausgabe >= 500);
  if (!relevante.length || !e.letzterAbgelaufenerMonat) return '';
  const teile = relevante.map((z) => {
    const start = z.ersterIstMonat ? `besetzt ab ${monatDE(z.ersterIstMonat)}` : 'bisher nicht besetzt';
    return `${z.pos} (${start}): ${euroDE(z.minderausgabe)}`;
  });
  return `Bis einschließlich ${monatDE(e.letzterAbgelaufenerMonat)} sind durch spätere bzw. anteilige Besetzung folgende Personalmittel nicht abgeflossen: ${teile.join('; ')}. Insgesamt ${euroDE(e.minderausgabeGesamt)}. Diese Mittel sollen in die Folgejahre verschoben werden, ohne die Gesamtzuwendung zu erhöhen.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Meilensteinplan (Gantt)
// ─────────────────────────────────────────────────────────────────────────────

export const GANTT_GRUPPEN = ['Förderrahmen', 'Use Cases', 'Vergaben', 'Transformations-Booster', 'Ökoprofit', 'Eigene Meilensteine'] as const;
export type GanttGruppe = (typeof GANTT_GRUPPEN)[number];
export type GanttStatus = 'offen' | 'laufend' | 'erledigt' | 'kritisch';

export interface GanttEintrag {
  id: string;
  gruppe: GanttGruppe;
  titel: string;
  von: string;
  bis: string;
  meilenstein: boolean;
  budget: number;
  status: GanttStatus;
  detail: string;
  targetPage: string;
}

export const LAUFZEIT = { von: '2025-04-01', bis: '2029-03-31' };

export function buildGantt(q: {
  plan: AzaPlanType;
  usecases: UseCase[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  zas: Zahlungsanforderung[];
  meilensteine: Meilenstein[];
  heuteISO: string;
}): GanttEintrag[] {
  const out: GanttEintrag[] = [];
  const h = q.heuteISO;
  const zeitStatus = (von: string, bis: string, fertig: boolean): GanttStatus =>
    fertig ? 'erledigt' : bis < h ? 'kritisch' : von <= h ? 'laufend' : 'offen';

  // Förderrahmen: Kassenschluss und ZAs
  [2025, 2026, 2027, 2028].forEach((j) => {
    const d = `${j}-11-15`;
    out.push({
      id: `kassenschluss-${j}`,
      gruppe: 'Förderrahmen',
      titel: `Kassenschluss ${j}`,
      von: d,
      bis: d,
      meilenstein: true,
      budget: 0,
      status: d < h ? 'erledigt' : 'offen',
      detail: 'Letzte Mittelabrufe des Haushaltsjahres',
      targetPage: 'mittelabrufe',
    });
  });
  q.zas.forEach((z) =>
    out.push({
      id: `za-${z.id}`,
      gruppe: 'Förderrahmen',
      titel: z.bezeichnung,
      von: z.datum,
      bis: z.datum,
      meilenstein: true,
      budget: z.zeile19Anforderung || 0,
      status: z.status === 'Abgerechnet' ? 'erledigt' : z.status === 'Eingereicht' ? 'laufend' : 'offen',
      detail: `Zeile 19: ${euroDE(z.zeile19Anforderung || 0)} · ${z.status}`,
      targetPage: 'mittelabrufe',
    })
  );

  // Use Cases
  q.usecases.forEach((u) => {
    const von = (u.createdAt || '').slice(0, 10) || LAUFZEIT.von;
    const bis = u.deadline && u.deadline >= von ? u.deadline : addDaysISO(von, 180)!;
    const budget = sumEuro(q.vergaben.filter((v) => v.useCaseId === u.id).map((v) => v.auftragswert || 0));
    out.push({
      id: `uc-${u.id}`,
      gruppe: 'Use Cases',
      titel: u.titel,
      von,
      bis,
      meilenstein: false,
      budget,
      status: u.status === 'abgeschlossen' ? 'erledigt' : u.status === 'kritisch' ? 'kritisch' : zeitStatus(von, bis, false),
      detail: `${u.unternehmen}${u.startupPartner ? ' × ' + u.startupPartner : ''} · ${u.batch || 'ohne Batch'} · ${u.reifegrad}`,
      targetPage: 'usecase',
    });
  });

  // Vergaben
  q.vergaben.forEach((v) => {
    const von = v.ausschreibungsDatum || v.zuschlagsDatum || v.abgabeFrist;
    if (!von) return;
    const bisRoh = v.vertragsende || v.abgabeFrist || von;
    const bis = bisRoh >= von ? bisRoh : von;
    out.push({
      id: `vg-${v.id}`,
      gruppe: 'Vergaben',
      titel: v.titel,
      von,
      bis,
      meilenstein: von === bis,
      budget: v.auftragswert || 0,
      status: v.status === 'abgeschlossen' ? 'erledigt' : zeitStatus(von, bis, false),
      detail: `${v.vergabeart} · ${v.status}${v.auftragnehmer ? ' · ' + v.auftragnehmer : ''}`,
      targetPage: 'vergaben',
    });
  });

  // Transformations-Booster laut Plan, verknüpft mit Vergaben gleichen Namens
  q.plan.auftraege
    .filter((a) => /booster/i.test(a.pos))
    .forEach((a) => {
      const r = a as unknown as Record<string, number>;
      AZA_JAHRE.forEach((j) => {
        const betrag = r[j.key] || 0;
        if (betrag <= 0) return;
        const nr = a.pos.match(/(\d+)\s*$/)?.[1];
        const vg = q.vergaben.find((v) => /booster/i.test(v.titel) && nr && new RegExp(`\\b${nr}\\b`).test(v.titel));
        const vergeben = !!vg && ['Zuschlag', 'abgeschlossen'].includes(vg.status);
        out.push({
          id: `booster-${a.pos}-${j.key}`,
          gruppe: 'Transformations-Booster',
          titel: a.pos,
          von: j.von,
          bis: j.bis,
          meilenstein: false,
          budget: betrag,
          status: vg?.status === 'abgeschlossen' ? 'erledigt' : vergeben ? 'laufend' : j.bis < h ? 'kritisch' : 'offen',
          detail: vg ? `Vergabe: ${vg.titel} (${vg.status})` : `Planansatz ${j.short}, noch keine Vergabe`,
          targetPage: 'vergaben',
        });
      });
    });

  // Ökoprofit-Checkups
  q.oekoprofitCheckups.forEach((c) => {
    if (!c.termin1Datum) return;
    const ende = c.termin3Datum ? addDaysISO(c.termin3Datum, 28)! : addDaysISO(c.termin1Datum, 90)!;
    out.push({
      id: `oeko-${c.id}`,
      gruppe: 'Ökoprofit',
      titel: `Ökoprofit: ${c.startupName}`,
      von: c.termin1Datum,
      bis: ende,
      meilenstein: false,
      budget: c.verguetungBrutto || 5000,
      status: c.status === 'Abgeschlossen' ? 'erledigt' : zeitStatus(c.termin1Datum, ende, false),
      detail: `${c.status} · Berater ${c.berater || 'offen'}`,
      targetPage: 'vergaben',
    });
  });

  // Eigene Meilensteine
  q.meilensteine.forEach((m) =>
    out.push({
      id: `ms-${m.id}`,
      gruppe: 'Eigene Meilensteine',
      titel: m.titel,
      von: m.datum,
      bis: m.datum,
      meilenstein: true,
      budget: m.budget,
      status: m.erledigt ? 'erledigt' : m.datum < h ? 'kritisch' : 'offen',
      detail: m.budget ? `Budget ${euroDE(m.budget, 0)}` : 'ohne Budgetbezug',
      targetPage: 'steuerung',
    })
  );

  return out.sort((a, b) => GANTT_GRUPPEN.indexOf(a.gruppe) - GANTT_GRUPPEN.indexOf(b.gruppe) || a.von.localeCompare(b.von));
}

/** Lage eines Datums auf der Laufzeitachse in Prozent (geklemmt). */
export function achsenPosition(iso: string): number {
  const t = (s: string) => new Date(s + 'T12:00:00').getTime();
  const a = t(LAUFZEIT.von);
  const b = t(LAUFZEIT.bis);
  return Math.min(100, Math.max(0, ((t(iso) - a) / (b - a)) * 100));
}

/** Budget, das an offenen oder kritischen Einträgen eines Quartals hängt. */
export function budgetJeQuartal(eintraege: GanttEintrag[]): { quartal: string; offen: number; erledigt: number }[] {
  const map = new Map<string, { offen: number; erledigt: number }>();
  eintraege
    .filter((e) => e.budget > 0)
    .forEach((e) => {
      const q = `${e.bis.slice(0, 4)}-Q${Math.ceil(Number(e.bis.slice(5, 7)) / 3)}`;
      const v = map.get(q) || { offen: 0, erledigt: 0 };
      if (e.status === 'erledigt') v.erledigt = addEuro(v.erledigt, e.budget);
      else v.offen = addEuro(v.offen, e.budget);
      map.set(q, v);
    });
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([quartal, v]) => ({ quartal, ...v }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Sachbericht-Vorlage
// ─────────────────────────────────────────────────────────────────────────────

export type BerichtTyp = 'zwischen' | 'verwendung';

export interface SachberichtEingabe {
  typ: BerichtTyp;
  jahr: number;
  heuteISO: string;
  fkz: string;
  usecases: UseCase[];
  partners: Partner[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  wirkung: WirkungsKennzahlen;
  /** Plan/Ist des Berichtsjahres bzw. der Laufzeit (Verwendungsnachweis) */
  plan: number;
  ist: number;
  abrufeEingegangen: number;
  abweichungen: string[];
  leerstandText: string;
}

export interface SachberichtAbschnitt {
  key: string;
  titel: string;
  text: string;
}

export const berichtId = (typ: BerichtTyp, jahr: number) => (typ === 'verwendung' ? 'verwendung' : `zwischen-${jahr}`);

const liste = (zeilen: string[]) => zeilen.map((z) => `– ${z}`).join('\n');

export function buildSachbericht(e: SachberichtEingabe): SachberichtAbschnitt[] {
  const zeitraum =
    e.typ === 'verwendung'
      ? '01.04.2025 bis 31.03.2029 (gesamte Laufzeit)'
      : e.jahr === 2025
      ? '01.04.2025 bis 31.12.2025'
      : e.jahr === 2029
      ? '01.01.2029 bis 31.03.2029'
      : `01.01.${e.jahr} bis 31.12.${e.jahr}`;
  const nachStatus = (s: UseCase['status']) => e.usecases.filter((u) => u.status === s).length;
  const relevanteUc = e.usecases.filter((u) => u.status !== 'Pipeline');
  const checks = e.oekoprofitCheckups;
  const booster = e.vergaben.filter((v) => /booster/i.test(v.titel));
  const startups = e.partners.filter((p) => p.typ === 'Startup / Lösungspartner');
  const industrie = e.partners.filter((p) => p.typ === 'Industrieunternehmen');
  const quote = e.plan > 0 ? Math.round((e.ist / e.plan) * 1000) / 10 : 0;

  return [
    {
      key: 'rahmen',
      titel: '1. Projektrahmen und Berichtszeitraum',
      text: `Vorhaben: Zukunftsstoff – Made in Düren (MiD-PTC), STARK-Programm, FKZ ${e.fkz}.\nZuwendungsempfänger: WIN.DN GmbH. Bewilligungsbehörde: BAFA. Förderquote: 90 % Bund, 10 % Eigenanteil (Ausgabenbasis).\nBerichtszeitraum: ${zeitraum}.\nArt des Berichts: ${e.typ === 'verwendung' ? 'Sachbericht zum Verwendungsnachweis' : `Sachbericht zum Zwischennachweis ${e.jahr}`}.`,
    },
    {
      key: 'stand',
      titel: '2. Ziele und Stand der Arbeiten',
      text: `Ziel des Vorhabens ist die Transformation der Papier-, Textil- und Chemieindustrie im Kreis Düren durch Kooperationen zwischen etablierten Unternehmen und Startups.\n\nZum Stichtag ${datumDE(e.heuteISO)} umfasst das Portfolio ${e.usecases.length} Use Cases:\n${liste([
        `${nachStatus('aktiv')} aktiv, ${nachStatus('in Vorbereitung')} in Vorbereitung, ${nachStatus('in Prüfung')} in Prüfung, ${nachStatus('Pipeline')} in der Pipeline`,
        `${nachStatus('abgeschlossen')} abgeschlossen, ${nachStatus('kritisch')} kritisch`,
        `${e.wirkung.pilotprojekte} Vorhaben im Pilotbetrieb oder weiter fortgeschritten`,
      ])}`,
    },
    {
      key: 'usecases',
      titel: '3. Industrie- und Startup-Use-Cases',
      text: relevanteUc.length
        ? relevanteUc
            .map((u) =>
              [
                `${u.titel}`,
                `Partner: ${[u.unternehmen, u.startupPartner].filter(Boolean).join(', ')}`,
                `Problemstellung: ${u.problemstellung || u.thema || '[ergänzen]'}`,
                `Lösungsansatz: ${u.loesungsansatz || u.loesung || '[ergänzen]'}`,
                `Status & nächste Schritte: ${u.reifegrad}, ${u.status}. ${u.statusNextSteps || '[ergänzen]'}`,
                `Standort-Mehrwert: ${u.standortMehrwert || '[ergänzen]'}`,
              ].join('\n')
            )
            .join('\n\n')
        : 'Im Berichtszeitraum wurden noch keine Use Cases über die Pipeline hinaus entwickelt.',
    },
    {
      key: 'oekoprofit',
      titel: '4. Ökoprofit-Checkups und Transformations-Booster',
      text: `Ökoprofit-Checkups (je 5.000 € brutto, Position 0835): ${checks.length} beauftragt, davon ${checks.filter((c) => c.status === 'Abgeschlossen').length} abgeschlossen. Die Checkups folgen der verbindlichen Struktur aus drei Terminen (Skalierungsanalyse, regionale Markterschließung, Skalierungsstrategie und Pitch-Vorbereitung); eine formale Ökobilanz nach ISO 14040/14044 ist ausdrücklich nicht Gegenstand.${
        checks.length ? '\n' + liste(checks.map((c) => `${c.startupName}: ${c.status}${c.pitchEvent ? `, Pitch bei ${c.pitchEvent}` : ''}`)) : ''
      }\n\nTransformations-Booster: ${booster.length} Vergabeverfahren, davon ${booster.filter((v) => ['Zuschlag', 'abgeschlossen'].includes(v.status)).length} bezuschlagt (${euroDE(e.wirkung.boosterVolumen, 0)}).`,
    },
    {
      key: 'netzwerk',
      titel: '5. Netzwerk und Partner',
      text: `Im Netzwerk sind ${e.partners.length} Partner erfasst: ${industrie.length} Industrieunternehmen, ${startups.length} Startups bzw. Lösungspartner. ${e.wirkung.partnerAktiv} Partner sind aktiv oder in einem laufenden Piloten. Beteiligt an Use Cases sind ${e.wirkung.unternehmen} Unternehmen und ${e.wirkung.startups} Startups.`,
    },
    {
      key: 'wirkung',
      titel: '6. Wirkung in der Region',
      text:
        e.wirkung.useCasesMitWirkung > 0
          ? `Für ${e.wirkung.useCasesMitWirkung} Use Cases liegen Wirkungsangaben vor (Schätzung oder Messung, Quelle je Use Case dokumentiert):\n${liste([
              `CO₂-Einsparung: ${e.wirkung.co2.toLocaleString('de-DE')} t pro Jahr`,
              `Ressourcen im Kreislauf: ${e.wirkung.ressourcen.toLocaleString('de-DE')} t pro Jahr`,
              `gesicherte oder neue Arbeitsplätze: ${e.wirkung.arbeitsplaetze}`,
              `ausgelöste Folgeinvestitionen: ${euroDE(e.wirkung.investition, 0)}`,
            ])}`
          : 'Quantitative Wirkungen werden je Use Case erfasst, sobald Pilotergebnisse vorliegen. [ergänzen]',
    },
    {
      key: 'finanzen',
      titel: '7. Finanzielle Umsetzung',
      text: `${e.typ === 'verwendung' ? 'Über die Laufzeit' : `Im Förderjahr ${e.jahr}`} standen zuwendungsfähige Ausgaben von ${euroDE(e.plan)} im Plan. Verausgabt wurden ${euroDE(e.ist)} (${quote.toLocaleString('de-DE')} %). Eingegangene Bundesmittel bislang: ${euroDE(e.abrufeEingegangen)}. Die zahlenmäßige Aufstellung enthält der beigefügte Verwendungsnachweis (Belegliste je Kostenposition 0812–0843).`,
    },
    {
      key: 'abweichungen',
      titel: '8. Abweichungen vom Finanzierungs- und Arbeitsplan',
      text:
        [e.abweichungen.length ? liste(e.abweichungen) : '', e.leerstandText].filter(Boolean).join('\n\n') ||
        'Es gab keine wesentlichen Abweichungen vom Finanzierungsplan.',
    },
    {
      key: 'ausblick',
      titel: e.typ === 'verwendung' ? '9. Ergebnisse und Verstetigung' : '9. Ausblick',
      text: (() => {
        const naechste = e.usecases
          .filter((u) => u.statusNextSteps && !['abgeschlossen', 'Pipeline'].includes(u.status))
          .slice(0, 8)
          .map((u) => `${u.titel}: ${u.statusNextSteps}`);
        return naechste.length ? `Nächste Schritte der laufenden Vorhaben:\n${liste(naechste)}` : '[ergänzen]';
      })(),
    },
  ];
}

export function sachberichtHtml(titel: string, abschnitte: SachberichtAbschnitt[]): string {
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const absatz = (t: string) =>
    t
      .split(/\n{2,}/)
      .map((block) => {
        const zeilen = block.split('\n');
        if (zeilen.every((z) => z.startsWith('– '))) return `<ul>${zeilen.map((z) => `<li>${esc(z.slice(2))}</li>`).join('')}</ul>`;
        return `<p>${zeilen.map(esc).join('<br>')}</p>`;
      })
      .join('');
  return `<h1>${esc(titel)}</h1>${abschnitte.map((a) => `<h2>${esc(a.titel)}</h2>${absatz(a.text)}`).join('')}
  <table class="sig"><tr><td>Ort, Datum</td><td style="width:10%;border:none"></td><td>Unterschrift Projektleitung</td></tr></table>`;
}

