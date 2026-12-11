import { useMemo, useState, useRef } from 'react';
import { ClipboardCopy, Download, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { useRueckgaengig, wiederEinfuegen } from '../ui/Rueckgaengig';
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
  buildGantt,
  buildSachbericht,
  GANTT_GRUPPEN,
  GanttGruppe,
  GanttStatus,
  leerstandBegruendung,
  sachberichtHtml,
  stellenbesetzung,
} from '../../steuerung';
import { istJePosition, jahrZuPlanKey, planJePosition, positionsAmpel } from '../../foerderrecht';
import { computeWirkung, WirkungDaten } from '../../wirkung';
import { naechsteId, PmDaten } from '../../pmDaten';
import { datumDE, downloadWordDoc, printDokument } from '../../dokument';
import { btnPrimaer, btnSekundaer, eingabe, Kachel, Karte, Leer, PageHeader, Pill, Tabs } from '../ui/PmUi';
import { neueUid } from '../../uid';

type Tab = 'gantt' | 'sachbericht';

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
  const [tab, setTab] = useState<Tab>('gantt');
  return (
    <div className="space-y-6 page-stagger">
      <PageHeader
        titel="Projektsteuerung"
        untertitel="Alle Meilensteine der Laufzeit auf einer Zeitachse und eine vorbefüllte Vorlage für den inhaltlichen Sachbericht. Personal- und Finanzplanung liegen beim Finanzteam."
      />
      <Tabs<Tab>
        aktiv={tab}
        onChange={setTab}
        tabs={[
          { id: 'gantt', label: 'Meilensteinplan' },
          { id: 'sachbericht', label: 'Sachbericht' },
        ]}
      />
      {tab === 'gantt' && <GanttTab {...props} />}
      {tab === 'sachbericht' && <SachberichtTab {...props} />}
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
  const [gruppen, setGruppen] = useState<GanttGruppe[]>(['Transformations-Booster', 'Vergaben', 'Ökoprofit', 'Eigene Meilensteine']);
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
  const heute = achsenPosition(p.heuteISO);
  const kritisch = sichtbar.filter((e) => e.status === 'kritisch');

  const hinzufuegen = () => {
    if (!neu.titel.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(neu.datum)) return;
    p.onPmChange({
      meilensteine: [
        ...p.pm.meilensteine,
        { id: naechsteId(p.pm.meilensteine), uid: neueUid(), titel: neu.titel.trim(), datum: neu.datum, budget: Math.max(0, Number(neu.budget) || 0), erledigt: false },
      ],
    });
    setNeu({ titel: '', datum: '', budget: '' });
  };
  const pmAktuell = useRef(p.pm);
  pmAktuell.current = p.pm;
  const meldeLoeschung = useRueckgaengig();
  const msAendern = (id: number, patch: { erledigt?: boolean } | null) => {
    if (patch === null) {
      const ms = p.pm.meilensteine.find((m) => m.id === id);
      const index = p.pm.meilensteine.findIndex((m) => m.id === id);
      if (ms) meldeLoeschung(`Meilenstein „${ms.titel}“ gelöscht`, () => p.onPmChange({ meilensteine: wiederEinfuegen(pmAktuell.current.meilensteine, ms, index) }));
    }
    p.onPmChange({
      meilensteine: patch === null ? p.pm.meilensteine.filter((m) => m.id !== id) : p.pm.meilensteine.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Einträge" wert={sichtbar.length} sub={`${sichtbar.filter((e) => e.meilenstein).length} Meilensteine`} />
        <Kachel label="Überfällig / kritisch" wert={kritisch.length} sub="Zeitraum abgelaufen ohne Abschluss" ton={kritisch.length ? 'kritisch' : 'gut'} />
        <Kachel label="Offene Einträge" wert={sichtbar.filter((e) => e.status !== 'erledigt').length} sub="Vergaben, Booster, Checkups, Meilensteine" />
        <Kachel label="Laufzeit vergangen" wert={`${Math.round(heute)} %`} sub="04/2025 – 03/2029" />
      </div>

      <div className="flex flex-wrap gap-2">
        {GANTT_GRUPPEN.filter((g) => g !== 'Förderrahmen').map((g) => {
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
            <div className="grid grid-cols-[280px_1fr] text-[11px] text-zinc-500 border-b border-zinc-100 pb-1">
              <div>Eintrag</div>
              <div className="relative h-4">
                {AZA_JAHRE.map((j) => (
                  <span key={j.key} className="absolute tabular-nums" style={{ left: `${achsenPosition(j.von)}%` }}>
                    {j.short}
                  </span>
                ))}
              </div>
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
                      <div key={e.id} className="grid grid-cols-[280px_1fr] items-center py-1 group">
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

      <div className="grid grid-cols-1 gap-5">
        <Karte titel="Eigene Meilensteine">
          <div className="flex flex-wrap gap-2 mb-3">
            <input className={`${eingabe} flex-1 min-w-40`} placeholder="Titel, z. B. Zwischennachweis 2026" value={neu.titel} onChange={(e) => setNeu({ ...neu, titel: e.target.value })} />
            <input type="date" className={eingabe} value={neu.datum} onChange={(e) => setNeu({ ...neu, datum: e.target.value })} aria-label="Datum" />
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
        Die Abschnitte sind aus Use Cases (6-Felder-Schema), Ökoprofit, Partnern und Wirkung vorbefüllt; den Finanzteil ergänzt das Finanzteam. Änderungen werden gespeichert;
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
