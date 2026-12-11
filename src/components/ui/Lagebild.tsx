import type { ReactNode } from 'react';
import { AnimierteZahl } from './AnimierteZahl';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { begruessung, datumskopf, jahresmarken, projektuhr } from '../../lagebild';
import { achsenPosition, LAUFZEIT } from '../../steuerung';
import { datumDE } from '../../dokument';
import type { Meilenstein } from '../../pmDaten';

export interface Handlungspunkt {
  key: string;
  anzahl: number;
  /** Text nach der Zahl, Einzahl und Mehrzahl */
  text: [string, string];
  ton: 'kritisch' | 'warn';
  onClick: () => void;
}

/**
 * Kopf des Projektcockpits: Datum, Begrüßung, was heute Aufmerksamkeit braucht,
 * und die Projektuhr über die gesamte Laufzeit mit den Meilensteinen.
 */
export default function Lagebild({
  heuteISO,
  punkte,
  meilensteine,
  hinweis,
  aktionen,
  onMeilensteine,
}: {
  heuteISO: string;
  punkte: Handlungspunkt[];
  meilensteine: Meilenstein[];
  hinweis: string;
  aktionen?: ReactNode;
  onMeilensteine: () => void;
}) {
  const offen = punkte.filter((p) => p.anzahl > 0);
  const uhr = projektuhr(heuteISO);
  const marken = jahresmarken();
  const imZeitraum = meilensteine.filter((m) => m.datum >= LAUFZEIT.von && m.datum <= LAUFZEIT.bis);
  const naechster = [...imZeitraum].filter((m) => !m.erledigt && m.datum >= heuteISO).sort((a, b) => a.datum.localeCompare(b.datum))[0];
  const gruss = begruessung(new Date().getHours());

  const uhrText = uhr.vorBeginn
    ? 'Die Laufzeit hat noch nicht begonnen.'
    : uhr.beendet
      ? 'Die Laufzeit ist abgeschlossen.'
      : `Noch ${uhr.restText} bis zum Laufzeitende am ${datumDE(LAUFZEIT.bis)}.`;

  return (
    <section aria-labelledby="cockpit-titel" className="relative overflow-hidden rounded-2xl text-white bg-[linear-gradient(135deg,#0E5A63_0%,#0A3A42_48%,#041422_100%)] shadow-[0_18px_40px_-24px_rgba(4,20,34,0.6)]">
      <div aria-hidden="true" className="hex-textur absolute inset-0 !opacity-[0.09]" />
      <div aria-hidden="true" className="absolute -top-40 right-0 w-80 h-80 rounded-full bg-[radial-gradient(closest-side,rgba(249,255,0,0.12),transparent)]" />

      <div className="relative grid gap-x-12 gap-y-8 p-6 md:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Links: Datum, Titel, Handlungsbedarf */}
        <div className="min-w-0">
          <div className="ueberzeile text-[#9fd8cb]">{datumskopf(heuteISO)}</div>
          <h1 id="cockpit-titel" className="font-display text-[2.5rem] md:text-[3.25rem] font-medium leading-[0.95] tracking-[-0.025em] mt-3">
            Projektcockpit
          </h1>
          <p className="mt-4 text-[17px] leading-snug text-white/90 max-w-xl">
            {gruss}.{' '}
            {offen.length === 0 ? (
              <span className="text-white/75">Heute ist nichts überfällig und nichts liegengeblieben.</span>
            ) : (
              <span className="text-white/75">
                {offen.length === 1 ? 'Ein Bereich braucht' : `${offen.length} Bereiche brauchen`} heute Aufmerksamkeit:
              </span>
            )}
          </p>
          {offen.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Handlungsbedarf">
              {offen.map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    onClick={p.onClick}
                    className="group/chip inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] pl-2.5 pr-3 py-1.5 text-sm text-white/90 cursor-pointer transition hover:bg-white/[0.14] hover:border-white/30 focus-visible:outline-2 focus-visible:outline-zs-signal-gelb focus-visible:outline-offset-2"
                  >
                    <span aria-hidden="true" className={`w-2 h-2 rounded-full ${p.ton === 'kritisch' ? 'bg-[#ff8a7a] shadow-[0_0_0_3px_rgba(255,138,122,0.18)]' : 'bg-zs-signal-gelb shadow-[0_0_0_3px_rgba(249,255,0,0.15)]'}`} />
                    <span className="kennzahl text-[17px] font-semibold text-white"><AnimierteZahl wert={p.anzahl} kennung={`lagebild-${p.key}`} flaeche="dunkel" /></span>
                    <span>{p.anzahl === 1 ? p.text[0] : p.text[1]}</span>
                    <span className="sr-only">{p.ton === 'kritisch' ? '(dringend)' : '(prüfen)'}</span>
                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5 text-white/50 transition group-hover/chip:translate-x-0.5 group-hover/chip:text-white" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#9fd8cb]">
              <CircleCheck className="w-4 h-4" aria-hidden="true" /> Alles im Griff.
            </p>
          )}
        </div>

        {/* Rechts: Projektuhr */}
        <div className="min-w-0 lg:border-l lg:border-white/10 lg:pl-12 flex flex-col justify-end">
          <div className="ueberzeile text-white/80">Projektlaufzeit 04/2025 – 03/2029</div>
          <div className="flex items-baseline gap-3 mt-3">
            <span className="kennzahl text-[2.75rem] md:text-[3.5rem] font-medium text-zs-signal-gelb">{uhr.monat}</span>
            <span className="text-white/75 text-sm leading-tight">
              Projektmonat
              <br />
              von {uhr.gesamt}
            </span>
          </div>

          <div
            className="relative mt-9 mb-7"
            role="img"
            aria-label={`Projektuhr: ${Math.round(uhr.prozent)} Prozent der Laufzeit verstrichen. ${uhrText}${naechster ? ` Nächster Meilenstein: ${naechster.titel} am ${datumDE(naechster.datum)}.` : ''}`}
          >
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#2a98a3,#7cc7b3)] origin-left animate-[wachsen_1s_var(--ease-emphasized)_0.25s_backwards]"
                style={{ width: `${uhr.prozent}%` }}
              />
            </div>
            {marken.map((m) => (
              <span key={m.jahr} aria-hidden="true" className="absolute top-0 h-2 w-px bg-white/25" style={{ left: `${m.prozent}%` }}>
                <span className="absolute top-3.5 -translate-x-1/2 text-[10px] tabular-nums text-white/75">{m.jahr}</span>
              </span>
            ))}
            {imZeitraum.map((m) => (
              <span
                key={m.id}
                aria-hidden="true"
                title={`${m.titel} · ${datumDE(m.datum)}${m.erledigt ? ' · erledigt' : ''}`}
                className={`absolute top-1 w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border ${m.erledigt ? 'bg-[#7cc7b3] border-[#7cc7b3]' : 'bg-[#0A3A42] border-white'}`}
                style={{ left: `${achsenPosition(m.datum)}%` }}
              />
            ))}
            <span aria-hidden="true" className="absolute -top-2 h-6 w-0.5 rounded-full bg-zs-signal-gelb shadow-[0_0_10px_rgba(249,255,0,0.6)]" style={{ left: `${uhr.prozent}%` }}>
              <span className="absolute -top-4 -translate-x-1/2 text-[10px] font-semibold text-zs-signal-gelb">heute</span>
            </span>
          </div>

          <p className="text-[13px] text-white/75 leading-snug">{uhrText}</p>
          <button
            type="button"
            onClick={onMeilensteine}
            className="mt-1.5 self-start text-[13px] text-white/90 underline decoration-white/30 underline-offset-4 hover:decoration-zs-signal-gelb cursor-pointer text-left"
          >
            {naechster ? (
              <>
                Nächster Meilenstein: <strong className="font-semibold">{naechster.titel}</strong> · {datumDE(naechster.datum)}
              </>
            ) : (
              'Noch keine offenen Meilensteine – im Meilensteinplan anlegen'
            )}
          </button>
        </div>
      </div>

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/10 px-6 md:px-8 py-3">
        <p className="text-xs text-white/80 max-w-3xl">{hinweis}</p>
        {aktionen && <div className="flex flex-wrap gap-2 shrink-0">{aktionen}</div>}
      </div>
    </section>
  );
}
