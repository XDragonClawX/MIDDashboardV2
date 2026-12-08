import React, { useMemo, useState } from 'react';
import { AlertTriangle, Info, Pencil, Plus } from 'lucide-react';
import type { LadePlan } from '../../obsidian/abgleich';
import {
  FELD_LABEL, anzahl, behalteWahl, eintragName, gruppiereVorschau, konfliktSchluessel, ladeAnzahl, uebernahmeAnzahl, zeigeWert,
  type Entscheidungen,
} from '../../obsidian/bedienung';
import ObsidianDialog, { knopfPrimaer, knopfSekundaer } from './ObsidianDialog';

/** Vorschau „Aus Obsidian laden“ (§4.4): Änderungen je Kategorie, Konflikte mit Auswahl, Hinweise. */
export default function ObsidianVorschau({
  plan,
  onBestaetigen,
  onAbbrechen,
  rueckfokus,
  hinweis,
  arbeitet = false,
}: {
  plan: LadePlan;
  hinweis?: string | null;
  arbeitet?: boolean;
  onBestaetigen: (e: Entscheidungen) => void;
  onAbbrechen: () => void;
  rueckfokus?: React.RefObject<HTMLElement | null>;
}) {
  // Auswahl bleibt bei neu berechnetem Plan erhalten, soweit der Konflikt noch besteht
  const [wahlRoh, setWahl] = useState<Entscheidungen>({});
  const wahl = useMemo(() => behalteWahl(plan, wahlRoh), [plan, wahlRoh]);
  const gruppen = useMemo(() => gruppiereVorschau(plan), [plan]);
  const gesamt = ladeAnzahl(plan);
  const uebernehmen = uebernahmeAnzahl(plan, wahl);

  const fuss = gesamt === 0 ? (
    <button type="button" className={knopfPrimaer} onClick={onAbbrechen} data-autofocus>
      Schließen
    </button>
  ) : (
    <>
      <button type="button" className={knopfSekundaer} onClick={onAbbrechen}>
        Abbrechen
      </button>
      <button
        type="button"
        className={`${knopfPrimaer} aria-disabled:opacity-60 aria-disabled:cursor-wait`}
        onClick={() => !arbeitet && onBestaetigen(wahl)}
        aria-disabled={arbeitet || undefined}
        data-autofocus
      >
        {uebernehmen > 0 ? `${anzahl(uebernehmen, 'Änderung', 'Änderungen')} übernehmen` : 'Dashboard-Stand behalten'}
      </button>
    </>
  );

  return (
    <ObsidianDialog
      titel={gesamt ? `Aus Obsidian laden – ${anzahl(gesamt, 'Änderung', 'Änderungen')}` : 'Aus Obsidian laden – Hinweise'}
      onAbbrechen={onAbbrechen}
      rueckfokus={rueckfokus}
      breit
      fuss={fuss}
    >
      <div className="space-y-5">
        {hinweis && (
          <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 font-medium">
            {hinweis}
          </p>
        )}
        {gruppen.map((g) => (
          <section key={g.typ} aria-label={g.label}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">{g.label}</h3>
            <ul className="space-y-2">
              {g.eintraege.map((e) => (
                <li key={e.uid} className="flex gap-2">
                  <Pencil className="w-3.5 h-3.5 mt-1 text-petrol shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-medium text-zs-blau-schwarz">{e.name}</div>
                    <ul className="mt-0.5 space-y-0.5 text-zinc-600">
                      {e.felder.map((f) => (
                        <li key={f.feld}>
                          <span className="text-zinc-500">{f.label}:</span> {f.alt} →{' '}
                          {f.geleert ? (
                            <mark className="bg-zs-signal-gelb/40 text-zs-blau-schwarz font-semibold rounded px-1">wird geleert</mark>
                          ) : (
                            <span className="font-medium text-zs-blau-schwarz">{f.neu}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
              {g.neu.map((n) => (
                <li key={n.pfad} className="flex gap-2">
                  <Plus className="w-3.5 h-3.5 mt-1 text-petrol shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="font-medium text-zs-blau-schwarz">Neue Aufgabe „{n.task.title}“</span>{' '}
                    <span className="text-zinc-500 break-all">(aus {n.pfad})</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {plan.konflikte.length > 0 && (
          <section aria-label="Konflikte">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-1">Konflikte</h3>
            <p className="text-xs text-zinc-500 mb-2">In beiden geändert – welcher Wert soll gelten?</p>
            <ul className="space-y-2">
              {plan.konflikte.map((k) => {
                const key = konfliktSchluessel(k);
                const label = FELD_LABEL[k.feld] ?? k.feld;
                const aktuell = wahl[key] ?? 'dashboard';
                return (
                  <li key={key} className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                    <fieldset>
                      <legend className="flex gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 mt-1 text-amber-700 shrink-0" aria-hidden="true" />
                        <span>
                          <span className="font-medium text-zs-blau-schwarz">{eintragName(k)}</span>{' '}
                          <span className="text-zinc-600">{label}</span>
                        </span>
                      </legend>
                      <div className="mt-1.5 ml-5 flex flex-wrap gap-x-5 gap-y-1">
                        {(['dashboard', 'obsidian'] as const).map((seite) => (
                          <label key={seite} className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name={key}
                              value={seite}
                              checked={aktuell === seite}
                              onChange={() => setWahl((w) => ({ ...w, [key]: seite }))}
                              className="accent-petrol"
                            />
                            <span>
                              {seite === 'dashboard' ? 'Dashboard' : 'Obsidian'}:{' '}
                              <span className="font-medium text-zs-blau-schwarz">
                                {zeigeWert(k.feld, seite === 'dashboard' ? k.dashboard : k.neu)}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {plan.hinweise.length > 0 && (
          <section aria-label="Hinweise">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">Hinweise</h3>
            <ul className="space-y-1 text-zinc-600">
              {plan.hinweise.map((h, i) => (
                <li key={i} className="flex gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span className="break-words min-w-0">{h}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </ObsidianDialog>
  );
}
