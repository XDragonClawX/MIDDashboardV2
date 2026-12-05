import { useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, ChevronDown, FileText, Inbox, Lock, Milestone, Trophy } from 'lucide-react';
import type { OekoprofitCheckup, Rechnungsbeleg, Task, UseCase, Vergabe } from '../../types';
import type { Frist } from '../../fristen';
import { fristLage, tageBis } from '../../fristen';
import type { PmDaten } from '../../pmDaten';
import type { DisplayAchievement } from '../../gamification';
import type { Spielstand } from '../../aufgabenSpiel';
import { istEingang } from '../../aufgaben';
import { TIER_STYLE } from '../AchievementToast';
import { TIER_LABEL } from '../../utils';
import { Kachel, Karte, Leer, PageHeader } from '../ui/PmUi';
import AufgabenSpielLeiste from '../ui/AufgabenSpielLeiste';
import HexTransformationMap from '../HexTransformationMap';
import { datumDE } from '../../dokument';
import SaeulenDiagramm from '../ui/SaeulenDiagramm';
import { FRIST_SERIEN, PRIO_SERIEN, aufgabenNachFaelligkeit, fristenJeMonat } from '../../diagramme';

const REIFEGRADE = ['Idee', 'Konzept', 'Prototyp', 'Pilotbetrieb', 'Produktiv', 'Skalierung'];
const IM_VERFAHREN: Vergabe['status'][] = ['Vorbereitung', 'Veröffentlichung', 'Angebotsphase', 'Prüfung'];

/** Startseite der Light-Version: Projektarbeit statt Finanzkennzahlen. */
export default function LightCockpit({
  tasks,
  usecases,
  vergaben,
  oekoprofitCheckups,
  rechnungen,
  fristen,
  pm,
  spielstand,
  achievements,
  heuteISO,
  onNavigate,
  onOpenUseCase,
  onUpdateUseCase,
  onZiel,
}: {
  tasks: Task[];
  usecases: UseCase[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  rechnungen: Rechnungsbeleg[];
  fristen: Frist[];
  pm: PmDaten;
  spielstand: Spielstand | null;
  achievements: DisplayAchievement[] | null;
  heuteISO: string;
  onNavigate: (page: string) => void;
  onOpenUseCase: (id: number) => void;
  onUpdateUseCase: (id: number, patch: Partial<UseCase>) => void;
  onZiel: (n: number) => void;
}) {
  const offen = tasks.filter((t) => t.status !== 'erledigt');
  const eingang = tasks.filter(istEingang).length;
  const ueberfaellig = offen.filter((t) => t.dueDate && t.dueDate < heuteISO).length;
  const naechsteFristen = useMemo(
    () =>
      fristen
        .filter((f) => !f.erledigt && ['ueberfaellig', 'heute', 'woche', 'monat'].includes(fristLage(f, heuteISO)))
        .sort((a, b) => a.datum.localeCompare(b.datum))
        .slice(0, 7),
    [fristen, heuteISO]
  );
  const fristenUeber = fristen.filter((f) => !f.erledigt && fristLage(f, heuteISO) === 'ueberfaellig').length;
  const fristen7 = fristen.filter((f) => !f.erledigt && ['heute', 'woche'].includes(fristLage(f, heuteISO))).length;
  const fristenMonate = useMemo(() => fristenJeMonat(fristen, heuteISO), [fristen, heuteISO]);
  const aufgabenFaellig = useMemo(() => aufgabenNachFaelligkeit(tasks, heuteISO), [tasks, heuteISO]);
  const [trophaeenOffen, setTrophaeenOffen] = useState(false);
  const reife = REIFEGRADE.map((r) => ({ r, n: usecases.filter((u) => u.reifegrad === r).length }));
  const maxReife = Math.max(1, ...reife.map((x) => x.n));
  const imVerfahren = vergaben.filter((v) => IM_VERFAHREN.includes(v.status)).length;
  const beauftragt = vergaben.filter((v) => v.status === 'Zuschlag').length;
  const ohneZuordnung = rechnungen.filter((r) => !r.useCaseId && !r.vergabeId && !(r.bezuege && r.bezuege.length)).length;
  const nichtUebergeben = rechnungen.filter((r) => !r.uebergebenAm).length;
  const meilensteine = [...pm.meilensteine].filter((m) => !m.erledigt).sort((a, b) => a.datum.localeCompare(b.datum)).slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader titel="Projektcockpit" untertitel="Aufgaben, Fristen, Use Cases und Vergaben auf einen Blick. Finanzcontrolling, Gehälter und Mittelabrufe liegen beim Finanzteam und sind in dieser Version nicht enthalten." />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 [&>*]:min-w-0">
        <button type="button" onClick={() => onNavigate('aufgaben')} className="text-left cursor-pointer">
          <Kachel label="Offene Aufgaben" wert={offen.length} sub={`${eingang} im Eingang · ${ueberfaellig} überfällig`} ton={ueberfaellig ? 'warn' : 'neutral'} />
        </button>
        <button type="button" onClick={() => onNavigate('fristen')} className="text-left cursor-pointer">
          <Kachel label="Überfällige Fristen" wert={fristenUeber} sub={`${fristen7} in den nächsten 7 Tagen`} ton={fristenUeber ? 'kritisch' : fristen7 ? 'warn' : 'gut'} />
        </button>
        <button type="button" onClick={() => onNavigate('vergaben')} className="text-left cursor-pointer">
          <Kachel label="Laufende Vergaben" wert={imVerfahren + beauftragt} sub={`${imVerfahren} im Verfahren · ${beauftragt} beauftragt`} />
        </button>
        <button type="button" onClick={() => onNavigate('rechnungen')} className="text-left cursor-pointer">
          <Kachel label="Rechnungen abgelegt" wert={rechnungen.length} sub={`${ohneZuordnung} ohne Zuordnung · ${nichtUebergeben} nicht übergeben`} ton={ohneZuordnung ? 'warn' : 'neutral'} />
        </button>
      </div>

      {spielstand && <AufgabenSpielLeiste s={spielstand} onZiel={onZiel} />}

      <div className="grid gap-5 grid-cols-1 xl:grid-cols-[3fr_2fr] [&>*]:min-w-0">
        <Karte>
          <SaeulenDiagramm
            titel="Offene Fristen je Monat"
            untertitel="Links vom Strich: fällig und noch offen (Rückstand). Rechts: was kommt. Säule anklicken öffnet die Fristenliste."
            spalten={fristenMonate}
            serien={FRIST_SERIEN}
            einheit={['Frist', 'Fristen']}
            heuteMarke
            onSpalte={() => onNavigate('fristen')}
            leerText="Keine offenen Fristen im Zeitraum."
          />
        </Karte>
        <Karte>
          <SaeulenDiagramm
            titel="Offene Aufgaben nach Fälligkeit"
            untertitel="Gestapelt nach Priorität. Säule anklicken öffnet die Aufgaben."
            spalten={aufgabenFaellig}
            serien={PRIO_SERIEN}
            einheit={['Aufgabe', 'Aufgaben']}
            onSpalte={() => onNavigate('aufgaben')}
            leerText="Keine offenen Aufgaben."
          />
        </Karte>
      </div>

      <div className="grid gap-5 grid-cols-1 xl:grid-cols-2 [&>*]:min-w-0">
        <Karte
          titel={
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-petrol" /> Nächste Fristen
            </span>
          }
          aktion={
            <button type="button" onClick={() => onNavigate('fristen')} className="text-xs text-petrol-dark font-medium inline-flex items-center gap-1 cursor-pointer hover:underline">
              Alle Fristen <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          {naechsteFristen.length === 0 ? (
            <Leer>Keine Fristen in den nächsten 30 Tagen.</Leer>
          ) : (
            <ul className="divide-y divide-zinc-100 -my-2">
              {naechsteFristen.map((f) => {
                const lage = fristLage(f, heuteISO);
                return (
                  <li key={f.id}>
                    <button type="button" onClick={() => onNavigate(f.targetPage)} className="w-full text-left py-2 flex items-center gap-3 cursor-pointer hover:bg-zinc-50 rounded-md px-1">
                      <span className={`text-xs tabular-nums w-20 shrink-0 ${lage === 'ueberfaellig' ? 'text-red-700 font-semibold' : lage === 'heute' ? 'text-amber-800 font-semibold' : 'text-zinc-600'}`}>
                        {lage === 'ueberfaellig' ? `vor ${-tageBis(f.datum, heuteISO)} T.` : lage === 'heute' ? 'heute' : datumDE(f.datum)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-zinc-800 truncate">{f.titel}</span>
                        <span className="block text-xs text-zinc-500 truncate">{f.kategorie}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Karte>

        <Karte
          titel="Use Cases nach Reifegrad"
          aktion={
            <button type="button" onClick={() => onNavigate('usecase')} className="text-xs text-petrol-dark font-medium inline-flex items-center gap-1 cursor-pointer hover:underline">
              Zu den Use Cases <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          <ul className="space-y-2">
            {reife.map(({ r, n }) => (
              <li key={r} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm">
                <span className="text-zinc-700">{r}</span>
                <span className="h-2.5 rounded-full bg-zinc-100 overflow-hidden">
                  <span className="block h-full rounded-full bg-petrol" style={{ width: `${(n / maxReife) * 100}%` }} />
                </span>
                <span className="tabular-nums text-right text-zinc-700">{n}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-500 mt-3">{usecases.length} Use Cases insgesamt.</p>
        </Karte>

        <Karte
          titel={
            <span className="inline-flex items-center gap-1.5">
              <Milestone className="w-4 h-4 text-petrol" /> Nächste Meilensteine
            </span>
          }
          aktion={
            <button type="button" onClick={() => onNavigate('steuerung')} className="text-xs text-petrol-dark font-medium inline-flex items-center gap-1 cursor-pointer hover:underline">
              Meilensteinplan <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          {meilensteine.length === 0 ? (
            <Leer>Noch keine offenen Meilensteine. In der Projektsteuerung anlegen.</Leer>
          ) : (
            <ul className="space-y-2">
              {meilensteine.map((m) => (
                <li key={m.id} className="flex items-center gap-3 text-sm">
                  <span className={`text-xs tabular-nums w-20 shrink-0 ${m.datum < heuteISO ? 'text-red-700 font-semibold' : 'text-zinc-600'}`}>{datumDE(m.datum)}</span>
                  <span className="text-zinc-800">{m.titel}</span>
                </li>
              ))}
            </ul>
          )}
        </Karte>

        <Karte
          titel={
            <span className="inline-flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-petrol" /> Rechnungsablage
            </span>
          }
          aktion={
            <button type="button" onClick={() => onNavigate('rechnungen')} className="text-xs text-petrol-dark font-medium inline-flex items-center gap-1 cursor-pointer hover:underline">
              Rechnung ablegen <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          {rechnungen.length === 0 ? (
            <Leer>Noch keine Rechnungen abgelegt.</Leer>
          ) : (
            <ul className="space-y-2">
              {[...rechnungen]
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
                .slice(0, 5)
                .map((r) => (
                  <li key={r.id} className="flex items-center gap-3 text-sm">
                    <span className="text-xs tabular-nums w-20 shrink-0 text-zinc-600">{datumDE(r.rechnungsdatum)}</span>
                    <span className="flex-1 min-w-0 truncate text-zinc-800">{r.rechnungssteller}</span>
                    {r.uebergebenAm ? <span className="text-xs text-emerald-700">übergeben</span> : <span className="text-xs text-amber-800 inline-flex items-center gap-1"><Inbox className="w-3 h-3" /> offen</span>}
                  </li>
                ))}
            </ul>
          )}
        </Karte>
      </div>

      <HexTransformationMap
        usecases={usecases}
        vergaben={vergaben}
        oekoprofitCheckups={oekoprofitCheckups}
        setSelectedUseCaseId={(id) => id !== null && onOpenUseCase(id)}
        onSelectUseCase={onOpenUseCase}
        onUpdateUseCase={onUpdateUseCase}
      />

      {achievements && (
        <section className="bg-white rounded-xl border border-zinc-200">
          <button
            type="button"
            onClick={() => setTrophaeenOffen((o) => !o)}
            aria-expanded={trophaeenOffen}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer hover:bg-zinc-50/60 rounded-xl"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zs-blau-schwarz">
              <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" /> Trophäenschrank
            </span>
            <span className="inline-flex items-center gap-3">
              <span className="text-xs text-zinc-600 tabular-nums">
                {achievements.filter((a) => a.unlocked).length} / {achievements.length} freigeschaltet
              </span>
              <span className="hidden sm:block w-28 h-1.5 rounded-full bg-zinc-100 overflow-hidden" aria-hidden="true">
                <span className="block h-full bg-amber-500 rounded-full" style={{ width: `${(achievements.filter((a) => a.unlocked).length / Math.max(1, achievements.length)) * 100}%` }} />
              </span>
              <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform ${trophaeenOffen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </span>
          </button>
          {trophaeenOffen && (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 px-5 pb-5 pt-1 border-t border-zinc-100">
            {achievements.map((a) => {
              const verdeckt = a.hidden && !a.unlocked;
              const stil = a.tier ? TIER_STYLE[a.tier] : null;
              return (
                <li key={a.id} className={`rounded-lg border p-3 ${a.unlocked ? stil?.ring ?? 'border-emerald-300' : 'border-zinc-200 bg-zinc-50/60'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${a.unlocked ? 'text-zs-blau-schwarz' : 'text-zinc-600'}`}>{verdeckt ? 'Verstecktes Abzeichen' : a.title}</span>
                    {a.tier ? (
                      <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${stil?.badge}`}>{TIER_LABEL[a.tier]}</span>
                    ) : !a.unlocked ? (
                      <Lock className="w-3.5 h-3.5 text-zinc-400" aria-label="noch gesperrt" />
                    ) : null}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">{a.category}</div>
                  <p className="text-xs text-zinc-700 mt-1.5">{verdeckt ? 'Wird bei Freischaltung sichtbar.' : a.description}</p>
                  {!verdeckt && <p className="text-xs text-zinc-600 mt-1 tabular-nums">{a.progressLabel}</p>}
                </li>
              );
            })}
          </ul>
          )}
        </section>
      )}
    </div>
  );
}
