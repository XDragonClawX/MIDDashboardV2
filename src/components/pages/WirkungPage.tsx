import { useMemo, useState } from 'react';
import { Download, Info, Search } from 'lucide-react';
import type { OekoprofitCheckup, Partner, UseCase, Vergabe } from '../../types';
import { downloadCSV, formatEuro } from '../../utils';
import { computeWirkung, LEERE_WIRKUNG, WirkungDaten, WirkungEintrag } from '../../wirkung';

interface WirkungPageProps {
  usecases: UseCase[];
  partners: Partner[];
  vergaben: Vergabe[];
  oekoprofitCheckups: OekoprofitCheckup[];
  wirkung: WirkungDaten;
  onChange: (next: WirkungDaten) => void;
  onOpenUseCase: (id: number) => void;
}

const ZAHL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

const FELDER: { key: keyof Omit<WirkungEintrag, 'quelle'>; label: string; einheit: string; step: string }[] = [
  { key: 'co2', label: 'CO₂-Einsparung', einheit: 't/Jahr', step: '0.1' },
  { key: 'ressourcen', label: 'Ressourcen', einheit: 't/Jahr', step: '0.1' },
  { key: 'arbeitsplaetze', label: 'Arbeitsplätze', einheit: 'gesichert/neu', step: '1' },
  { key: 'investition', label: 'Folgeinvestition', einheit: '€', step: '1000' },
];

export default function WirkungPage({
  usecases,
  partners,
  vergaben,
  oekoprofitCheckups,
  wirkung,
  onChange,
  onOpenUseCase,
}: WirkungPageProps) {
  const [suche, setSuche] = useState('');
  const k = useMemo(
    () => computeWirkung({ usecases, partners, vergaben, oekoprofitCheckups, wirkung }),
    [usecases, partners, vergaben, oekoprofitCheckups, wirkung]
  );

  const sichtbar = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return [...usecases]
      .filter((u) => !q || `${u.titel} ${u.unternehmen} ${u.startupPartner ?? ''} ${u.branche}`.toLowerCase().includes(q))
      .sort((a, b) => (a.batch || '').localeCompare(b.batch || '') || a.titel.localeCompare(b.titel));
  }, [usecases, suche]);

  const setFeld = (id: number, key: keyof WirkungEintrag, value: string) => {
    const alt = wirkung[id] ?? LEERE_WIRKUNG;
    const neu: WirkungEintrag =
      key === 'quelle'
        ? { ...alt, quelle: value.slice(0, 300) }
        : { ...alt, [key]: Math.max(0, Number(value.replace(',', '.')) || 0) };
    onChange({ ...wirkung, [id]: neu });
  };

  const exportCsv = () => {
    downloadCSV(`MiD-PCT_Wirkung_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Use Case', 'Unternehmen', 'Lösungspartner', 'Branche', 'Batch', 'Reifegrad', 'CO2 t/a', 'Ressourcen t/a', 'Arbeitsplätze', 'Folgeinvestition EUR', 'Quelle / Annahme'],
      ...usecases.map((u) => {
        const w = wirkung[u.id] ?? LEERE_WIRKUNG;
        return [u.titel, u.unternehmen, u.startupPartner ?? '', u.branche, u.batch, u.reifegrad, w.co2, w.ressourcen, w.arbeitsplaetze, w.investition, w.quelle];
      }),
    ]);
  };

  const maxReife = Math.max(1, ...k.nachReifegrad.map((r) => r.anzahl));
  const maxBranche = Math.max(1, ...k.nachBranche.map((b) => b.anzahl));

  const kacheln = [
    { label: 'Pilotprojekte', wert: String(k.pilotprojekte), sub: `von ${k.useCasesGesamt} Use Cases ab Pilotbetrieb` },
    { label: 'Beteiligte Unternehmen', wert: String(k.unternehmen), sub: `${k.startups} Start-ups / Lösungspartner` },
    { label: 'Transformations-Booster', wert: String(k.boosterVergeben), sub: `${formatEuro(k.boosterVolumen, 0)} bezuschlagt` },
    { label: 'Ökoprofit-Checkups', wert: String(k.oekoprofitCheckups), sub: `${k.oekoprofitAbgeschlossen} abgeschlossen` },
  ];
  const wirkungKacheln = [
    { label: 'CO₂-Einsparung', wert: ZAHL.format(k.co2), einheit: 't/Jahr' },
    { label: 'Ressourcen im Kreislauf', wert: ZAHL.format(k.ressourcen), einheit: 't/Jahr' },
    { label: 'Arbeitsplätze', wert: ZAHL.format(k.arbeitsplaetze), einheit: 'gesichert/neu' },
    { label: 'Folgeinvestitionen', wert: formatEuro(k.investition, 0), einheit: '' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-zs-blau-schwarz tracking-tight">Wirkung &amp; Transformation</h1>
          <p className="text-xs text-zinc-500 mt-1">
            Was das Projekt in der Region bewirkt: Struktur aus Use Cases, Partnern und Vergaben, Wirkungen je Use Case erfasst
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="h-9 px-3 text-sm font-medium rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 inline-flex items-center gap-2 cursor-pointer self-start md:self-auto"
        >
          <Download className="w-4 h-4" /> Wirkungstabelle (.csv)
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kacheln.map((t) => (
          <div key={t.label} className="bg-white rounded-xl border border-zinc-200 p-5">
            <div className="text-xs font-medium text-zinc-500">{t.label}</div>
            <div className="text-4xl font-medium tracking-tight tabular-nums text-zs-blau-schwarz mt-2">{t.wert}</div>
            <div className="text-xs text-zinc-500 mt-1">{t.sub}</div>
          </div>
        ))}
      </div>

      <div className="bg-zs-deep-teal text-white rounded-xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="font-display text-lg font-semibold">Erfasste Wirkungen</h2>
          <span className="text-xs text-white/70 tabular-nums">
            {k.useCasesMitWirkung} von {k.useCasesGesamt} Use Cases mit Angaben
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {wirkungKacheln.map((t) => (
            <div key={t.label}>
              <div className="text-xs text-white/70">{t.label}</div>
              <div className="text-3xl font-medium tracking-tight tabular-nums mt-1">
                {t.wert}
                {t.einheit && <span className="ml-1.5 text-sm font-normal text-white/60">{t.einheit}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-zinc-200 p-5">
          <h2 className="text-sm font-semibold text-zs-blau-schwarz mb-4">Use Cases nach Reifegrad</h2>
          <div className="space-y-2.5">
            {k.nachReifegrad.map((r) => (
              <div key={r.reifegrad} className="grid grid-cols-[96px_1fr_32px] items-center gap-3 text-sm">
                <span className="text-zinc-600">{r.reifegrad}</span>
                <div className="h-2.5 bg-zinc-100 rounded-full overflow-hidden">
                  <div className="h-full bg-petrol rounded-full" style={{ width: `${(r.anzahl / maxReife) * 100}%` }} />
                </div>
                <span className="text-right tabular-nums font-medium text-zs-blau-schwarz">{r.anzahl}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-5">
          <h2 className="text-sm font-semibold text-zs-blau-schwarz mb-4">Use Cases nach Branche</h2>
          <div className="space-y-2.5">
            {k.nachBranche.map((b) => (
              <div key={b.branche} className="grid grid-cols-[96px_1fr_32px] items-center gap-3 text-sm">
                <span className="text-zinc-600 truncate" title={b.branche}>
                  {b.branche}
                </span>
                <div className="h-2.5 bg-zinc-100 rounded-full overflow-hidden">
                  <div className="h-full bg-zs-textil-gruen rounded-full" style={{ width: `${(b.anzahl / maxBranche) * 100}%` }} />
                </div>
                <span className="text-right tabular-nums font-medium text-zs-blau-schwarz">{b.anzahl}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zs-blau-schwarz">Wirkung je Use Case erfassen</h2>
            <p className="text-xs text-zinc-500 flex items-center gap-1 mt-0.5">
              <Info className="w-3.5 h-3.5" /> Jahreswerte als Schätzung oder Messung; die Quelle macht die Angabe prüfbar.
            </p>
          </div>
          <label className="relative">
            <span className="sr-only">Use Cases durchsuchen</span>
            <Search className="w-4 h-4 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={suche}
              onChange={(e) => setSuche(e.target.value)}
              placeholder="Use Case, Unternehmen, Branche"
              className="h-9 w-72 pl-8 pr-3 text-sm border border-zinc-200 rounded-lg outline-none focus:border-petrol"
            />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-zinc-500 bg-zinc-50/60">
              <tr>
                <th className="text-left font-medium px-5 py-2.5 min-w-64">Use Case</th>
                {FELDER.map((f) => (
                  <th key={f.key} className="text-right font-medium px-2 py-2.5">
                    {f.label}
                    <span className="block font-normal text-zinc-500">{f.einheit}</span>
                  </th>
                ))}
                <th className="text-left font-medium px-3 py-2.5 min-w-56">Quelle / Annahme</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sichtbar.map((u) => {
                const w = wirkung[u.id] ?? LEERE_WIRKUNG;
                return (
                  <tr key={u.id} className="align-top">
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenUseCase(u.id)}
                        className="text-left font-medium text-zs-blau-schwarz hover:text-petrol hover:underline cursor-pointer"
                      >
                        {u.titel}
                      </button>
                      <div className="text-xs text-zinc-500">
                        {u.unternehmen} &middot; {u.reifegrad} &middot; {u.batch}
                      </div>
                    </td>
                    {FELDER.map((f) => (
                      <td key={f.key} className="px-2 py-2.5">
                        <input
                          type="number"
                          min={0}
                          step={f.step}
                          inputMode="decimal"
                          value={w[f.key] || ''}
                          placeholder="0"
                          onChange={(e) => setFeld(u.id, f.key, e.target.value)}
                          aria-label={`${f.label} ${u.titel}`}
                          className="w-28 h-8 px-2 text-right text-sm tabular-nums border border-zinc-200 rounded-lg outline-none focus:border-petrol"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2.5">
                      <input
                        value={w.quelle}
                        onChange={(e) => setFeld(u.id, 'quelle', e.target.value)}
                        placeholder="z. B. Steckbrief, Messung, Annahme"
                        aria-label={`Quelle ${u.titel}`}
                        className="w-full h-8 px-2 text-sm border border-zinc-200 rounded-lg outline-none focus:border-petrol"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
