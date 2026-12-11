import React, { useEffect, useRef, useState } from 'react';
import type { UseCase } from '../../types';
import { AnlagenBuehne } from '../../usecase3d/AnlagenBuehne';
import { anlageFuer, hatKiAkzent } from '../../usecase3d/anlagen';

const REDUZIERT_QUERY = '(prefers-reduced-motion: reduce)';

/** Schlüssel für die Liste der Kacheln mit aktivierter 3D-Vorschau. */
export const VORSCHAU_SPEICHER_SCHLUESSEL = 'mid-light-usecase-3d-vorschau';

/** Liest die gemerkten Use-Case-Ids. Fehlerhafte oder fehlende Werte ergeben eine leere Liste. */
export function ladeVorschauIds(): number[] {
  try {
    const roh = window.localStorage.getItem(VORSCHAU_SPEICHER_SCHLUESSEL);
    const liste: unknown = roh ? JSON.parse(roh) : [];
    return Array.isArray(liste) ? liste.filter((x): x is number => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

/** Speichert die Liste. Schlägt das fehl (z. B. privater Modus), bleibt die Auswahl nur für diese Sitzung. */
export function speichereVorschauIds(ids: number[]): void {
  try {
    window.localStorage.setItem(VORSCHAU_SPEICHER_SCHLUESSEL, JSON.stringify(ids));
  } catch {
    /* ohne Speicher: die Auswahl gilt nur bis zum Neuladen */
  }
}

/**
 * Kleine 3D-Vorschau einer Kachel in der Übersicht. Die Bühne wird erst gebaut, wenn der Schalter
 * der Kachel aktiv ist, und pausiert, sobald die Kachel nicht im sichtbaren Bereich liegt.
 */
export function UseCaseKartenSzene({ uc }: { uc: UseCase }) {
  const huelleRef = useRef<HTMLDivElement>(null);
  /** Feste Kameraposition der Vorschau (Anfang der Kamerafahrt). */
  const fortschritt = useRef(0);
  const [sichtbar, setSichtbar] = useState(true);
  const [reduziert, setReduziert] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUZIERT_QUERY).matches,
  );

  useEffect(() => {
    const huelle = huelleRef.current;
    if (!huelle || typeof IntersectionObserver === 'undefined') return;
    const beobachter = new IntersectionObserver(([eintrag]) => setSichtbar(eintrag.isIntersecting));
    beobachter.observe(huelle);
    return () => beobachter.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUZIERT_QUERY);
    const beiAenderung = () => setReduziert(mq.matches);
    mq.addEventListener?.('change', beiAenderung);
    return () => mq.removeEventListener?.('change', beiAenderung);
  }, []);

  return (
    <div
      ref={huelleRef}
      data-usecase-vorschau={uc.id}
      className="relative h-44 shrink-0 border-b border-zinc-200/80 bg-canvas"
      aria-hidden="true"
    >
      <AnlagenBuehne
        typ={anlageFuer(uc)}
        ki={hatKiAkzent(uc)}
        fortschritt={fortschritt}
        reduziert={reduziert}
        verdeckt={!sichtbar}
        className="h-full w-full"
      />
    </div>
  );
}
