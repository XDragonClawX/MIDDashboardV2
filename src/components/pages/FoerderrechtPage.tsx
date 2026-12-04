import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, CheckCircle2, ClipboardCopy, Download, FileText, Printer, Upload, XCircle } from 'lucide-react';
import { AZA_JAHRE, AZA_VERSION_META, getAzaPlan } from '../../data';
import type {
  AzaPlanVersion,
  MitarbeiterStamm,
  Mittelabruf,
  PersonalEintrag,
  Rechnungsbeleg,
  SystemSettings,
  Zahlungsanforderung,
} from '../../types';
import { downloadCSV, formatEuro, PROFI_STARK_FKZ } from '../../utils';
import {
  AbgleichStatus,
  aenderungsantragHtml,
  AmpelStatus,
  BEGRUENDUNGEN,
  BegruendungKey,
  buildAenderungsantrag,
  erkenneLohnSpalten,
  findeKopfzeile,
  istJePosition,
  jahrZuPlanKey,
  LOHN_FELDER,
  LohnFeld,
  lohnAbgleich,
  LohnZuordnung,
  parseLohnZeilen,
  planJePosition,
  positionsAmpel,
  PruefStatus,
  pruefeZa,
  zaPruefvermerkHtml,
} from '../../foerderrecht';
import { downloadWordDoc, printDokument, datumDE } from '../../dokument';
import { PmDaten } from '../../pmDaten';
import { btnPrimaer, btnSekundaer, eingabe, Kachel, Karte, Leer, PageHeader, Pill, Tabs, Ton } from '../ui/PmUi';

type Tab = 'ampel' | 'antrag' | 'lohn' | 'za';

interface Props {
  personal: PersonalEintrag[];
  rechnungen: Rechnungsbeleg[];
  mitarbeiterStamm: MitarbeiterStamm[];
  zas: Zahlungsanforderung[];
  mittelabrufe: Mittelabruf[];
  settings: SystemSettings;
  pm: PmDaten;
  onPmChange: (patch: Partial<PmDaten>) => void;
  heuteISO: string;
}

const AMPEL_TON: Record<AmpelStatus, Ton> = { gruen: 'gut', gelb: 'warn', rot: 'kritisch', leer: 'neutral' };
const AMPEL_TEXT: Record<AmpelStatus, string> = { gruen: 'im Rahmen', gelb: 'beobachten', rot: 'handeln', leer: '–' };
const PRUEF_TON: Record<PruefStatus, Ton> = { ok: 'gut', hinweis: 'warn', fehler: 'kritisch' };
const PRUEF_TEXT: Record<PruefStatus, string> = { ok: 'in Ordnung', hinweis: 'Hinweis', fehler: 'Fehler' };
const ABGLEICH_TEXT: Record<AbgleichStatus, [string, Ton]> = {
  ok: ['stimmt', 'gut'],
  abweichung: ['Abweichung', 'warn'],
  fehlt_dashboard: ['fehlt im Dashboard', 'kritisch'],
  fehlt_lohn: ['fehlt in Lohnliste', 'kritisch'],
};

const pct = (v: number | null) => (v === null ? '–' : `${v > 0 ? '+' : ''}${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`);
const eur = (v: number) => formatEuro(v, 0);
const eur2 = (v: number) => formatEuro(v, 2);

export default function FoerderrechtPage(props: Props) {
  const [tab, setTab] = useState<Tab>('ampel');
  const ampelRot = useAmpel(props, 'gesamt').zeilen.filter((z) => z.status === 'rot').length;
  return (
    <div className="space-y-6 page-stagger">
      <PageHeader
        titel="Förderrecht & Prüfung"
        untertitel="Sichert die Förderfähigkeit: Ansätze je Kostenposition überwachen, Änderungsanträge vorbereiten, Lohnbuchhaltung abgleichen und jede Zahlungsanforderung vor dem Einreichen prüfen."
      />
      <Tabs<Tab>
        aktiv={tab}
        onChange={setTab}
        tabs={[
          { id: 'ampel', label: 'Positions-Ampel', badge: ampelRot },
          { id: 'antrag', label: 'Änderungsantrag' },
          { id: 'lohn', label: 'Lohnabgleich' },
          { id: 'za', label: 'ZA-Prüfprotokoll' },
        ]}
      />
      {tab === 'ampel' && <AmpelTab {...props} onAntrag={() => setTab('antrag')} />}
      {tab === 'antrag' && <AntragTab {...props} />}
      {tab === 'lohn' && <LohnTab {...props} />}
      {tab === 'za' && <ZaTab {...props} />}
    </div>
  );
}

// ─── 1. Positions-Ampel ──────────────────────────────────────────────────────

function useAmpel(p: Props, scope: string) {
  return useMemo(() => {
    const plan = getAzaPlan(p.settings.azaVersion);
    const jahr = scope === 'gesamt' ? null : Number(scope);
    const yearKeys = jahr ? [jahrZuPlanKey(jahr)] : AZA_JAHRE.map((j) => j.key);
    const zeitraum = jahr ? AZA_JAHRE.find((j) => j.key === jahrZuPlanKey(jahr))! : { von: '2025-04-01', bis: '2029-03-31' };
    const pers = jahr ? p.personal.filter((x) => x.foerderjahr === jahr) : p.personal;
    const rech = jahr ? p.rechnungen.filter((x) => x.foerderjahr === jahr) : p.rechnungen;
    return positionsAmpel({
      plan: planJePosition(plan, yearKeys),
      ist: istJePosition(pers, rech, p.mitarbeiterStamm, p.settings.vorsteuerabzugsberechtigt),
      von: zeitraum.von,
      bis: zeitraum.bis,
      heuteISO: p.heuteISO,
      schwellePct: p.pm.schwellePct,
    });
  }, [p.personal, p.rechnungen, p.mitarbeiterStamm, p.settings, p.pm.schwellePct, p.heuteISO, scope]);
}

function AmpelTab(p: Props & { onAntrag: () => void }) {
  const aktJahr = Number(p.heuteISO.slice(0, 4));
  const [scope, setScope] = useState<string>(aktJahr >= 2025 && aktJahr <= 2029 ? String(aktJahr) : 'gesamt');
  const a = useAmpel(p, scope);
  const s = p.pm.schwellePct;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Zeitraum
          <select className={eingabe} value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="gesamt">Gesamtlaufzeit 04/2025 – 03/2029</option>
            {AZA_JAHRE.map((j) => (
              <option key={j.key} value={j.short}>
                Förderjahr {j.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Zulässige Überschreitung je Ansatz
          <span className="inline-flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              value={s}
              onChange={(e) => p.onPmChange({ schwellePct: Math.min(100, Math.max(1, Number(e.target.value) || 20)) })}
              className={`${eingabe} w-20 text-right tabular-nums`}
            />
            <span className="text-sm text-zinc-600">%</span>
          </span>
        </label>
        <p className="text-xs text-zinc-500 max-w-md pb-1">
          Annahme: {s} % laut ANBest-P Nr. 1.2 bzw. Bescheid. Überschreitungen sind nur zulässig, wenn sie durch Einsparungen anderer Ansätze ausgeglichen
          werden.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Abgelaufene Zeit" wert={`${Math.round(a.zeitanteil * 100)} %`} sub="Basis der Hochrechnung" />
        <Kachel label="Ist / Plan" wert={eur(a.istGesamt)} sub={`von ${eur(a.planGesamt)} · Prognose ${eur(a.prognoseGesamt)}`} />
        <Kachel
          label="Mehrbedarf laut Prognose"
          wert={eur(a.mehrbedarf)}
          sub={`Einsparungen ${eur(a.einsparung)} · ${a.ausgleichMoeglich ? 'ausgleichbar' : 'nicht ausgleichbar'}`}
          ton={a.mehrbedarf === 0 ? 'gut' : a.ausgleichMoeglich ? 'warn' : 'kritisch'}
        />
        <Kachel
          label="Änderungsantrag"
          wert={a.aenderungsantragEmpfohlen ? 'empfohlen' : 'nicht nötig'}
          sub={
            a.aenderungsantragEmpfohlen
              ? 'mindestens ein Ansatz über der Grenze'
              : a.unterausschoepfung
              ? `keine Überschreitung, aber ${a.unterausschoepfung} Position(en) mit Verfallsrisiko`
              : 'alle Ansätze innerhalb der Grenze'
          }
          ton={a.aenderungsantragEmpfohlen ? 'kritisch' : a.unterausschoepfung ? 'warn' : 'gut'}
        />
      </div>

      <Karte
        titel="Ansätze je Kostenposition"
        aktion={
          (a.aenderungsantragEmpfohlen || a.unterausschoepfung > 0) && (
            <button type="button" className={btnPrimaer} onClick={p.onAntrag}>
              <FileText className="w-4 h-4" /> Änderungsantrag vorbereiten
            </button>
          )
        }
      >
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm min-w-[860px]">
            <thead>
              <tr className="text-xs text-zinc-500 border-b border-zinc-100">
                <th className="text-left font-medium px-5 py-2">Position</th>
                <th className="text-right font-medium px-3 py-2">Plan</th>
                <th className="text-right font-medium px-3 py-2">Plan anteilig</th>
                <th className="text-right font-medium px-3 py-2">Ist</th>
                <th className="text-right font-medium px-3 py-2">Prognose</th>
                <th className="text-left font-medium px-3 py-2 w-48">Auslastung</th>
                <th className="text-right font-medium px-3 py-2">Puffer bis Grenze</th>
                <th className="text-left font-medium px-5 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {a.zeilen.map((z) => {
                const max = Math.max(z.plan * (1 + s / 100), z.prognose, 1);
                const w = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
                return (
                  <tr key={z.code} className="border-b border-zinc-100 last:border-0">
                    <td className="px-5 py-2.5">
                      <div className="font-mono text-xs text-zinc-500">{z.code}</div>
                      <div className="text-zinc-800">{z.bezeichnung}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{eur(z.plan)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-500">{eur(z.planZeitanteilig)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                      {eur(z.ist)}
                      <div className="text-xs text-zinc-500 font-normal">{pct(z.abweichungPct)}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {eur(z.prognose)}
                      <div className="text-xs text-zinc-500">{pct(z.prognosePct)}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="relative h-2.5 rounded-full bg-zinc-100" title={`Grenze ${eur(z.plan * (1 + s / 100))}`}>
                        <div className="absolute inset-y-0 left-0 rounded-full bg-zinc-300" style={{ width: w(z.prognose) }} />
                        <div
                          className={`absolute inset-y-0 left-0 rounded-full ${
                            z.status === 'rot' ? 'bg-red-500' : z.status === 'gelb' ? 'bg-amber-500' : 'bg-petrol'
                          }`}
                          style={{ width: w(z.ist) }}
                        />
                        {z.plan > 0 && <div className="absolute -top-1 -bottom-1 w-px bg-zinc-700" style={{ left: w(z.plan) }} />}
                        {z.plan > 0 && <div className="absolute -top-1 -bottom-1 w-0.5 bg-red-600" style={{ left: w(z.plan * (1 + s / 100)) }} />}
                      </div>
                    </td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${z.puffer < 0 ? 'text-red-700 font-medium' : ''}`}>
                      {z.plan > 0 ? eur(z.puffer) : '–'}
                    </td>
                    <td className="px-5 py-2.5">
                      <Pill ton={AMPEL_TON[z.status]}>{AMPEL_TEXT[z.status]}</Pill>
                      <div className="text-xs text-zinc-500 mt-0.5">{z.hinweis}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500 mt-3">
          Balken: dunkel = Ist, hell = Prognose, schwarzer Strich = Planansatz, roter Strich = Grenze (+{s} %). Die Prognose rechnet das Ist linear auf das
          Zeitraumende hoch (ab 10 % Laufzeit).
        </p>
      </Karte>
    </div>
  );
}

// ─── 2. Änderungsantrag ──────────────────────────────────────────────────────

const VERSIONEN = Object.keys(AZA_VERSION_META) as AzaPlanVersion[];

function AntragTab(p: Props) {
  const [vA, setVA] = useState<AzaPlanVersion>(p.settings.azaVersion);
  const [vB, setVB] = useState<AzaPlanVersion>([...VERSIONEN].reverse().find((v) => v !== p.settings.azaVersion) ?? p.settings.azaVersion);
  const [kopiert, setKopiert] = useState(false);
  const eingabeAntrag = useMemo(() => {
    const istJeJahr: Record<string, number> = {};
    AZA_JAHRE.forEach((j) => {
      const jahr = Number(j.short);
      const ist = istJePosition(
        p.personal.filter((x) => x.foerderjahr === jahr),
        p.rechnungen.filter((x) => x.foerderjahr === jahr),
        p.mitarbeiterStamm,
        p.settings.vorsteuerabzugsberechtigt
      );
      istJeJahr[j.key] = Object.values(ist).reduce((s, v) => s + v, 0);
    });
    return {
      fkz: PROFI_STARK_FKZ,
      zuwendungsempfaenger: 'WIN.DN GmbH – Wirtschafts- und Innovationsnetzwerk Düren',
      datumISO: p.heuteISO,
      planA: getAzaPlan(vA),
      planALabel: AZA_VERSION_META[vA].label,
      planB: getAzaPlan(vB),
      planBLabel: AZA_VERSION_META[vB].label,
      begruendungen: p.pm.antragBegruendungen.filter((k): k is BegruendungKey => BEGRUENDUNGEN.some((b) => b.key === k)),
      freitext: p.pm.antragFreitext,
      istJeJahr,
    };
  }, [p.personal, p.rechnungen, p.mitarbeiterStamm, p.settings.vorsteuerabzugsberechtigt, p.heuteISO, vA, vB, p.pm.antragBegruendungen, p.pm.antragFreitext]);
  const d = useMemo(() => buildAenderungsantrag(eingabeAntrag), [eingabeAntrag]);

  const toggle = (k: string) =>
    p.onPmChange({
      antragBegruendungen: p.pm.antragBegruendungen.includes(k)
        ? p.pm.antragBegruendungen.filter((x) => x !== k)
        : [...p.pm.antragBegruendungen, k],
    });
  const dateiname = `Aenderungsantrag_${PROFI_STARK_FKZ}_${p.heuteISO}`;
  const kopieren = async () => {
    const text = [d.betreff, '', 'Sehr geehrte Damen und Herren,', '', ...d.absaetze.flatMap((a) => [a, '']), 'Mit freundlichen Grüßen'].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setKopiert(true);
      setTimeout(() => setKopiert(false), 1800);
    } catch {
      /* Zwischenablage nicht verfügbar */
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-5 items-start">
      <div className="space-y-5">
        <Karte titel="Planstände">
          <div className="space-y-3">
            {(
              [
                ['bisher (Plan A)', vA, setVA],
                ['neu (Plan B)', vB, setVB],
              ] as const
            ).map(([label, wert, set]) => (
              <label key={label} className="text-xs text-zinc-600 flex flex-col gap-1">
                {label}
                <select className={eingabe} value={wert} onChange={(e) => set(e.target.value as AzaPlanVersion)}>
                  {VERSIONEN.map((v) => (
                    <option key={v} value={v}>
                      {AZA_VERSION_META[v].label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <div className="flex items-center gap-2 text-sm">
              {d.kostenneutral ? (
                <Pill ton="gut">
                  <CheckCircle2 className="w-3.5 h-3.5" /> kostenneutral
                </Pill>
              ) : (
                <Pill ton="kritisch">
                  <AlertTriangle className="w-3.5 h-3.5" /> Gesamtsumme ändert sich
                </Pill>
              )}
              <span className="text-zinc-500 text-xs">{d.zeilen.length} geänderte Planzeilen</span>
            </div>
            {vA === vB && <p className="text-xs text-amber-800">Plan A und Plan B sind gleich. Wähle den neuen Planstand.</p>}
          </div>
        </Karte>
        <Karte titel="Begründung">
          <div className="space-y-2">
            {BEGRUENDUNGEN.map((b) => (
              <label key={b.key} className="flex items-start gap-2 text-sm text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[var(--color-petrol)]"
                  checked={p.pm.antragBegruendungen.includes(b.key)}
                  onChange={() => toggle(b.key)}
                />
                {b.label}
              </label>
            ))}
            <label className="text-xs text-zinc-600 flex flex-col gap-1 pt-2">
              Eigene Ergänzung (z. B. aus der Stellenbesetzung)
              <textarea
                rows={5}
                value={p.pm.antragFreitext}
                onChange={(e) => p.onPmChange({ antragFreitext: e.target.value })}
                className="px-2.5 py-2 text-sm rounded-lg border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-petrol/30"
              />
            </label>
          </div>
        </Karte>
      </div>

      <Karte
        titel="Entwurf"
        aktion={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSekundaer} onClick={kopieren}>
              <ClipboardCopy className="w-4 h-4" /> {kopiert ? 'Kopiert' : 'Text kopieren'}
            </button>
            <button type="button" className={btnSekundaer} onClick={() => printDokument(d.betreff, aenderungsantragHtml(eingabeAntrag, d))}>
              <Printer className="w-4 h-4" /> PDF
            </button>
            <button type="button" className={btnPrimaer} onClick={() => downloadWordDoc(dateiname, d.betreff, aenderungsantragHtml(eingabeAntrag, d))}>
              <Download className="w-4 h-4" /> Word (.doc)
            </button>
          </div>
        }
      >
        <article className="max-w-3xl text-sm text-zinc-800 leading-relaxed space-y-3">
          <p className="text-xs text-zinc-500">
            {eingabeAntrag.zuwendungsempfaenger} · {datumDE(p.heuteISO)}
          </p>
          <h3 className="font-display text-lg font-semibold text-zs-blau-schwarz">{d.betreff}</h3>
          <p>Sehr geehrte Damen und Herren,</p>
          {d.absaetze.map((a, i) => (
            <p key={i}>{a}</p>
          ))}
          <p>Mit freundlichen Grüßen</p>
        </article>
        <h3 className="text-sm font-semibold text-zs-blau-schwarz mt-6 mb-2">Anlage: Jahressummen</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-xs text-zinc-500 border-b border-zinc-100">
                <th className="text-left font-medium py-1.5">Planstand</th>
                {d.jahre.map((j) => (
                  <th key={j.key} className="text-right font-medium py-1.5 px-2">
                    {j.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {(
                [
                  ['bisher', (j: (typeof d.jahre)[number]) => j.planA],
                  ['neu', (j: (typeof d.jahre)[number]) => j.planB],
                  ['Veränderung', (j: (typeof d.jahre)[number]) => j.delta],
                ] as const
              ).map(([l, f]) => (
                <tr key={l} className="border-b border-zinc-100 last:border-0">
                  <td className="py-1.5 text-zinc-600">{l}</td>
                  {d.jahre.map((j) => (
                    <td
                      key={j.key}
                      className={`py-1.5 px-2 text-right ${l === 'Veränderung' && f(j) !== 0 ? (f(j) > 0 ? 'text-emerald-800' : 'text-red-700') : ''}`}
                    >
                      {eur(f(j))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Karte>
    </div>
  );
}

// ─── 3. Lohnabgleich ─────────────────────────────────────────────────────────

function LohnTab(p: Props) {
  const [rows, setRows] = useState<unknown[][] | null>(null);
  const [datei, setDatei] = useState('');
  const [kopf, setKopf] = useState(0);
  const [zuordnung, setZuordnung] = useState<LohnZuordnung>({});
  const [filter, setFilter] = useState<'alle' | 'offen'>('offen');
  const [fehler, setFehler] = useState('');

  const laden = async (f: File) => {
    setFehler('');
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const r = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' });
      const k = findeKopfzeile(r);
      setRows(r);
      setKopf(k);
      setZuordnung(erkenneLohnSpalten(r[k] || []));
      setDatei(f.name);
    } catch (e) {
      setFehler(`Datei konnte nicht gelesen werden: ${(e as Error).message}`);
    }
  };

  const jahrAusDatei = Number(datei.match(/20\d{2}/)?.[0]) || undefined;
  const lohn = useMemo(() => (rows ? parseLohnZeilen(rows, kopf, zuordnung, jahrAusDatei) : []), [rows, kopf, zuordnung, jahrAusDatei]);
  const abgleich = useMemo(
    () => lohnAbgleich({ lohn, personal: p.personal, stamm: p.mitarbeiterStamm }),
    [lohn, p.personal, p.mitarbeiterStamm]
  );
  const sichtbar = filter === 'alle' ? abgleich : abgleich.filter((z) => z.status !== 'ok');
  const zaehl = (s: AbgleichStatus) => abgleich.filter((z) => z.status === s).length;
  const kopfzeile = rows?.[kopf] ?? [];

  const exportCsv = () =>
    downloadCSV(`Lohnabgleich_${p.heuteISO}.csv`, [
      ['Mitarbeiter/in', 'Jahr', 'Monat', 'Lohn gesamt', 'Lohn Brutto', 'Lohn SV', 'Dashboard AG-Kosten', 'Dashboard 0812/0817', 'Dashboard 0820', 'Differenz', 'Status'],
      ...abgleich.map((z) => [
        z.mitarbeiter,
        z.jahr,
        z.monat,
        z.lohnGesamt ?? '',
        z.lohnBrutto ?? '',
        z.lohnSv ?? '',
        z.dashGesamt ?? '',
        z.dashBrutto ?? '',
        z.dashSv ?? '',
        z.delta,
        ABGLEICH_TEXT[z.status][0],
      ]),
    ]);

  return (
    <div className="space-y-5">
      <Karte titel="Export der Lohnbuchhaltung einlesen">
        <div className="flex flex-wrap items-center gap-3">
          <label className={`${btnPrimaer} relative`}>
            <Upload className="w-4 h-4" /> Datei wählen (.xlsx, .csv)
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="absolute inset-0 opacity-0 cursor-pointer"
              onChange={(e) => e.target.files?.[0] && laden(e.target.files[0])}
              aria-label="Lohn-Export wählen"
            />
          </label>
          <span className="text-sm text-zinc-600">{datei || 'z. B. Arbeitgeberkosten_Sachkosten_MID_2026-Juli-Sept.xlsx'}</span>
        </div>
        <p className="text-xs text-zinc-500 mt-2">
          Je Zeile eine Person und ein Monat. Die Spalten werden an den Überschriften erkannt und lassen sich unten korrigieren. Die Datei verlässt den Rechner
          nicht.
        </p>
        {fehler && <p className="text-sm text-red-700 mt-2">{fehler}</p>}
        {rows && (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            <label className="text-xs text-zinc-600 flex flex-col gap-1">
              Kopfzeile
              <select className={eingabe} value={kopf} onChange={(e) => setKopf(Number(e.target.value))}>
                {rows.slice(0, 15).map((_, i) => (
                  <option key={i} value={i}>
                    Zeile {i + 1}
                  </option>
                ))}
              </select>
            </label>
            {LOHN_FELDER.map((f) => (
              <label key={f.key} className="text-xs text-zinc-600 flex flex-col gap-1">
                {f.label}
                {f.pflicht ? ' *' : ''}
                <select
                  className={eingabe}
                  value={zuordnung[f.key] ?? ''}
                  onChange={(e) =>
                    setZuordnung((z) => {
                      const n = { ...z };
                      if (e.target.value === '') delete n[f.key as LohnFeld];
                      else n[f.key as LohnFeld] = Number(e.target.value);
                      return n;
                    })
                  }
                >
                  <option value="">–</option>
                  {kopfzeile.map((h, i) => (
                    <option key={i} value={i}>
                      {String(h || `Spalte ${i + 1}`).slice(0, 40)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
      </Karte>

      {rows && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Kachel label="Stimmen überein" wert={zaehl('ok')} sub={`von ${abgleich.length} Personenmonaten`} ton="gut" />
            <Kachel label="Abweichungen" wert={zaehl('abweichung')} sub="Toleranz 1 €" ton={zaehl('abweichung') ? 'warn' : 'gut'} />
            <Kachel label="Fehlen im Dashboard" wert={zaehl('fehlt_dashboard')} sub="in Personalkosten nachtragen" ton={zaehl('fehlt_dashboard') ? 'kritisch' : 'gut'} />
            <Kachel label="Fehlen in der Lohnliste" wert={zaehl('fehlt_lohn')} sub="Buchung prüfen" ton={zaehl('fehlt_lohn') ? 'kritisch' : 'gut'} />
          </div>
          <Karte
            titel="Abgleich je Person und Monat"
            aktion={
              <div className="flex gap-2">
                <select className={eingabe} value={filter} onChange={(e) => setFilter(e.target.value as 'alle' | 'offen')}>
                  <option value="offen">nur Auffälligkeiten</option>
                  <option value="alle">alle Zeilen</option>
                </select>
                <button type="button" className={btnSekundaer} onClick={exportCsv} disabled={!abgleich.length}>
                  <Download className="w-4 h-4" /> CSV
                </button>
              </div>
            }
          >
            {lohn.length === 0 ? (
              <Leer>Keine Zeilen erkannt. Bitte Kopfzeile sowie die Spalten „Mitarbeiter/in“ und „Monat“ zuordnen.</Leer>
            ) : sichtbar.length === 0 ? (
              <Leer>Alle {abgleich.length} Personenmonate stimmen mit den Personalkosten im Dashboard überein.</Leer>
            ) : (
              <div className="overflow-x-auto -mx-5">
                <table className="w-full text-sm min-w-[820px]">
                  <thead>
                    <tr className="text-xs text-zinc-500 border-b border-zinc-100">
                      <th className="text-left font-medium px-5 py-2">Mitarbeiter/in</th>
                      <th className="text-left font-medium px-3 py-2">Monat</th>
                      <th className="text-right font-medium px-3 py-2">Lohnbuchhaltung</th>
                      <th className="text-right font-medium px-3 py-2">Dashboard (0812/0817 + 0820)</th>
                      <th className="text-right font-medium px-3 py-2">Differenz</th>
                      <th className="text-left font-medium px-5 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {sichtbar.map((z, i) => (
                      <tr key={i} className="border-b border-zinc-100 last:border-0">
                        <td className="px-5 py-2">{z.mitarbeiter}</td>
                        <td className="px-3 py-2">
                          {String(z.monat).padStart(2, '0')}/{z.jahr}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {z.lohnGesamt !== null ? eur2(z.lohnGesamt) : '–'}
                          {z.lohnBrutto !== null && (
                            <div className="text-xs text-zinc-500">
                              Brutto {eur2(z.lohnBrutto)} · SV {eur2(z.lohnSv ?? 0)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {z.dashGesamt !== null ? eur2(z.dashGesamt) : '–'}
                          {z.dashBrutto !== null && (
                            <div className="text-xs text-zinc-500">
                              Brutto {eur2(z.dashBrutto)} · SV {eur2(z.dashSv ?? 0)}
                            </div>
                          )}
                        </td>
                        <td className={`px-3 py-2 text-right font-medium ${Math.abs(z.delta) > 1 ? 'text-red-700' : ''}`}>{eur2(z.delta)}</td>
                        <td className="px-5 py-2">
                          <Pill ton={ABGLEICH_TEXT[z.status][1]}>{ABGLEICH_TEXT[z.status][0]}</Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Karte>
        </>
      )}
    </div>
  );
}

// ─── 4. ZA-Prüfprotokoll ─────────────────────────────────────────────────────

function ZaTab(p: Props) {
  const sortiert = useMemo(() => [...p.zas].sort((a, b) => b.datum.localeCompare(a.datum)), [p.zas]);
  const [zaId, setZaId] = useState<number | null>(sortiert[0]?.id ?? null);
  const [basis, setBasis] = useState<'kumuliert' | 'zeitraum'>('kumuliert');
  const za = sortiert.find((z) => z.id === zaId) ?? sortiert[0];
  const pr = useMemo(
    () =>
      za
        ? pruefeZa({
            za,
            zas: p.zas,
            personal: p.personal,
            rechnungen: p.rechnungen,
            stamm: p.mitarbeiterStamm,
            mittelabrufe: p.mittelabrufe,
            vorsteuerabzugsberechtigt: p.settings.vorsteuerabzugsberechtigt,
            basis,
          })
        : null,
    [za, p.zas, p.personal, p.rechnungen, p.mitarbeiterStamm, p.mittelabrufe, p.settings.vorsteuerabzugsberechtigt, basis]
  );
  if (!za || !pr) return <Leer>Noch keine Zahlungsanforderung erfasst.</Leer>;
  const titel = `Prüfvermerk ${za.bezeichnung}`;
  const html = () => zaPruefvermerkHtml(pr, PROFI_STARK_FKZ, p.pm.pruefer, p.heuteISO);
  const Icon = { ok: CheckCircle2, hinweis: AlertTriangle, fehler: XCircle };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Zahlungsanforderung
          <select className={eingabe} value={za.id} onChange={(e) => setZaId(Number(e.target.value))}>
            {sortiert.map((z) => (
              <option key={z.id} value={z.id}>
                {z.bezeichnung} ({z.status})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Abgleich Dashboard
          <select className={eingabe} value={basis} onChange={(e) => setBasis(e.target.value as 'kumuliert' | 'zeitraum')}>
            <option value="kumuliert">kumuliert seit erster ZA</option>
            <option value="zeitraum">nur Zeitraum dieser ZA</option>
          </select>
        </label>
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Geprüft von
          <input className={`${eingabe} w-48`} value={p.pm.pruefer} onChange={(e) => p.onPmChange({ pruefer: e.target.value })} placeholder="Name" />
        </label>
        <div className="flex gap-2 ml-auto">
          <button type="button" className={btnSekundaer} onClick={() => downloadWordDoc(`Pruefvermerk_${za.datum}`, titel, html())}>
            <Download className="w-4 h-4" /> Word
          </button>
          <button type="button" className={btnPrimaer} onClick={() => printDokument(titel, html())}>
            <Printer className="w-4 h-4" /> Prüfvermerk (PDF)
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Pill ton={PRUEF_TON[pr.gesamtStatus]}>Gesamt: {PRUEF_TEXT[pr.gesamtStatus]}</Pill>
        <span className="text-xs text-zinc-500">
          Zeile 19 laut ZA {eur2(za.zeile19Anforderung)} · Stichtag {datumDE(za.stichtagIst)}
        </span>
      </div>

      <ol className="space-y-4">
        {pr.schritte.map((s) => {
          const I = Icon[s.status];
          return (
            <li key={s.nr} className="bg-white rounded-xl border border-zinc-200">
              <div className="flex items-start gap-3 px-5 pt-4">
                <span className="w-7 h-7 shrink-0 rounded-full bg-zs-blau-schwarz text-white text-sm font-semibold inline-flex items-center justify-center">
                  {s.nr}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-zs-blau-schwarz">{s.titel}</h3>
                    <Pill ton={PRUEF_TON[s.status]}>
                      <I className="w-3.5 h-3.5" /> {PRUEF_TEXT[s.status]}
                    </Pill>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">{s.beschreibung}</p>
                </div>
              </div>
              <div className="px-5 pb-4 pt-3 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
                <table className="w-full text-sm tabular-nums">
                  <tbody>
                    {s.zeilen.map((z) => {
                      const diff = z.vergleich !== undefined ? z.wert - z.vergleich : 0;
                      return (
                        <tr key={z.label} className="border-b border-zinc-100 last:border-0">
                          <td className="py-1.5 text-zinc-600">{z.label}</td>
                          <td className="py-1.5 text-right font-medium">
                            {s.nr === 5 && z.label === 'Belege vollständig' ? (z.wert ? 'ja' : 'nein') : eur2(z.wert)}
                          </td>
                          <td className="py-1.5 text-right text-zinc-500 text-xs pl-3">
                            {z.vergleich !== undefined && (
                              <>
                                {z.vergleichLabel}: {eur2(z.vergleich)}
                                {Math.abs(diff) > 0.05 && <span className="text-red-700 ml-1">(Δ {eur2(diff)})</span>}
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className={`text-sm rounded-lg p-3 ${s.status === 'ok' ? 'bg-emerald-50 text-emerald-900' : s.status === 'hinweis' ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
                  {s.befund}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
