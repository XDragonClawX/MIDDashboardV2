import { useEffect, useMemo, useState, type InputHTMLAttributes, useRef } from 'react';
import { Check, ChevronDown, ChevronRight, ListPlus, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useRueckgaengig, wiederEinfuegen } from '../ui/Rueckgaengig';
import type { OekoprofitCheckup, Partner, PartnerMatch, Task, UseCase } from '../../types';
import {
  checkupFortschritt,
  empfehlungenAlsAufgaben,
  kontaktStatus,
  matchVorschlaege,
  PIPELINE_STUFEN,
  pipelineTrichter,
} from '../../netzwerk';
import { Kontakt, KONTAKT_ARTEN, KontaktArt, naechsteId, PmDaten } from '../../pmDaten';
import { datumDE } from '../../dokument';
import AufgabenKasten from '../ui/AufgabenKasten';
import { btnPrimaer, btnSekundaer, eingabe, Kachel, Karte, Leer, PageHeader, Pill, Tabs } from '../ui/PmUi';

type Tab = 'pipeline' | 'matching' | 'kontakte';

interface Props {
  partners: Partner[];
  usecases: UseCase[];
  matches: PartnerMatch[];
  oekoprofitCheckups: OekoprofitCheckup[];
  onAddOekoprofit: (item: Omit<OekoprofitCheckup, 'id'>) => void;
  onUpdateOekoprofit: (id: number, patch: Partial<OekoprofitCheckup>) => void;
  onAddTask: (task: Omit<Task, 'id' | 'createdAt'>) => void;
  tasks: Task[];
  onUpdateTask: (id: number, patch: Partial<Task>) => void;
  onOpenAufgaben?: () => void;
  onToggleMatch: (industryId: number, providerId: number, type: string) => void;
  pm: PmDaten;
  onPmChange: (patch: Partial<PmDaten>) => void;
  heuteISO: string;
}

export default function NetzwerkPage(props: Props) {
  const [tab, setTab] = useState<Tab>('pipeline');
  const ungepflegt = useMemo(
    () => kontaktStatus({ partners: props.partners, kontakte: props.pm.kontakte, heuteISO: props.heuteISO }).filter((s) => s.ungepflegt).length,
    [props.partners, props.pm.kontakte, props.heuteISO]
  );
  return (
    <div className="space-y-6 page-stagger">
      <PageHeader
        titel="Startups & Netzwerk"
        untertitel="Vom Ökoprofit-Checkup über den Pitch bis zur Kooperation mit einem regionalen KMU; passende Paare aus der Partnerdatenbank und die Pflege aller Kontakte."
      />
      <Tabs<Tab>
        aktiv={tab}
        onChange={setTab}
        tabs={[
          { id: 'pipeline', label: 'Kohorten & Pitch-Pipeline' },
          { id: 'matching', label: 'Matching' },
          { id: 'kontakte', label: 'Kontakthistorie', badge: ungepflegt },
        ]}
      />
      {tab === 'pipeline' && <PipelineTab {...props} />}
      {tab === 'matching' && <MatchingTab {...props} />}
      {tab === 'kontakte' && <KontakteTab {...props} />}
    </div>
  );
}

/** Textfeld, das erst beim Verlassen speichert: ein Audit-Eintrag je Änderung statt je Tastendruck. */
function BlurInput({ wert, onCommit, ...rest }: { wert: string; onCommit: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(wert);
  useEffect(() => setV(wert), [wert]);
  return (
    <input
      {...rest}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== wert && onCommit(v)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

// ─── 8. Kohorten & Pitch-Pipeline ────────────────────────────────────────────

const NEUER_CHECKUP = (startupName: string, branche: string): Omit<OekoprofitCheckup, 'id'> => ({
  startupName,
  berater: '',
  branche,
  verguetungBrutto: 5000,
  protokoll1Abgegeben: false,
  protokoll2Abgegeben: false,
  abschlussReportingAbgegeben: false,
  abschlag1Freigegeben: false,
  abschlag2Freigegeben: false,
  schlusszahlungFreigegeben: false,
  status: 'Geplant',
});

function PipelineTab(p: Props) {
  const [offen, setOffen] = useState<number | null>(null);
  const [neuStartup, setNeuStartup] = useState('');
  const fortschritt = useMemo(
    () => checkupFortschritt({ checkups: p.oekoprofitCheckups, partners: p.partners, usecases: p.usecases, matches: p.matches }),
    [p.oekoprofitCheckups, p.partners, p.usecases, p.matches]
  );
  const trichter = pipelineTrichter({ fortschritt, partners: p.partners });
  const max = Math.max(1, ...trichter.map((t) => t.anzahl));
  const kohorten = [...new Set(fortschritt.map((f) => f.kohorte))].sort();
  const industrie = p.partners.filter((x) => x.typ === 'Industrieunternehmen');
  const startups = p.partners.filter(
    (x) => x.typ === 'Startup / Lösungspartner' && !p.oekoprofitCheckups.some((c) => c.startupName.toLowerCase() === x.name.toLowerCase())
  );

  const anlegen = () => {
    const s = p.partners.find((x) => String(x.id) === neuStartup);
    if (!s) return;
    p.onAddOekoprofit(NEUER_CHECKUP(s.name, s.branche));
    setNeuStartup('');
  };
  const empfehlungSetzen = (c: OekoprofitCheckup, i: number, text: string) => {
    const e = [...(c.empfehlungen || ['', '', ''])];
    while (e.length < 3) e.push('');
    e[i] = text;
    p.onUpdateOekoprofit(c.id, { empfehlungen: e });
  };
  const aufgabenAnlegen = (c: OekoprofitCheckup) => {
    empfehlungenAlsAufgaben(c, p.heuteISO).forEach((t) => p.onAddTask(t));
    p.onUpdateOekoprofit(c.id, { empfehlungenUebernommen: true });
  };

  return (
    <div className="space-y-5">
      <Karte titel="Trichter: vom Startup zum Use Case">
        <div className="space-y-2">
          {trichter.map((t, i) => {
            const vorher = i > 0 ? trichter[i - 1].anzahl : 0;
            const quote = i > 0 && vorher > 0 ? Math.round((t.anzahl / vorher) * 100) : null;
            return (
              <div key={t.key} className="grid grid-cols-[180px_1fr_90px] items-center gap-3 text-sm">
                <span className="text-zinc-700">{t.label}</span>
                <div className="h-7 rounded-md bg-zinc-100 overflow-hidden">
                  {t.anzahl > 0 && (
                  <div
                    className="h-full rounded-md bg-petrol flex items-center justify-end pr-2 text-xs font-semibold text-white tabular-nums transition-all"
                    style={{ width: `${Math.max(6, (t.anzahl / max) * 100)}%`, opacity: 1 - i * 0.1 }}
                  >
                    {t.anzahl}
                  </div>
                  )}
                </div>
                <span className="text-xs text-zinc-500 tabular-nums text-right">{quote === null ? '' : `${quote} % weiter`}</span>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-zinc-500 mt-3">
          Kooperation zählt, wenn sie hier eingetragen ist oder in der Partnerdatenbank ein Match besteht; Use Case zählt, wenn das Startup als Lösungspartner
          eines Use Cases geführt ist.
        </p>
      </Karte>

      <Karte
        titel={`Checkups nach Kohorte (${fortschritt.length})`}
        aktion={
          <div className="flex gap-2">
            <select className={eingabe} value={neuStartup} onChange={(e) => setNeuStartup(e.target.value)} aria-label="Startup für neuen Checkup">
              <option value="">Startup aus Partnerdatenbank …</option>
              {startups.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button type="button" className={btnPrimaer} onClick={anlegen} disabled={!neuStartup}>
              <Plus className="w-4 h-4" /> Checkup anlegen
            </button>
          </div>
        }
      >
        {fortschritt.length === 0 ? (
          <Leer>Noch keine Ökoprofit-Checkups. Lege oben einen für ein Startup aus der Partnerdatenbank an; Termine und Abschläge pflegst du unter Vergaben.</Leer>
        ) : (
          kohorten.map((k) => (
            <div key={k} className="mb-4 last:mb-0">
              <div className="text-xs font-semibold text-zs-blau-schwarz mb-2">Kohorte {k.replace('-', ' ')}</div>
              <ul className="divide-y divide-zinc-100 border border-zinc-100 rounded-lg">
                {fortschritt
                  .filter((f) => f.kohorte === k)
                  .map((f) => {
                    const c = f.checkup;
                    const auf = offen === c.id;
                    const stufeIdx = PIPELINE_STUFEN.findIndex((s) => s.key === f.stufe);
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setOffen(auf ? null : c.id)}
                          aria-expanded={auf}
                          className="w-full flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer hover:bg-zinc-50"
                        >
                          {auf ? <ChevronDown className="w-4 h-4 text-zinc-500" /> : <ChevronRight className="w-4 h-4 text-zinc-500" />}
                          <span className="font-medium text-sm text-zinc-800 flex-1">{c.startupName}</span>
                          <span className="hidden md:flex gap-1" aria-label={`Stufe: ${PIPELINE_STUFEN[stufeIdx].label}`}>
                            {PIPELINE_STUFEN.slice(1).map((s) => (
                              <span key={s.key} title={s.label} className={`w-6 h-1.5 rounded-full ${f.erreicht[s.key] ? 'bg-petrol' : 'bg-zinc-200'}`} />
                            ))}
                          </span>
                          <Pill ton={f.stufe === 'usecase' ? 'gut' : f.stufe === 'netzwerk' ? 'neutral' : 'warn'}>{PIPELINE_STUFEN[stufeIdx].label}</Pill>
                        </button>
                        {auf && (
                          <div className="px-10 pb-4 pt-1 grid grid-cols-1 lg:grid-cols-2 gap-4 text-sm">
                            <div className="space-y-2">
                              <div className="text-xs text-zinc-500">
                                Checkup: {c.status}
                                {c.termin1Datum ? ` · Termin 1 am ${datumDE(c.termin1Datum)}` : ''}
                                {c.berater ? ` · ${c.berater}` : ''}
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <label className="text-xs text-zinc-600 flex flex-col gap-1">
                                  Pitch-Event
                                  <BlurInput
                                    className={eingabe}
                                    wert={c.pitchEvent || ''}
                                    placeholder="z. B. DN POWER UP"
                                    onCommit={(v) => p.onUpdateOekoprofit(c.id, { pitchEvent: v.trim() })}
                                  />
                                </label>
                                <label className="text-xs text-zinc-600 flex flex-col gap-1">
                                  Pitch am
                                  <input type="date" className={eingabe} value={c.pitchDatum || ''} onChange={(e) => p.onUpdateOekoprofit(c.id, { pitchDatum: e.target.value })} />
                                </label>
                              </div>
                              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                                Kooperation mit regionalem KMU
                                <select
                                  className={eingabe}
                                  value={c.kooperationPartnerId ?? ''}
                                  onChange={(e) => p.onUpdateOekoprofit(c.id, { kooperationPartnerId: e.target.value ? Number(e.target.value) : null })}
                                >
                                  <option value="">{f.kooperation && !c.kooperationPartnerId ? `aus Match: ${f.kooperation.name}` : '– keine –'}</option>
                                  {industrie.map((x) => (
                                    <option key={x.id} value={x.id}>
                                      {x.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                                Daraus entstandener Use Case
                                <select
                                  className={eingabe}
                                  value={c.useCaseId ?? ''}
                                  onChange={(e) => p.onUpdateOekoprofit(c.id, { useCaseId: e.target.value ? Number(e.target.value) : null })}
                                >
                                  <option value="">{f.useCase && !c.useCaseId ? `erkannt: ${f.useCase.titel}` : '– keiner –'}</option>
                                  {p.usecases.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.titel}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <div className="space-y-2">
                              <div className="text-xs text-zinc-600">Handlungsempfehlungen aus dem Abschluss-Reporting</div>
                              {[0, 1, 2].map((i) => (
                                <BlurInput
                                  key={i}
                                  className={`${eingabe} w-full`}
                                  placeholder={`Empfehlung ${i + 1}`}
                                  wert={c.empfehlungen?.[i] || ''}
                                  onCommit={(v) => empfehlungSetzen(c, i, v)}
                                  aria-label={`Empfehlung ${i + 1}`}
                                />
                              ))}
                              <button
                                type="button"
                                className={btnSekundaer}
                                disabled={!c.empfehlungen?.some((e) => e.trim()) || c.empfehlungenUebernommen}
                                onClick={() => aufgabenAnlegen(c)}
                              >
                                {c.empfehlungenUebernommen ? <Check className="w-4 h-4" /> : <ListPlus className="w-4 h-4" />}
                                {c.empfehlungenUebernommen ? 'Als Aufgaben angelegt' : 'Als Aufgaben übernehmen'}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))
        )}
      </Karte>
    </div>
  );
}

// ─── 9. Matching ─────────────────────────────────────────────────────────────

function MatchingTab(p: Props) {
  const [min, setMin] = useState(40);
  const [gemerkt, setGemerkt] = useState<Set<string>>(new Set());
  const vorschlaege = useMemo(
    () => matchVorschlaege({ partners: p.partners, usecases: p.usecases, matches: p.matches, minScore: min }),
    [p.partners, p.usecases, p.matches, min]
  );
  const merken = (iid: number, sid: number) => {
    p.onToggleMatch(iid, sid, 'POTENTIAL');
    setGemerkt((s) => new Set(s).add(`${iid}-${sid}`));
  };
  const nachIndustrie = [...new Set(vorschlaege.map((v) => v.industrie.id))].map((id) => vorschlaege.filter((v) => v.industrie.id === id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-xs text-zinc-600 flex flex-col gap-1">
          Mindestpunktzahl
          <select className={eingabe} value={min} onChange={(e) => setMin(Number(e.target.value))}>
            {[25, 40, 50, 60, 70].map((v) => (
              <option key={v} value={v}>
                ab {v} von 100
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-zinc-500 max-w-2xl pb-1">
          Regelbasiert, ohne KI-Dienst: gleiche Branche 40, benachbarte Branche 20, je gemeinsames Stichwort aus Technologie, Beschreibung und
          Problemstellungen 10 (max. 40), Bewertung ab 4 Sternen 10, Sitz in der Region 10. Bereits verknüpfte Paare werden ausgelassen.
        </p>
      </div>
      {nachIndustrie.length === 0 ? (
        <Leer>Keine Vorschläge über der Mindestpunktzahl.</Leer>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {nachIndustrie.map((gruppe) => (
            <Karte key={gruppe[0].industrie.id} titel={`${gruppe[0].industrie.name} · ${gruppe[0].industrie.branche}`}>
              <ul className="space-y-3">
                {gruppe.map((v) => {
                  const key = `${v.industrie.id}-${v.startup.id}`;
                  const ok = gemerkt.has(key);
                  return (
                    <li key={key} className="flex items-start gap-3">
                      <span
                        className={`w-11 h-11 shrink-0 rounded-lg inline-flex items-center justify-center text-sm font-semibold tabular-nums ${
                          v.score >= 70 ? 'bg-petrol text-white' : v.score >= 50 ? 'bg-emerald-100 text-emerald-900' : 'bg-zinc-100 text-zinc-700'
                        }`}
                        aria-label={`Punktzahl ${v.score}`}
                      >
                        {v.score}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-zinc-800">
                          {v.startup.name} <span className="text-xs font-normal text-zinc-500">· {v.startup.branche}</span>
                        </div>
                        <div className="text-xs text-zinc-600">{v.gruende.join(' · ')}</div>
                        {v.gemeinsameStichworte.length > 0 && (
                          <div className="text-xs text-zinc-500 mt-0.5 truncate" title={v.startup.tech}>
                            Technologie: {v.startup.tech}
                          </div>
                        )}
                      </div>
                      <button type="button" className={btnSekundaer} disabled={ok} onClick={() => merken(v.industrie.id, v.startup.id)}>
                        {ok ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                        {ok ? 'Gemerkt' : 'Als Potenzial'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Karte>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 10. Kontakthistorie ─────────────────────────────────────────────────────

function KontakteTab(p: Props) {
  const [nurUngepflegt, setNurUngepflegt] = useState(false);
  const [suche, setSuche] = useState('');
  const [auswahl, setAuswahl] = useState<number | null>(null);
  const leer = { datum: p.heuteISO, art: 'Termin' as KontaktArt, notiz: '', naechsterSchritt: '', faelligAm: '' };
  const [neu, setNeu] = useState(leer);
  const status = useMemo(
    () => kontaktStatus({ partners: p.partners, kontakte: p.pm.kontakte, heuteISO: p.heuteISO }),
    [p.partners, p.pm.kontakte, p.heuteISO]
  );
  const q = suche.trim().toLowerCase();
  const liste = status.filter((s) => (!nurUngepflegt || s.ungepflegt) && (!q || `${s.partner.name} ${s.partner.ap ?? ''} ${s.partner.branche}`.toLowerCase().includes(q)));
  const sel = status.find((s) => s.partner.id === auswahl) ?? liste[0] ?? null;
  const verlauf = sel ? p.pm.kontakte.filter((k) => k.partnerId === sel.partner.id).sort((a, b) => b.datum.localeCompare(a.datum)) : [];
  const faellig = p.pm.kontakte.filter((k) => !k.erledigt && k.faelligAm && k.faelligAm <= p.heuteISO && k.naechsterSchritt.trim());

  const speichern = () => {
    if (!sel || !/^\d{4}-\d{2}-\d{2}$/.test(neu.datum)) return;
    const k: Kontakt = {
      id: naechsteId(p.pm.kontakte),
      partnerId: sel.partner.id,
      datum: neu.datum,
      art: neu.art,
      notiz: neu.notiz.trim(),
      naechsterSchritt: neu.naechsterSchritt.trim(),
      faelligAm: neu.faelligAm || undefined,
    };
    p.onPmChange({ kontakte: [...p.pm.kontakte, k] });
    setNeu(leer);
  };
  const pmAktuell = useRef(p.pm);
  pmAktuell.current = p.pm;
  const meldeLoeschung = useRueckgaengig();
  const aendern = (id: number, patch: Partial<Kontakt> | null) => {
    if (patch === null) {
      const k = p.pm.kontakte.find((x) => x.id === id);
      const index = p.pm.kontakte.findIndex((x) => x.id === id);
      if (k) meldeLoeschung("Kontakteintrag gelöscht", () => p.onPmChange({ kontakte: wiederEinfuegen(pmAktuell.current.kontakte, k, index) }));
    }
    p.onPmChange({ kontakte: patch === null ? p.pm.kontakte.filter((k) => k.id !== id) : p.pm.kontakte.map((k) => (k.id === id ? { ...k, ...patch } : k)) });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Aktive Partner" wert={status.length} sub="ohne abgelehnte und abgeschlossene" />
        <Kachel label="Ungepflegt (> 60 Tage)" wert={status.filter((s) => s.ungepflegt).length} sub="oder noch nie kontaktiert" ton={status.some((s) => s.ungepflegt) ? 'warn' : 'gut'} />
        <Kachel label="Kontakte erfasst" wert={p.pm.kontakte.length} sub={`${p.pm.kontakte.filter((k) => k.datum.slice(0, 7) === p.heuteISO.slice(0, 7)).length} in diesem Monat`} />
        <Kachel label="Nächste Schritte fällig" wert={faellig.length} sub="erscheinen auch unter Fristen" ton={faellig.length ? 'kritisch' : 'gut'} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-5 items-start">
        <Karte
          titel="Partner nach letztem Kontakt"
          aktion={
            <label className="text-xs text-zinc-600 inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={nurUngepflegt} onChange={(e) => setNurUngepflegt(e.target.checked)} /> nur ungepflegte
            </label>
          }
        >
          <input className={`${eingabe} w-full mb-3`} placeholder="Partner, Ansprechperson, Branche" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Partner suchen" />
          <ul className="max-h-[560px] overflow-y-auto -mx-2">
            {liste.map((s) => (
              <li key={s.partner.id}>
                <button
                  type="button"
                  onClick={() => setAuswahl(s.partner.id)}
                  className={`w-full text-left px-2 py-2 rounded-lg flex items-center gap-3 cursor-pointer ${sel?.partner.id === s.partner.id ? 'bg-zinc-100' : 'hover:bg-zinc-50'}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${s.ungepflegt ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-zinc-800 truncate">{s.partner.name}</span>
                    <span className="block text-xs text-zinc-500 truncate">
                      {s.partner.typ} · {s.naechsterSchritt ? `nächster Schritt: ${s.naechsterSchritt.naechsterSchritt}` : 'kein offener Schritt'}
                    </span>
                  </span>
                  <span className={`text-xs tabular-nums whitespace-nowrap ${s.ungepflegt ? 'text-amber-800 font-medium' : 'text-zinc-500'}`}>
                    {s.tageSeit === null ? 'nie' : `vor ${s.tageSeit} T.`}
                  </span>
                </button>
              </li>
            ))}
            {liste.length === 0 && <Leer>Keine Partner gefunden.</Leer>}
          </ul>
        </Karte>

        {sel ? (
          <Karte titel={`${sel.partner.name}${sel.partner.ap ? ` · ${sel.partner.ap}` : ''}`}>
            <div className="grid grid-cols-1 md:grid-cols-[140px_150px_1fr] gap-2 mb-2">
              <input type="date" className={eingabe} value={neu.datum} onChange={(e) => setNeu({ ...neu, datum: e.target.value })} aria-label="Datum des Kontakts" />
              <select className={eingabe} value={neu.art} onChange={(e) => setNeu({ ...neu, art: e.target.value as KontaktArt })} aria-label="Art des Kontakts">
                {KONTAKT_ARTEN.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <input className={eingabe} placeholder="Notiz / Ergebnis" value={neu.notiz} onChange={(e) => setNeu({ ...neu, notiz: e.target.value })} aria-label="Notiz" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_150px_auto] gap-2 mb-5">
              <input className={eingabe} placeholder="Nächster Schritt (optional)" value={neu.naechsterSchritt} onChange={(e) => setNeu({ ...neu, naechsterSchritt: e.target.value })} aria-label="Nächster Schritt" />
              <input type="date" className={eingabe} value={neu.faelligAm} onChange={(e) => setNeu({ ...neu, faelligAm: e.target.value })} aria-label="Fällig am" />
              <button type="button" className={btnPrimaer} onClick={speichern} disabled={!neu.notiz.trim() && !neu.naechsterSchritt.trim()}>
                <Plus className="w-4 h-4" /> Kontakt erfassen
              </button>
            </div>
            {verlauf.length === 0 ? (
              <Leer>
                Noch kein Kontakt erfasst{sel.partner.datum ? ` (in der Partnerdatenbank seit ${datumDE(sel.partner.datum)})` : ''}.
              </Leer>
            ) : (
              <ol className="relative border-l border-zinc-200 ml-2 space-y-4">
                {verlauf.map((k) => (
                  <li key={k.id} className="pl-4 relative">
                    <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-petrol" />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="tabular-nums">{datumDE(k.datum)}</span>
                      <Pill ton="neutral">{k.art}</Pill>
                      <button type="button" onClick={() => aendern(k.id, null)} className="ml-auto text-zinc-500 hover:text-red-700 cursor-pointer" aria-label="Kontakt löschen">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {k.notiz && <p className="text-sm text-zinc-800 mt-1">{k.notiz}</p>}
                    {k.naechsterSchritt && (
                      <label className="mt-1 flex items-center gap-2 text-sm cursor-pointer">
                        <input type="checkbox" checked={!!k.erledigt} onChange={() => aendern(k.id, { erledigt: !k.erledigt })} />
                        <span className={k.erledigt ? 'line-through text-zinc-400' : 'text-zinc-700'}>
                          {k.naechsterSchritt}
                          {k.faelligAm && (
                            <span className={`ml-2 text-xs ${!k.erledigt && k.faelligAm <= p.heuteISO ? 'text-red-700 font-medium' : 'text-zinc-500'}`}>
                              bis {datumDE(k.faelligAm)}
                            </span>
                          )}
                        </span>
                      </label>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-5">
              <AufgabenKasten
                titel={`Aufgaben zu ${sel.partner.name}`}
                bezug={{ typ: 'partner', id: sel.partner.id }}
                tasks={p.tasks}
                onAddTask={p.onAddTask}
                onUpdateTask={p.onUpdateTask}
                onOpenAlle={p.onOpenAufgaben}
                heuteISO={p.heuteISO}
              />
            </div>
          </Karte>
        ) : (
          <Leer>Partner links auswählen.</Leer>
        )}
      </div>
    </div>
  );
}
