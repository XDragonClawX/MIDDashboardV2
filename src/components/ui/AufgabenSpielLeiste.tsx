import { Flame, Target, Trophy } from 'lucide-react';
import type { Spielstand } from '../../aufgabenSpiel';

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Tagesziel-Ring, Serie und Level der Aufgabenliste (nur in der Projekt-Steuerungsansicht). */
export default function AufgabenSpielLeiste({ s, onZiel }: { s: Spielstand; onZiel: (n: number) => void }) {
  const r = 22;
  const umfang = 2 * Math.PI * r;
  const anteil = Math.min(1, s.heute / s.ziel);
  const fehlt = Math.max(0, s.ziel - s.heute);
  return (
    <section aria-label="Fortschritt" className="grid gap-px rounded-xl border border-zinc-200 bg-zinc-200 overflow-hidden md:grid-cols-3 flaeche">
      {/* Tagesziel */}
      <div className="bg-white p-4 flex items-center gap-4">
        <div className="relative w-14 h-14 shrink-0">
          <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90" aria-hidden>
            <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-zinc-100" />
            <circle
              cx="28"
              cy="28"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={umfang}
              strokeDashoffset={umfang * (1 - anteil)}
              className={`${s.zielErreicht ? 'text-emerald-500' : 'text-petrol'} transition-[stroke-dashoffset] duration-700 ease-out`}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums text-zs-blau-schwarz">
            {s.heute}/{s.ziel}
          </span>
        </div>
        <div className="min-w-0">
          <div className="text-xs font-medium text-zinc-600 inline-flex items-center gap-1">
            <Target className="w-3.5 h-3.5" /> Tagesziel
          </div>
          <div className="text-sm font-semibold text-zs-blau-schwarz mt-0.5">
            {s.zielErreicht ? 'Geschafft – stark!' : `Noch ${fehlt} ${fehlt === 1 ? 'Aufgabe' : 'Aufgaben'}`}
          </div>
          <label className="text-xs text-zinc-600 inline-flex items-center gap-1 mt-1">
            Ziel
            <select className="h-6 px-1 rounded border border-zinc-200 bg-white text-xs cursor-pointer" value={s.ziel} onChange={(e) => onZiel(Number(e.target.value))} aria-label="Tagesziel einstellen">
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            pro Werktag
          </label>
        </div>
      </div>

      {/* Serie */}
      <div className="bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-zinc-600 inline-flex items-center gap-1">
              <Flame className={`w-3.5 h-3.5 ${s.serie.current > 0 ? 'text-orange-500' : ''}`} /> Serie
            </div>
            <div className="text-sm font-semibold text-zs-blau-schwarz mt-0.5 tabular-nums">
              {s.serie.current} {s.serie.current === 1 ? 'Werktag' : 'Werktage'} in Folge
            </div>
            <div className="text-xs text-zinc-600 mt-0.5">
              Rekord {s.serie.best} · {s.serie.jokerUsed ? 'Joker verbraucht' : 'Joker frei'}
            </div>
          </div>
        </div>
        <ol className="flex items-end gap-1 mt-2" aria-label="Die letzten 10 Werktage">
          {s.verlauf.map((t) => {
            const d = new Date(t.datum + 'T12:00:00');
            const h = Math.min(1, t.anzahl / s.ziel);
            return (
              <li key={t.datum} className="flex flex-col items-center gap-0.5 flex-1" title={`${d.toLocaleDateString('de-DE')}: ${t.anzahl} erledigt`}>
                <span className="w-full h-6 rounded-sm bg-zinc-100 flex items-end overflow-hidden">
                  <span className={`w-full ${t.erreicht ? 'bg-emerald-500' : 'bg-petrol/50'}`} style={{ height: `${Math.max(t.anzahl ? 12 : 0, h * 100)}%` }} />
                </span>
                <span className="text-[10px] text-zinc-500">{WOCHENTAG[d.getDay()]}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Level */}
      <div className="bg-white p-4">
        <div className="text-xs font-medium text-zinc-600 inline-flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5 text-amber-600" /> Level {s.level.level}
        </div>
        <div className="text-sm font-semibold text-zs-blau-schwarz mt-0.5">{s.level.titel}</div>
        <div className="h-2 rounded-full bg-zinc-100 mt-2 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.level.fortschritt * 100)} aria-label="Fortschritt zum nächsten Level">
          <div className="h-full rounded-full bg-gradient-to-r from-petrol to-emerald-500 transition-[width] duration-700 ease-out" style={{ width: `${Math.round(s.level.fortschritt * 100)}%` }} />
        </div>
        <div className="text-xs text-zinc-600 mt-1.5 tabular-nums">
          {s.punkte} Punkte{s.punkteHeute ? ` · +${s.punkteHeute} heute` : ''} · noch {s.level.bisSchwelle - s.punkte} bis Level {s.level.level + 1}
        </div>
      </div>
    </section>
  );
}
