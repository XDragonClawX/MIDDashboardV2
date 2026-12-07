import type { ReactNode } from 'react';
import { ArrowUpRight, CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';

/** Gemeinsame Bausteine der Projektleitungs-Seiten (Förderrecht, Steuerung, Netzwerk). */

export function PageHeader({ titel, untertitel, ueberzeile, children }: { titel: string; untertitel: string; ueberzeile?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div>
        {ueberzeile && <div className="ueberzeile text-petrol mb-2">{ueberzeile}</div>}
        <h1 className="font-display text-3xl md:text-[2.25rem] font-medium leading-[1.05] text-zs-blau-schwarz">{titel}</h1>
        <p className="text-[13px] leading-relaxed text-zinc-600 mt-2 max-w-3xl">{untertitel}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2 self-start md:self-auto">{children}</div>}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  aktiv,
  onChange,
}: {
  tabs: { id: T; label: string; badge?: number }[];
  aktiv: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 p-1 bg-zinc-100/80 border border-zinc-200 rounded-xl">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={aktiv === t.id}
          onClick={() => onChange(t.id)}
          className={`px-3.5 py-1.5 text-sm rounded-lg cursor-pointer transition inline-flex items-center gap-1.5 ${
            aktiv === t.id ? 'bg-white text-zs-blau-schwarz font-semibold shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          {t.label}
          {!!t.badge && (
            <span className="min-w-5 h-5 px-1 rounded-full bg-zs-signal-gelb text-zs-blau-schwarz text-[11px] font-bold inline-flex items-center justify-center">
              {t.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Status einer Kennzahl: farbiger Balken oben plus Symbol mit Text, nie nur Farbe. */
const TON_STIL: Record<Ton, { balken: string; icon: typeof CircleCheck | null; farbe: string; text: string }> = {
  neutral: { balken: '', icon: null, farbe: '', text: '' },
  gut: { balken: 'bg-emerald-500', icon: CircleCheck, farbe: 'text-emerald-700', text: 'in Ordnung' },
  warn: { balken: 'bg-amber-400', icon: TriangleAlert, farbe: 'text-amber-700', text: 'Achtung' },
  kritisch: { balken: 'bg-red-500', icon: CircleAlert, farbe: 'text-red-700', text: 'kritisch' },
};

/**
 * Kennzahl-Kachel. Steht sie in einem Element mit `group` (z. B. einem Button),
 * hebt sie sich beim Überfahren und zeigt einen Pfeil.
 */
export function Kachel({ label, wert, sub, ton = 'neutral' }: { label: string; wert: ReactNode; sub?: ReactNode; ton?: Ton }) {
  const t = TON_STIL[ton];
  const Icon = t.icon;
  return (
    <div className="relative h-full bg-white rounded-xl border border-zinc-200 p-5 overflow-hidden flaeche flaeche-hover group-hover:border-zinc-300">
      {t.balken && <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${t.balken}`} />}
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-zinc-600">{label}</div>
        {Icon && <Icon className={`w-4 h-4 shrink-0 ${t.farbe}`} role="img" aria-label={t.text} />}
      </div>
      <div className="kennzahl text-[2.25rem] font-medium text-zs-blau-schwarz mt-3 [overflow-wrap:anywhere]">{wert}</div>
      {sub && <div className="text-xs leading-snug text-zinc-600 mt-2 pr-5">{sub}</div>}
      <ArrowUpRight
        aria-hidden="true"
        className="absolute right-4 bottom-4 w-4 h-4 text-petrol opacity-0 -translate-x-1 translate-y-1 transition duration-200 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 group-focus-visible:opacity-100"
      />
    </div>
  );
}

export type Ton = 'neutral' | 'gut' | 'warn' | 'kritisch';

export function Pill({ ton, children }: { ton: Ton; children: ReactNode }) {
  const c = {
    neutral: 'bg-zinc-100 text-zinc-700',
    gut: 'bg-emerald-50 text-emerald-800',
    warn: 'bg-amber-50 text-amber-800',
    kritisch: 'bg-red-50 text-red-700',
  }[ton];
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${c}`}>{children}</span>;
}

export function Karte({ titel, aktion, children, className = '' }: { titel?: ReactNode; aktion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-xl border border-zinc-200 flaeche ${className}`}>
      {(titel || aktion) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3 border-b border-zinc-100">
          {titel && <h2 className="text-sm font-semibold tracking-[-0.005em] text-zs-blau-schwarz">{titel}</h2>}
          {aktion}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export const btnSekundaer =
  'h-9 px-3 text-sm font-medium rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const btnPrimaer =
  'h-9 px-3 text-sm font-semibold rounded-lg bg-petrol text-white hover:bg-petrol-dark inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const eingabe =
  'h-9 px-2.5 text-sm rounded-lg border border-zinc-200 bg-white text-zinc-800 focus:outline-none focus:ring-2 focus:ring-petrol/30 focus:border-petrol';

export function Leer({ children }: { children: ReactNode }) {
  return <div className="text-sm text-zinc-500 py-8 text-center">{children}</div>;
}
