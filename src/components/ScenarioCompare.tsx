import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, GitCompareArrows } from 'lucide-react';
import { AZA_PLAN_VERSIONS, AZA_VERSION_META } from '../data';
import type { AzaPlanVersion } from '../types';
import { formatEuro, sumEuro } from '../utils';
import { PLAN_JAHRE, PlanJahrKey, vergleicheJahre, vergleicheZeilen } from '../szenario';

interface ScenarioCompareProps {
  aktiveVersion: AzaPlanVersion;
  istJeJahr: Partial<Record<PlanJahrKey, number>>;
  onApplyVersion?: (v: AzaPlanVersion) => void;
}

const VERSIONEN = Object.values(AZA_VERSION_META);

function Delta({ wert, digits = 0 }: { wert: number; digits?: number }) {
  if (Math.abs(wert) < 0.01) return <span className="text-zinc-400">–</span>;
  return (
    <span className={wert > 0 ? 'text-emerald-700 font-medium' : 'text-amber-800 font-medium'}>
      {wert > 0 ? '+' : '−'}
      {formatEuro(Math.abs(wert), digits)}
    </span>
  );
}

/**
 * Zwei AZA-Planstände nebeneinander: Jahressummen, Rest gegenüber dem Ist und
 * die einzelnen verschobenen Planzeilen. Plan B lässt sich direkt übernehmen.
 */
export default function ScenarioCompare({ aktiveVersion, istJeJahr, onApplyVersion }: ScenarioCompareProps) {
  const [a, setA] = useState<AzaPlanVersion>(aktiveVersion);
  const [b, setB] = useState<AzaPlanVersion>(
    () => VERSIONEN.find((v) => v.id !== aktiveVersion && v.id > aktiveVersion)?.id ?? VERSIONEN.find((v) => v.id !== aktiveVersion)!.id
  );

  const jahre = useMemo(() => vergleicheJahre(AZA_PLAN_VERSIONS[a], AZA_PLAN_VERSIONS[b], istJeJahr), [a, b, istJeJahr]);
  const zeilen = useMemo(() => vergleicheZeilen(AZA_PLAN_VERSIONS[a], AZA_PLAN_VERSIONS[b]), [a, b]);
  const summeA = sumEuro(jahre.map((j) => j.planA));
  const summeB = sumEuro(jahre.map((j) => j.planB));
  const maxPlan = Math.max(1, ...jahre.flatMap((j) => [j.planA, j.planB]));
  const kostenneutral = Math.abs(summeB - summeA) < 0.01;

  const auswahl = (wert: AzaPlanVersion, setter: (v: AzaPlanVersion) => void, label: string, farbe: string) => (
    <label className="flex-1 min-w-64">
      <span className="flex items-center gap-2 text-xs font-medium text-zinc-500 mb-1">
        <span className={`w-2.5 h-2.5 rounded-sm ${farbe}`} aria-hidden="true" />
        {label}
      </span>
      <select
        value={wert}
        onChange={(e) => setter(e.target.value as AzaPlanVersion)}
        className="w-full text-sm bg-white border border-zinc-200 rounded-lg pl-3 py-2 font-medium text-zs-blau-schwarz"
      >
        {VERSIONEN.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
            {v.id === aktiveVersion ? ' (aktiv)' : ''}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <GitCompareArrows className="w-5 h-5 text-petrol mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-semibold text-zs-blau-schwarz">Szenario-Vergleich der AZA-Planstände</h2>
            <p className="text-xs text-zinc-500">
              Wohin verschieben sich Mittel zwischen den Förderjahren, und wie viel Rest bleibt gegenüber dem bisherigen Ist?
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          {auswahl(a, setA, 'Plan A', 'bg-zinc-400')}
          <ArrowRight className="w-4 h-4 text-zinc-400 mb-3 hidden md:block" />
          {auswahl(b, setB, 'Plan B', 'bg-petrol')}
          {onApplyVersion && b !== aktiveVersion && (
            <button
              type="button"
              onClick={() => onApplyVersion(b)}
              className="h-10 px-4 text-sm font-semibold rounded-lg bg-petrol text-white hover:bg-petrol-dark inline-flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Plan B als aktiven Planstand übernehmen
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-3">
            <div className="text-xs text-zinc-500">Gesamtvolumen Plan A</div>
            <div className="text-xl font-medium tabular-nums text-zs-blau-schwarz mt-1">{formatEuro(summeA, 2)}</div>
          </div>
          <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-3">
            <div className="text-xs text-zinc-500">Gesamtvolumen Plan B</div>
            <div className="text-xl font-medium tabular-nums text-zs-blau-schwarz mt-1">{formatEuro(summeB, 2)}</div>
          </div>
          <div className={`rounded-lg border p-3 ${kostenneutral ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100'}`}>
            <div className="text-xs text-zinc-600">Differenz B − A</div>
            <div className="text-xl font-medium tabular-nums mt-1">
              {kostenneutral ? <span className="text-emerald-800">kostenneutral</span> : <Delta wert={summeB - summeA} digits={2} />}
            </div>
          </div>
        </div>
      </div>

      {/* Jahresvergleich */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-100 text-sm font-semibold text-zs-blau-schwarz">Jahressummen und Rest gegenüber Ist</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-zinc-500 bg-zinc-50/60">
              <tr>
                <th className="text-left font-medium px-5 py-2.5">Förderjahr</th>
                <th className="text-left font-medium px-3 py-2.5 w-[28%]">Plan A / B</th>
                <th className="text-right font-medium px-3 py-2.5">Plan A</th>
                <th className="text-right font-medium px-3 py-2.5">Plan B</th>
                <th className="text-right font-medium px-3 py-2.5">Δ B − A</th>
                <th className="text-right font-medium px-3 py-2.5">Ist</th>
                <th className="text-right font-medium px-3 py-2.5">Rest A</th>
                <th className="text-right font-medium px-5 py-2.5">Rest B</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {jahre.map((j) => (
                <tr key={j.key}>
                  <td className="px-5 py-3 font-semibold text-zs-blau-schwarz">{j.label}</td>
                  <td className="px-3 py-3">
                    <div className="space-y-1" aria-hidden="true">
                      <div className="h-1.5 rounded-full bg-zinc-300" style={{ width: `${(j.planA / maxPlan) * 100}%` }} />
                      <div className="h-1.5 rounded-full bg-petrol" style={{ width: `${(j.planB / maxPlan) * 100}%` }} />
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-zinc-600">{formatEuro(j.planA, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono text-zs-blau-schwarz">{formatEuro(j.planB, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono">
                    <Delta wert={j.delta} />
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-zinc-600">{formatEuro(j.ist, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono text-zinc-600">{formatEuro(j.restA, 0)}</td>
                  <td className="px-5 py-3 text-right font-mono text-zs-blau-schwarz font-medium">{formatEuro(j.restB, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-2.5 text-xs text-zinc-500 border-t border-zinc-100">
          Rest = Plan des Förderjahres abzüglich erfasstem förderfähigem Ist (Personal + Sachbelege). Ein hoher Rest kurz vor dem Kassenschluss am 15.11. deutet auf Verfallsrisiko hin.
        </p>
      </div>

      {/* Verschobene Planzeilen */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-100 flex items-center justify-between">
          <span className="text-sm font-semibold text-zs-blau-schwarz">Geänderte Planzeilen</span>
          <span className="text-xs text-zinc-500 tabular-nums">{zeilen.length} Zeilen</span>
        </div>
        {zeilen.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">Plan A und Plan B sind identisch.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-zinc-500 bg-zinc-50/60">
                <tr>
                  <th className="text-left font-medium px-5 py-2.5">Planzeile</th>
                  {PLAN_JAHRE.map((y) => (
                    <th key={y.key} className="text-right font-medium px-3 py-2.5">
                      {y.label}
                    </th>
                  ))}
                  <th className="text-right font-medium px-5 py-2.5">Summe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {zeilen.map((z) => (
                  <tr key={z.pos}>
                    <td className="px-5 py-3">
                      <div className="font-medium text-zs-blau-schwarz">{z.pos}</div>
                      <div className="text-xs text-zinc-500">{z.kat}</div>
                    </td>
                    {PLAN_JAHRE.map((y) => (
                      <td key={y.key} className="px-3 py-3 text-right font-mono text-xs" title={`A: ${formatEuro(z.a[y.key], 2)} · B: ${formatEuro(z.b[y.key], 2)}`}>
                        <Delta wert={z.delta[y.key]} />
                      </td>
                    ))}
                    <td className="px-5 py-3 text-right font-mono text-xs">
                      {Math.abs(z.deltaSumme) < 0.01 ? <span className="text-zinc-500">verschoben</span> : <Delta wert={z.deltaSumme} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
