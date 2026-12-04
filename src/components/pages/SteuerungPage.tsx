import { Fragment, useMemo, useState } from 'react';
import { ArrowRight, Check, ClipboardCopy, Download, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { AZA_JAHRE, getAzaPlan } from '../../data';
import type {
  MitarbeiterStamm,
  Mittelabruf,
  OekoprofitCheckup,
  Partner,
  PersonalEintrag,
  Rechnungsbeleg,
  SystemSettings,
  UseCase,
  Vergabe,
  Zahlungsanforderung,
} from '../../types';
import { formatEuro, PROFI_STARK_FKZ, sumEuro } from '../../utils';
import {
  achsenPosition,
  berichtId,
  BerichtTyp,
  budgetJeQuartal,
  buildGantt,
  buildSachbericht,
  defaultSollVzae,
  GANTT_GRUPPEN,
  GanttGruppe,
  GanttStatus,
  leerstandBegruendung,
  projektMonate,
  sachberichtHtml,
  stellenbesetzung,
} from '../../steuerung';
import { istJePosition, jahrZuPlanKey, planJePosition, positionsAmpel } from '../../foerderrecht';
import { computeWirkung, WirkungDaten } from '../../wirkung';
import { naechsteId, PmDaten } from '../../pmDaten';
import { datumDE, downloadWordDoc, printDokument } from '../../dokument';
import { btnPrimaer, btnSekundaer, eingabe, Kachel, Karte, Leer, PageHeader, Pill, Tabs } from '../ui/PmUi';

type Tab = 'stellen' | 'gantt' | 'sachbericht';

interface Props {
  settings: SystemSettings;
  personal: PersonalEintrag[];
  rechnungen: Rechnungsbeleg[];
  mitarbeiterStamm: MitarbeiterStamm[];
  usecases: UseCase[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  zas: Zahlungsanforderung[];
  mittelabrufe: Mittelabruf[];
  partners: Partner[];
  wirkung: WirkungDaten;
  pm: PmDaten;
  onPmChange: (patch: Partial<PmDaten>) => void;
  onNavigate: (page: string) => void;
  heuteISO: string;
}

const eur = (v: number) => formatEuro(v, 0);

export default function SteuerungPage(props: Props) {
  const [tab, setTab] = useState<Tab>('stellen');
  return (
    <div className="space-y-6 page-stagger">
      <PageHeader
        titel="Projektsteuerung"
        untertitel="Besetzung der Stellen gegen den Plan, alle Meilensteine der Laufzeit auf einer Zeitachse und eine vorbefüllte Vorlage für Zwischen- und Verwendungsnachweis."
      />
      <Tabs<Tab>
        aktiv={tab}
        onChange={setTab}
        tabs={[
          { id: 'stellen', label: 'Stellenbesetzung' },
          { id: 'gantt', label: 'Meilensteinplan' },
          { id: 'sachbericht', label: 'Sachbericht' },
        ]}
      />
      {tab === 'stellen' && <StellenTab {...props} />}
      {tab === 'gantt' && <GanttTab {...props} />}
      {tab === 'sachbericht' && <SachberichtTab {...props} />}
    </div>
  );
}

// ─── 5. Stellenbesetzung ─────────────────────────────────────────────────────

function zellFarbe(ist: number, plan: number, abgelaufen: boolean): string {
  if (!abgelaufen) return plan > 0 ? 'bg-zinc-100' : 'bg-transparent';
  if (plan <= 0) return ist > 0 ? 'bg-sky-300' : 'bg-transparent';
  const r = ist / plan;
  if (r === 0) return 'bg-red-200';
  if (r < 0.5) return 'bg-amber-200';
  if (r < 0.9) return 'bg-emerald-200';
  if (r <= 1.1) return 'bg-emerald-500';
  return 'bg-sky-400';
}

function StellenTab(p: Props) {
  const [uebernommen, setUebernommen] = useState(false);
  const e = useMemo(
    () =>
      stellenbesetzung({
        plan: getAzaPlan(p.settings.azaVersion),
        personal: p.personal,
        stamm: p.mitarbeiterStamm,
        sollVzae: p.pm.sollVzae,
        heuteISO: p.heuteISO,
      }),
    [p.settings.azaVersion, p.personal, p.mitarbeiterStamm, p.pm.sollVzae, p.heuteISO]
  );
  const monate = projektMonate();
  const sollGesamt = sumEuro(e.zeilen.map((z) => z.sollVzae));
  const istGesamt = sumEuro(e.zeilen.map((z) => z.istVzae));
  const text = leerstandBegruendung(e);
  const uebernehmen = () => {
    const alt = p.pm.antragFreitext.trim();
    p.onPmChange({ antragFreitext: alt.includes(text) ? alt : [alt, text].filter(Boolean).join('\n\n') });
    setUebernommen(true);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Stellen laut Plan" wert={e.zeilen.length} sub={`${sollGesamt.toLocaleString('de-DE')} Soll-VZÄ`} />
        <Kachel label="Rechnerisch besetzt" wert={`${istGesamt.toLocaleString('de-DE')} VZÄ`} sub="Ø der abgelaufenen Monate" />
        <Kachel
          label="Nicht abgeflossene Personalmittel"
          wert={eur(e.minderausgabeGesamt)}
          sub={e.letzterAbgelaufenerMonat ? `bis ${e.letzterAbgelaufenerMonat.slice(5)}/${e.letzterAbgelaufenerMonat.slice(0, 4)}` : 'Projekt noch nicht gestartet'}
          ton={e.minderausgabeGesamt > 10000 ? 'warn' : 'neutral'}
        />
        <Kachel label="Personalplan Restlaufzeit" wert={eur(sumEuro(e.zeilen.map((z) => z.planRest)))} sub="ab aktuellem Monat" />
      </div>

      {text && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3">
          <p className="text-sm text-amber-900 flex-1">{text}</p>
          <div className="flex gap-2 shrink-0">
            <button type="button" className={btnSekundaer} onClick={uebernehmen}>
              {uebernommen ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {uebernommen ? 'Übernommen' : 'In Änderungsantrag übernehmen'}
            </button>
            {uebernommen && (
              <button type="button" className={btnPrimaer} onClick={() => p.onNavigate('foerderrecht')}>
                Zum Antrag <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <Karte titel="Soll und Ist je Stelle">
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm min-w-[880px]">
            <thead>
              <tr className="text-xs text-zinc-500 border-b border-zinc-100">
                <th className="text-left font-medium px-5 py-2">Stelle laut Plan</th>
                <th className="text-left font-medium px-3 py-2">Besetzt mit</th>
                <th className="text-right font-medium px-3 py-2">Soll-VZÄ</th>
                <th className="text-right font-medium px-3 py-2">Ist-VZÄ</th>
                <th className="text-right font-medium px-3 py-2">Plan bisher</th>
                <th className="text-right font-medium px-3 py-2">Ist bisher</th>
                <th className="text-right font-medium px-5 py-2">Minderausgabe</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {e.zeilen.map((z) => (
                <tr key={z.pos} className="border-b border-zinc-100 last:border-0">
                  <td className="px-5 py-2.5 text-zinc-800">{z.pos}</td>
                  <td className="px-3 py-2.5">
                    {z.mitarbeiter.length ? z.mitarbeiter.join(', ') : <Pill ton="kritisch">unbesetzt</Pill>}
                    {z.ersterIstMonat && <div className="text-xs text-zinc-500">seit {z.ersterIstMonat.slice(5)}/{z.ersterIstMonat.slice(0, 4)}</div>}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step={0.1}
                      value={z.sollVzae}
                      aria-label={`Soll-VZÄ ${z.pos}`}
                      onChange={(ev) => p.onPmChange({ sollVzae: { ...p.pm.sollVzae, [z.pos]: Math.max(0, Number(ev.target.value) || 0) } })}
                      className={`${eingabe} w-20 text-right`}
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {z.istVzae.toLocaleString('de-DE')}
                    <div className="text-xs text-zinc-500">{z.besetzungsgrad === null ? '–' : `${Math.round(z.besetzungsgrad * 100)} %`}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right">{eur(z.planBisher)}</td>
                  <td className="px-3 py-2.5 text-right">{eur(z.istBisher)}</td>
                  <td className={`px-5 py-2.5 text-right font-medium ${z.minderausgabe > 0 ? 'text-amber-800' : ''}`}>{eur(z.minderausgabe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {e.nichtZugeordnet.length > 0 && (
          <p className="text-xs text-amber-800 mt-3">
            Nicht zugeordnet (Rolle im Mitarbeiterstamm ergänzen): {e.nichtZugeordnet.join(', ')}
          </p>
        )}
        <p className="text-xs text-zinc-500 mt-3">
          Annahme: Soll-VZÄ 1,0 je Managementstelle und 0,5 für die Hilfskraft, solange nichts anderes eingetragen ist. Ist-VZÄ = Soll-VZÄ × (Ist ÷ Plan) der
          abgelaufenen Monate, Basis Arbeitgeberkosten.
        </p>
      </Karte>

      <Karte titel="Besetzung je Monat (Ist ÷ Plan)">
        <div className="overflow-x-auto">
          <div className="min-w-[900px]">
            <div className="grid gap-px" style={{ gridTemplateColumns: `200px repeat(${monate.length}, minmax(0, 1fr))` }}>
              <div />
              {monate.map((m) => (
                <div key={m.iso} className="text-[10px] text-zinc-500 text-center tabular-nums">
                  {m.monat === 1 || m.iso === '2025-04' ? m.jahr : ''}
                </div>
              ))}
              {e.zeilen.map((z) => (
                <Fragment key={z.pos}>
                  <div className="text-xs text-zinc-700 truncate pr-2 py-1" title={z.pos}>
                    {z.pos}
                  </div>
                  {z.monate.map((m) => (
                    <div
                      key={m.iso}
                      className={`h-6 rounded-[3px] ${zellFarbe(m.ist, m.plan, m.abgelaufen)} ${m.iso.endsWith('-01') ? 'ml-0.5' : ''}`}
                      title={`${m.iso}: Ist ${eur(m.ist)} / Plan ${eur(m.plan)}`}
                    />
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 mt-3 text-xs text-zinc-600">
          {[
            ['bg-red-200', 'unbesetzt'],
            ['bg-amber-200', 'unter 50 %'],
            ['bg-emerald-200', '50–90 %'],
            ['bg-emerald-500', 'planmäßig'],
            ['bg-sky-400', 'über Plan'],
            ['bg-zinc-100', 'künftige Monate'],
          ].map(([c, l]) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-sm ${c}`} />
              {l}
            </span>
          ))}
        </div>
      </Karte>
    </div>
  );
}

// ─── 6. Meilensteinplan ──────────────────────────────────────────────────────

const STATUS_FARBE: Record<GanttStatus, string> = {
  offen: 'bg-zinc-300',
  laufend: 'bg-petrol',
  erledigt: 'bg-emerald-500',
  kritisch: 'bg-red-500',
};
const STATUS_LABEL: Record<GanttStatus, string> = { offen: 'geplant', laufend: 'läuft', erledigt: 'erledigt', kritisch: 'überfällig / kritisch' };

function GanttTab(p: Props) {
  const [gruppen, setGruppen] = useState<GanttGruppe[]>(['Förderrahmen', 'Transformations-Booster', 'Vergaben', 'Ökoprofit', 'Eigene Meilensteine']);
  const [neu, setNeu] = useState({ titel: '', datum: '', budget: '' });
  const alle = useMemo(
    () =>
      buildGantt({
        plan: getAzaPlan(p.settings.azaVersion),
        usecases: p.usecases,
        vergaben: p.vergaben,
        oekoprofitCheckups: p.oekoprofitCheckups,
        zas: p.zas,
        meilensteine: p.pm.meilensteine,
        heuteISO: p.heuteISO,
      }),
    [p.settings.azaVersion, p.usecases, p.vergaben, p.oekoprofitCheckups, p.zas, p.pm.meilensteine, p.heuteISO]
  );
  const sichtbar = alle.filter((e) => gruppen.includes(e.gruppe));
  const quartale = budgetJeQuartal(sichtbar);
  const maxQ = Math.max(1, ...quartale.map((q) => q.offen + q.erledigt));
  const heute = achsenPosition(p.heuteISO);
  const kritisch = sichtbar.filter((e) => e.status === 'kritisch');
  const budgetOffen = sumEuro(sichtbar.filter((e) => e.status !== 'erledigt').map((e) => e.budget));

  const hinzufuegen = () => {
    if (!neu.titel.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(neu.datum)) return;
    p.onPmChange({
      meilensteine: [
        ...p.pm.meilensteine,
        { id: naechsteId(p.pm.meilensteine), titel: neu.titel.trim(), datum: neu.datum, budget: Math.max(0, Number(neu.budget) || 0), erledigt: false },
      ],
    });
    setNeu({ titel: '', datum: '', budget: '' });
  };
  const msAendern = (id: number, patch: { erledigt?: boolean } | null) =>
    p.onPmChange({
      meilensteine: patch === null ? p.pm.meilensteine.filter((m) => m.id !== id) : p.pm.meilensteine.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Einträge" wert={sichtbar.length} sub={`${sichtbar.filter((e) => e.meilenstein).length} Meilensteine`} />
        <Kachel label="Überfällig / kritisch" wert={kritisch.length} sub="Zeitraum abgelaufen ohne Abschluss" ton={kritisch.length ? 'kritisch' : 'gut'} />
        <Kachel label="Budget an offenen Einträgen" wert={eur(budgetOffen)} sub="Vergaben, Booster, Checkups, ZAs" />
        <Kachel label="Laufzeit vergangen" wert={`${Math.round(heute)} %`} sub="04/2025 – 03/2029" />
      </div>

      <div className="flex flex-wrap gap-2">
        {GANTT_GRUPPEN.map((g) => {
          const an = gruppen.includes(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={an}
              onClick={() => setGruppen((x) => (an ? x.filter((y) => y !== g) : [...x, g]))}
              className={`px-3 py-1 text-xs rounded-full border cursor-pointer ${an ? 'bg-zs-blau-schwarz text-white border-zs-blau-schwarz' : 'bg-white text-zinc-600 border-zinc-200'}`}
            >
              {g} ({alle.filter((e) => e.gruppe === g).length})
            </button>
          );
        })}
      </div>

      <Karte titel="Zeitachse der Laufzeit">
        <div className="overflow-x-auto -mx-5 px-5">
          <div className="min-w-[960px]">
            <div className="grid grid-cols-[280px_1fr_110px] text-[11px] text-zinc-500 border-b border-zinc-100 pb-1">
              <div>Eintrag</div>
              <div className="relative h-4">
                {AZA_JAHRE.map((j) => (
                  <span key={j.key} className="absolute tabular-nums" style={{ left: `${achsenPosition(j.von)}%` }}>
                    {j.short}
                  </span>
                ))}
              </div>
              <div className="text-right">Budget</div>
            </div>
            {sichtbar.length === 0 && <Leer>Keine Einträge in den gewählten Gruppen.</Leer>}
            {GANTT_GRUPPEN.filter((g) => gruppen.includes(g)).map((g) => {
              const zeilen = sichtbar.filter((e) => e.gruppe === g);
              if (!zeilen.length) return null;
              return (
                <div key={g}>
                  <div className="text-xs font-semibold text-zs-blau-schwarz pt-3 pb-1">{g}</div>
                  {zeilen.map((e) => {
                    const l = achsenPosition(e.von);
                    const r = achsenPosition(e.bis);
                    return (
                      <div key={e.id} className="grid grid-cols-[280px_1fr_110px] items-center py-1 group">
                        <button
                          type="button"
                          onClick={() => p.onNavigate(e.targetPage)}
                          className="text-left text-xs text-zinc-700 truncate pr-3 hover:text-petrol cursor-pointer"
                          title={`${e.titel} · ${e.detail}`}
                        >
                          {e.titel}
                        </button>
                        <div className="relative h-5">
                          {AZA_JAHRE.slice(1).map((j) => (
                            <div key={j.key} className="absolute inset-y-0 w-px bg-zinc-100" style={{ left: `${achsenPosition(j.von)}%` }} />
                          ))}
                          <div className="absolute -inset-y-1 w-px bg-zs-signal-gelb z-10" style={{ left: `${heute}%` }} />
                          {e.meilenstein ? (
                            <div
                              className={`absolute top-1/2 w-3 h-3 -translate-x-1/2 -translate-y-1/2 rotate-45 ${STATUS_FARBE[e.status]}`}
                              style={{ left: `${l}%` }}
                              title={`${datumDE(e.von)} · ${e.detail} · ${STATUS_LABEL[e.status]}`}
                            />
                          ) : (
                            <div
                              className={`absolute top-1 bottom-1 rounded ${STATUS_FARBE[e.status]}`}
                              style={{ left: `${l}%`, width: `${Math.max(0.6, r - l)}%` }}
                              title={`${datumDE(e.von)} – ${datumDE(e.bis)} · ${e.detail} · ${STATUS_LABEL[e.status]}`}
                            />
                          )}
                        </div>
                        <div className="text-right text-xs tabular-nums text-zinc-600">{e.budget ? eur(e.budget) : ''}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap gap-4 mt-4 text-xs text-zinc-600">
          {(Object.keys(STATUS_FARBE) as GanttStatus[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-sm ${STATUS_FARBE[s]}`} />
              {STATUS_LABEL[s]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-zs-signal-gelb" /> heute
          </span>
        </div>
      </Karte>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Karte titel="Budget je Quartal (Fälligkeit)">
          {quartale.length === 0 ? (
            <Leer>Keine Einträge mit Budget.</Leer>
          ) : (
            <div className="space-y-1.5">
              {quartale.map((q) => (
                <div key={q.quartal} className="grid grid-cols-[72px_1fr_100px] items-center gap-3 text-xs">
                  <span className="tabular-nums text-zinc-600">{q.quartal.replace('-', ' ')}</span>
                  <div className="h-3 rounded-full bg-zinc-100 flex overflow-hidden">
                    <div className="bg-emerald-500" style={{ width: `${(q.erledigt / maxQ) * 100}%` }} />
                    <div className="bg-petrol" style={{ width: `${(q.offen / maxQ) * 100}%` }} />
                  </div>
                  <span className="text-right tabular-nums text-zinc-700">{eur(q.offen + q.erledigt)}</span>
                </div>
              ))}
              <p className="text-xs text-zinc-500 pt-2">Grün: erledigt, Petrol: offen. Zuordnung nach Enddatum des Eintrags.</p>
            </div>
          )}
        </Karte>
        <Karte titel="Eigene Meilensteine">
          <div className="flex flex-wrap gap-2 mb-3">
            <input className={`${eingabe} flex-1 min-w-40`} placeholder="Titel, z. B. Zwischennachweis 2026" value={neu.titel} onChange={(e) => setNeu({ ...neu, titel: e.target.value })} />
            <input type="date" className={eingabe} value={neu.datum} onChange={(e) => setNeu({ ...neu, datum: e.target.value })} aria-label="Datum" />
            <input type="number" min={0} className={`${eingabe} w-28`} placeholder="Budget €" value={neu.budget} onChange={(e) => setNeu({ ...neu, budget: e.target.value })} />
            <button type="button" className={btnPrimaer} onClick={hinzufuegen} disabled={!neu.titel.trim() || !neu.datum}>
              <Plus className="w-4 h-4" /> Hinzufügen
            </button>
          </div>
          {p.pm.meilensteine.length === 0 ? (
            <p className="text-sm text-zinc-500">Noch keine eigenen Meilensteine, z. B. Nachweisfristen, Gremiensitzungen oder Batch-Starts.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {[...p.pm.meilensteine]
                .sort((a, b) => a.datum.localeCompare(b.datum))
                .map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                    <input type="checkbox" checked={m.erledigt} onChange={() => msAendern(m.id, { erledigt: !m.erledigt })} aria-label={`${m.titel} erledigt`} />
                    <span className="tabular-nums text-zinc-500 w-24">{datumDE(m.datum)}</span>
                    <span className={`flex-1 ${m.erledigt ? 'line-through text-zinc-400' : 'text-zinc-800'}`}>{m.titel}</span>
                    <span className="tabular-nums text-zinc-600">{m.budget ? eur(m.budget) : ''}</span>
                    <button type="button" onClick={() => msAendern(m.id, null)} className="text-zinc-500 hover:text-red-700 cursor-pointer" aria-label={`${m.titel} löschen`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </Karte>
      </div>
    </div>
  );
}

// ─── 7. Sachbericht ──────────────────────────────────────────────────────────

function SachberichtTab(p: Props) {
  const aktJahr = Math.min(2029, Math.max(2025, Number(p.heuteISO.slice(0, 4))));
  const [typ, setTyp] = useState<BerichtTyp>('zwischen');
  const [jahr, setJahr] = useState<number>(aktJahr);
  const [kopiert, setKopiert] = useState(false);
  const id = berichtId(typ, jahr);

  const generiert = useMemo(() => {
    const plan = getAzaPlan(p.settings.azaVersion);
    const keys = typ === 'verwendung' ? AZA_JAHRE.map((j) => j.key) : [jahrZuPlanKey(jahr)];
    const zr = typ === 'verwendung' ? { von: '2025-04-01', bis: '2029-03-31' } : AZA_JAHRE.find((j) => j.key === jahrZuPlanKey(jahr))!;
    const pers = typ === 'verwendung' ? p.personal : p.personal.filter((x) => x.foerderjahr === jahr);
    const rech = typ === 'verwendung' ? p.rechnungen : p.rechnungen.filter((x) => x.foerderjahr === jahr);
    const planPos = planJePosition(plan, keys);
    const istPos = istJePosition(pers, rech, p.mitarbeiterStamm, p.settings.vorsteuerabzugsberechtigt);
    const ampel = positionsAmpel({ plan: planPos, ist: istPos, von: zr.von, bis: zr.bis, heuteISO: p.heuteISO, schwellePct: p.pm.schwellePct });
    const abweichungen = ampel.zeilen
      .filter((z) => z.status === 'rot' || z.status === 'gelb')
      .map((z) => `Position ${z.code} (${z.bezeichnung}): Ist ${eur(z.ist)} bei Ansatz ${eur(z.plan)}${z.abweichungPct !== null ? ` (${Math.round(z.abweichungPct)} %)` : ''} – ${z.hinweis}`);
    const stellen = stellenbesetzung({ plan, personal: p.personal, stamm: p.mitarbeiterStamm, sollVzae: p.pm.sollVzae, heuteISO: p.heuteISO });
    return buildSachbericht({
      typ,
      jahr,
      heuteISO: p.heuteISO,
      fkz: PROFI_STARK_FKZ,
      usecases: p.usecases,
      partners: p.partners,
      vergaben: p.vergaben,
      oekoprofitCheckups: p.oekoprofitCheckups,
      wirkung: computeWirkung({ usecases: p.usecases, partners: p.partners, vergaben: p.vergaben, oekoprofitCheckups: p.oekoprofitCheckups, wirkung: p.wirkung }),
      plan: ampel.planGesamt,
      ist: ampel.istGesamt,
      abrufeEingegangen: sumEuro(p.mittelabrufe.map((m) => m.eingegangen || 0)),
      abweichungen,
      leerstandText: leerstandBegruendung(stellen),
    });
  }, [p, typ, jahr]);

  const abschnitte = generiert.map((a) => ({ ...a, text: p.pm.sachbericht[`${id}:${a.key}`] ?? a.text, bearbeitet: `${id}:${a.key}` in p.pm.sachbericht }));
  const titel = typ === 'verwendung' ? 'Sachbericht zum Verwendungsnachweis' : `Sachbericht zum Zwischennachweis ${jahr}`;
  const setText = (key: string, text: string) => p.onPmChange({ sachbericht: { ...p.pm.sachbericht, [`${id}:${key}`]: text } });
  const zuruecksetzen = (key: string) => {
    const n = { ...p.pm.sachbericht };
    delete n[`${id}:${key}`];
    p.onPmChange({ sachbericht: n });
  };
  const html = () => sachberichtHtml(`${titel} – FKZ ${PROFI_STARK_FKZ}`, abschnitte);
  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText([titel, '', ...abschnitte.flatMap((a) => [a.titel, a.text, ''])].join('\n'));
      setKopiert(true);
      setTimeout(() => setKopiert(false), 1800);
    } catch {
      /* Zwischenablage nicht verfügbar */
    }
  };
  const offen = abschnitte.reduce((n, a) => n + (a.text.match(/\[ergänzen\]/g)?.length ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Bericht
          <select className={eingabe} value={typ} onChange={(e) => setTyp(e.target.value as BerichtTyp)}>
            <option value="zwischen">Zwischennachweis (je Förderjahr)</option>
            <option value="verwendung">Verwendungsnachweis (gesamte Laufzeit)</option>
          </select>
        </label>
        {typ === 'zwischen' && (
          <label className="text-xs text-zinc-600 flex flex-col gap-1">
            Förderjahr
            <select className={eingabe} value={jahr} onChange={(e) => setJahr(Number(e.target.value))}>
              {AZA_JAHRE.map((j) => (
                <option key={j.key} value={Number(j.short)}>
                  {j.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex items-center gap-2 pb-1">
          {offen > 0 ? <Pill ton="warn">{offen} Stellen „[ergänzen]“</Pill> : <Pill ton="gut">vollständig</Pill>}
          <span className="text-xs text-zinc-500">{abschnitte.filter((a) => a.bearbeitet).length} Abschnitte bearbeitet</span>
        </div>
        <div className="flex gap-2 ml-auto">
          <button type="button" className={btnSekundaer} onClick={kopieren}>
            <ClipboardCopy className="w-4 h-4" /> {kopiert ? 'Kopiert' : 'Text kopieren'}
          </button>
          <button type="button" className={btnSekundaer} onClick={() => printDokument(titel, html())}>
            <Printer className="w-4 h-4" /> PDF
          </button>
          <button type="button" className={btnPrimaer} onClick={() => downloadWordDoc(`Sachbericht_${id}_${PROFI_STARK_FKZ}`, titel, html())}>
            <Download className="w-4 h-4" /> Word (.doc)
          </button>
        </div>
      </div>
      <p className="text-xs text-zinc-500">
        Die Abschnitte sind aus Use Cases (6-Felder-Schema), Ökoprofit, Partnern, Wirkung und Finanzen vorbefüllt. Änderungen werden gespeichert;
        „Neu aus Daten“ verwirft sie für den Abschnitt.
      </p>
      <div className="space-y-4">
        {abschnitte.map((a) => (
          <Karte
            key={a.key}
            titel={a.titel}
            aktion={
              a.bearbeitet ? (
                <button type="button" className="text-xs text-zinc-600 hover:text-petrol inline-flex items-center gap-1 cursor-pointer" onClick={() => zuruecksetzen(a.key)}>
                  <RotateCcw className="w-3.5 h-3.5" /> Neu aus Daten
                </button>
              ) : (
                <span className="text-xs text-zinc-500">aus Daten</span>
              )
            }
          >
            <textarea
              value={a.text}
              onChange={(e) => setText(a.key, e.target.value)}
              rows={Math.min(22, Math.max(4, a.text.split('\n').length + 1))}
              aria-label={a.titel}
              className="w-full text-sm leading-relaxed text-zinc-800 px-3 py-2 rounded-lg border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-petrol/30 font-sans"
            />
          </Karte>
        ))}
      </div>
    </div>
  );
}
