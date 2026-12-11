import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { Download, Upload, X } from 'lucide-react';
import type { Obsidian } from '../../obsidian/useObsidian';
import { anzahl, statusZeile } from '../../obsidian/bedienung';
import ObsidianDialog, { knopfPrimaer, knopfSekundaer } from './ObsidianDialog';
import ObsidianVorschau from './ObsidianVorschau';
import { ZustandsSymbol, type KnopfZustand } from '../ui/Bewegung';

/** So lange steht der Haken nach erfolgreichem Laden oder Speichern, in ms. */
const HAKEN_MS = 1800;

const knopf =
  'relative h-7 px-2 text-xs font-medium rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:border-petrol/40 hover:text-petrol transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol aria-disabled:opacity-60 aria-disabled:cursor-wait';

/** Kopfleiste: „Aus Obsidian laden“ / „In Obsidian speichern“, Statuszeile, Dialoge und Meldung. */
export default function ObsidianLeiste({ o }: { o: Obsidian }) {
  const ausloeser = useRef<HTMLButtonElement | null>(null);
  // Welcher Knopf zuletzt gedrückt wurde und welcher gerade einen Haken zeigt
  const [aktion, setAktion] = useState<'laden' | 'speichern' | null>(null);
  const [erfolg, setErfolg] = useState<'laden' | 'speichern' | null>(null);
  const zuletztVorher = useRef(o.zuletzt);

  // Erfolg erkennen: neuer Zeitstempel für Laden oder Speichern
  useEffect(() => {
    const vorher = zuletztVorher.current;
    zuletztVorher.current = o.zuletzt;
    if (o.zuletzt.gespeichert && o.zuletzt.gespeichert !== vorher.gespeichert) setErfolg('speichern');
    else if (o.zuletzt.geladen && o.zuletzt.geladen !== vorher.geladen) setErfolg('laden');
  }, [o.zuletzt]);

  // „Schon aktuell“ und „keine Änderungen“ sind auch Erfolge; ein Fehler beendet nur den Ladezustand
  const meldungVorher = useRef(o.meldung);
  useEffect(() => {
    if (o.meldung === meldungVorher.current) return;
    meldungVorher.current = o.meldung;
    if (!o.meldung || !aktion) return;
    if (!o.meldung.fehler) setErfolg(aktion);
    setAktion(null);
  }, [o.meldung, aktion]);

  useEffect(() => {
    if (!erfolg) return;
    setAktion(null);
    const t = window.setTimeout(() => setErfolg(null), HAKEN_MS);
    return () => window.clearTimeout(t);
  }, [erfolg]);

  if (o.status === 'nicht-unterstuetzt') {
    return (
      <span className="hidden md:block text-[11px] leading-tight text-zinc-500 max-w-[11rem]" role="note">
        Obsidian-Abgleich geht in Chrome oder Edge
      </span>
    );
  }

  const arbeitet = o.status === 'arbeitet';
  const status = statusZeile(o.status, o.zuletzt, o.pause);
  const ladenLabel = o.wartend > 0 ? `Aus Obsidian laden – ${anzahl(o.wartend, 'Änderung wartet', 'Änderungen warten')}` : 'Aus Obsidian laden';
  const klick = (fn: () => Promise<void>, art: 'laden' | 'speichern') => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (arbeitet) return;
    ausloeser.current = e.currentTarget;
    setErfolg(null);
    setAktion(art);
    void fn();
  };
  const zustand = (art: 'laden' | 'speichern'): KnopfZustand =>
    erfolg === art ? 'fertig' : arbeitet && (aktion === art || (aktion === null && art === 'speichern')) ? 'laeuft' : 'ruhe';

  return (
    <div className="flex flex-col items-end justify-center gap-0.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className={knopf}
          onClick={klick(o.laden, 'laden')}
          data-zustand={zustand('laden')}
          aria-label={ladenLabel}
          aria-disabled={arbeitet || undefined}
          title={ladenLabel}
        >
          <ZustandsSymbol zustand={zustand('laden')}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </ZustandsSymbol>
          <span className="hidden xl:inline">Aus Obsidian laden</span>
          {o.wartend > 0 && (
            <span
              className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-zs-signal-gelb text-zs-blau-schwarz text-[10px] font-bold leading-4 text-center"
              aria-hidden="true"
              data-testid="obsidian-wartend"
            >
              {o.wartend > 99 ? '99+' : o.wartend}
            </span>
          )}
        </button>
        <button
          type="button"
          className={knopf}
          onClick={klick(o.speichern, 'speichern')}
          data-zustand={zustand('speichern')}
          aria-label="In Obsidian speichern"
          aria-disabled={arbeitet || undefined}
          title="In Obsidian speichern"
        >
          <ZustandsSymbol zustand={zustand('speichern')}>
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          </ZustandsSymbol>
          <span className="hidden xl:inline">In Obsidian speichern</span>
        </button>
      </div>
      <span className="hidden md:block text-[10px] leading-3 text-zinc-500 whitespace-nowrap" data-testid="obsidian-status">
        {status}
      </span>

      <AnimatePresence>
        {o.vorschau && (
          <ObsidianVorschau
            key="vorschau"
            plan={o.vorschau}
            hinweis={o.vorschauHinweis}
            arbeitet={arbeitet}
            onBestaetigen={o.bestaetigen}
            onAbbrechen={o.verwerfen}
            rueckfokus={ausloeser}
          />
        )}
        {o.rueckfrage?.art === 'abgleichsdatei' && (
          <ObsidianDialog
            key="abgleichsdatei"
            titel="Abgleichsdatei unlesbar"
            onAbbrechen={() => o.rueckfrageAntwort('abbrechen')}
            rueckfokus={ausloeser}
            fuss={
              <>
                <button type="button" className={knopfSekundaer} onClick={() => o.rueckfrageAntwort('abbrechen')} data-autofocus>
                  Abbrechen
                </button>
                <button type="button" className={knopfPrimaer} onClick={() => o.rueckfrageAntwort('speichern')}>
                  Trotzdem speichern
                </button>
              </>
            }
          >
            <p>
              Die Datei <code className="text-xs">_System/abgleich.json</code> im Vault kann nicht gelesen werden. Ohne sie lässt sich
              nicht erkennen, was seit dem letzten Speichern in Obsidian geändert wurde.
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              „Trotzdem speichern“ überschreibt alle Änderungen, die seit dem letzten Speichern in Obsidian gemacht wurden, und legt
              die Abgleichsdatei neu an.
            </p>
          </ObsidianDialog>
        )}
        {o.rueckfrage?.art === 'ungeladen' && (
          <ObsidianDialog
            key="ungeladen"
            titel="Ungeladene Änderungen in Obsidian"
            onAbbrechen={() => o.rueckfrageAntwort('abbrechen')}
            rueckfokus={ausloeser}
            fuss={
              <>
                <button type="button" className={knopfSekundaer} onClick={() => o.rueckfrageAntwort('abbrechen')}>
                  Abbrechen
                </button>
                <button type="button" className={knopfSekundaer} onClick={() => o.rueckfrageAntwort('speichern')}>
                  Trotzdem speichern
                </button>
                <button type="button" className={knopfPrimaer} onClick={() => o.rueckfrageAntwort('laden')} data-autofocus>
                  Erst laden
                </button>
              </>
            }
          >
            <p>
              In Obsidian liegen {anzahl(o.rueckfrage.anzahl, 'Änderung', 'Änderungen')}, die noch nicht im Dashboard{' '}
              {o.rueckfrage.anzahl === 1 ? 'ist' : 'sind'}.
            </p>
            <p className="mt-2 text-xs text-zinc-500">„Trotzdem speichern“ überschreibt diese Änderungen im Vault.</p>
          </ObsidianDialog>
        )}
        {o.rueckfrage?.art === 'archiv' && (
          <ObsidianDialog
            key="archiv"
            titel="Notizen archivieren?"
            onAbbrechen={() => o.rueckfrageAntwort('abbrechen')}
            rueckfokus={ausloeser}
            fuss={
              <>
                <button type="button" className={knopfSekundaer} onClick={() => o.rueckfrageAntwort('abbrechen')} data-autofocus>
                  Abbrechen
                </button>
                <button type="button" className={knopfPrimaer} onClick={() => o.rueckfrageAntwort('speichern')}>
                  Verschieben und speichern
                </button>
              </>
            }
          >
            <p>
              {o.rueckfrage.anzahl === 1
                ? '1 Notiz gehört zu einem Eintrag, der im Dashboard gelöscht ist, und wird nach _Archiv/ verschoben.'
                : `${o.rueckfrage.anzahl} Notizen gehören zu Einträgen, die im Dashboard gelöscht sind, und werden nach _Archiv/ verschoben.`}
            </p>
          </ObsidianDialog>
        )}
      </AnimatePresence>

      {/* Portal: die Kopfleiste wäre sonst Bezugsrahmen für position: fixed. z-[70]: Meldungen liegen auch über der Use-Case-Detailseite (z-50). */}
      {createPortal(
        <div aria-live="polite" className="fixed bottom-4 right-4 z-[70] max-w-sm">
          {o.meldung && (
            <div
              role={o.meldung.fehler ? 'alert' : undefined}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl ${
                o.meldung.fehler ? 'bg-red-50 border-red-200 text-red-900' : 'bg-white border-zinc-200 text-zs-blau-schwarz'
              }`}
              data-testid="obsidian-meldung"
            >
              <span className="min-w-0 break-words">{o.meldung.text}</span>
              <button type="button" onClick={o.meldungSchliessen} className="shrink-0 p-0.5 rounded hover:bg-black/5 cursor-pointer" aria-label="Meldung schließen">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
