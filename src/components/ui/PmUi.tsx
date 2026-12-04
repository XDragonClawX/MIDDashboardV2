import type { ReactNode } from 'react';

/** Gemeinsame Bausteine der Projektleitungs-Seiten (Förderrecht, Steuerung, Netzwerk). */

export function PageHeader({ titel, untertitel, children }: { titel: string; untertitel: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold text-zs-blau-schwarz tracking-tight">{titel}</h1>
        <p className="text-xs text-zinc-500 mt-1 max-w-3xl">{untertitel}</p>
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

export function Kachel({ label, wert, sub, ton = 'neutral' }: { label: string; wert: ReactNode; sub?: ReactNode; ton?: Ton }) {
  const rand = { neutral: 'border-zinc-200', gut: 'border-emerald-200', warn: 'border-amber-300', kritisch: 'border-red-300' }[ton];
  return (
    <div className={`bg-white rounded-xl border ${rand} p-5`}>
      <div className="text-xs font-medium text-zinc-500">{label}</div>
      <div className="text-3xl font-medium tracking-tight tabular-nums text-zs-blau-schwarz mt-2">{wert}</div>
      {sub && <div className="text-xs text-zinc-500 mt-1">{sub}</div>}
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
    <section className={`bg-white rounded-xl border border-zinc-200 ${className}`}>
      {(titel || aktion) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3 border-b border-zinc-100">
          {titel && <h2 className="text-sm font-semibold text-zs-blau-schwarz">{titel}</h2>}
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
