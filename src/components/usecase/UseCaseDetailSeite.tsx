import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ExternalLink, MoreHorizontal, Pencil, Rocket, Copy, Download, Trash2 } from 'lucide-react';
import type { UseCase } from '../../types';
import { AnlagenBuehne } from '../../usecase3d/AnlagenBuehne';
import { anlageFuer, hatKiAkzent } from '../../usecase3d/anlagen';
import { erzaehlAbschnitte, scrollFortschritt } from '../../usecase3d/abschnitte';
import { exportiereSteckbriefMarkdown, kopiereSteckbrief } from './steckbriefAktionen';

export interface UseCaseDetailSeiteProps {
  uc: UseCase;
  onSchliessen(): void;
  onBearbeiten(e: React.MouseEvent): void;
  onLoeschen(): void;
  arbeitsbereich: React.ReactNode;
}

/** Fallback für den Rückfokus: die Überschrift der Use-Case-Übersicht. */
export const UEBERSICHT_UEBERSCHRIFT_ATTR = 'data-usecase-uebersicht';

const REDUZIERT_QUERY = '(prefers-reduced-motion: reduce)';

function bewegungReduziert(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUZIERT_QUERY).matches;
}

function Chip({ children, className = 'text-zs-blau-schwarz' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`px-2.5 py-1 rounded-md text-xs font-semibold bg-white/80 backdrop-blur-sm border border-zinc-200/80 ${className}`}>
      {children}
    </span>
  );
}

/** Die zwei Partnerboxen, Markup aus der früheren Seitenleiste. */
function PartnerBoxen({ uc }: { uc: UseCase }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Industrieunternehmen */}
        <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200/80 space-y-1 min-w-0">
          <div className="text-xs font-medium text-zinc-500">Industrieunternehmen</div>
          <div className="font-bold text-sm text-zs-blau-schwarz break-words">{uc.unternehmen}</div>
          {uc.industrieWebsite && (
            <a
              href={uc.industrieWebsite}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-zs-textil-gruen-text hover:underline flex items-center gap-1"
            >
              <ExternalLink className="w-2.5 h-2.5" /> Website öffnen
            </a>
          )}
        </div>

        {/* Startup / Lösungspartner */}
        <div className="p-3.5 bg-[#58B49D]/5 rounded-xl border border-[#58B49D]/20 space-y-1 min-w-0">
          <div className="text-xs font-medium text-[#2a7060] flex items-center gap-1">
            <Rocket className="w-3 h-3 text-zs-textil-gruen-text" />
            Startup-Partner
          </div>
          <div className="font-bold text-sm text-zs-blau-schwarz break-words">
            {uc.startupPartner || uc.loesung || <span className="text-zinc-500 italic font-normal">In Vorbereitung</span>}
          </div>
          {uc.loesungWebsite && (
            <a
              href={uc.loesungWebsite}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-[#2a7060] hover:underline flex items-center gap-1"
            >
              <ExternalLink className="w-2.5 h-2.5" /> Startup Website
            </a>
          )}
        </div>
      </div>

      {uc.ansprechpartner && (
        <div className="text-xs font-mono text-zinc-600 bg-zinc-50/80 p-2.5 rounded-lg border border-zinc-150 break-words">
          <strong>Ansprechpartner:</strong> {uc.ansprechpartner}
        </div>
      )}
    </div>
  );
}

/**
 * Vollbild-Detailseite eines Use Case: 3D-Anlage im Hintergrund, Titelblock, Erzählabschnitte
 * und darunter der Arbeitsbereich. Wechselt `uc` bei offener Seite, bleibt die Bühne bestehen;
 * die Seite springt dann nach oben und setzt ihren eigenen Zustand zurück.
 */
export function UseCaseDetailSeite({ uc, onSchliessen, onBearbeiten, onLoeschen, arbeitsbereich }: UseCaseDetailSeiteProps) {
  const titelId = useId();
  const menueId = useId();
  const arbeitsTitelId = useId();

  const seiteRef = useRef<HTMLDivElement>(null);
  const ueberschriftRef = useRef<HTMLHeadingElement>(null);
  const arbeitsRef = useRef<HTMLElement>(null);
  const menueKnopfRef = useRef<HTMLButtonElement>(null);
  const menueRef = useRef<HTMLDivElement>(null);
  /** Stabil über die ganze Lebenszeit: die Bühne hängt ihren Aufbau an diese Referenz. */
  const fortschritt = useRef(0);

  // Element, das beim Öffnen aktiv war (einmal je Mount erfasst).
  const [vorherAktiv] = useState<HTMLElement | null>(() =>
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null,
  );

  const [reduziert, setReduziert] = useState(bewegungReduziert);
  const [menueOffen, setMenueOffen] = useState(false);
  const [loeschenFrage, setLoeschenFrage] = useState(false);
  const [kopiertHinweis, setKopiertHinweis] = useState(false);

  const menueOffenRef = useRef(menueOffen);
  menueOffenRef.current = menueOffen;
  const onSchliessenRef = useRef(onSchliessen);
  onSchliessenRef.current = onSchliessen;

  const typ = anlageFuer(uc);
  const ki = hatKiAkzent(uc);
  const abschnitte = useMemo(() => erzaehlAbschnitte(uc), [uc]);
  const startup = uc.startupPartner || uc.loesung || '';
  const partnerZeile = [uc.unternehmen, startup].filter((s) => s && s.trim()).join(' × ');

  // Hintergrund sperren und beim Schließen den alten Wert zurückgeben.
  useEffect(() => {
    const alt = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = alt;
    };
  }, []);

  // Rückfokus beim Schließen: auslösendes Element, sonst die Überschrift der Übersicht.
  useEffect(() => {
    return () => {
      const ziel =
        vorherAktiv && vorherAktiv !== document.body && document.contains(vorherAktiv)
          ? vorherAktiv
          : document.querySelector<HTMLElement>(`[${UEBERSICHT_UEBERSCHRIFT_ATTR}]`);
      ziel?.focus({ preventScroll: true });
    };
  }, [vorherAktiv]);

  // „Bewegung reduzieren“ verfolgen.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUZIERT_QUERY);
    const beiAenderung = () => setReduziert(mq.matches);
    mq.addEventListener?.('change', beiAenderung);
    return () => mq.removeEventListener?.('change', beiAenderung);
  }, []);

  // Beim Öffnen und bei jedem Wechsel des Use Case: nach oben, Fahrt auf Anfang, Menü zu, Fokus auf die Überschrift.
  useEffect(() => {
    if (seiteRef.current) seiteRef.current.scrollTop = 0;
    fortschritt.current = 0;
    setMenueOffen(false);
    setLoeschenFrage(false);
    setKopiertHinweis(false);
    ueberschriftRef.current?.focus({ preventScroll: true });
  }, [uc.id]);

  // Hinweis „kopiert“ nach kurzer Zeit ausblenden.
  useEffect(() => {
    if (!kopiertHinweis) return;
    const t = window.setTimeout(() => setKopiertHinweis(false), 2200);
    return () => window.clearTimeout(t);
  }, [kopiertHinweis]);

  const menueSchliessen = useCallback((fokusZurueck: boolean) => {
    setMenueOffen(false);
    setLoeschenFrage(false);
    if (fokusZurueck) menueKnopfRef.current?.focus();
  }, []);

  // Esc: zuerst das Menü, nie bei offenem Modal, sonst schließt die Seite.
  useEffect(() => {
    const beiTaste = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (menueOffenRef.current) {
        e.preventDefault();
        menueSchliessen(true);
        return;
      }
      const seite = seiteRef.current;
      const modalOffen = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(
        (d) => d !== seite && !seite?.contains(d),
      );
      if (modalOffen) return;
      e.preventDefault();
      onSchliessenRef.current();
    };
    window.addEventListener('keydown', beiTaste);
    return () => window.removeEventListener('keydown', beiTaste);
  }, [menueSchliessen]);

  // Menü: Klick daneben schließt, beim Öffnen Fokus auf den ersten Eintrag.
  useEffect(() => {
    if (!menueOffen) return;
    menueRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const beiKlick = (e: MouseEvent) => {
      const ziel = e.target as Node;
      if (menueRef.current?.contains(ziel) || menueKnopfRef.current?.contains(ziel)) return;
      menueSchliessen(false);
    };
    document.addEventListener('mousedown', beiKlick);
    return () => document.removeEventListener('mousedown', beiKlick);
  }, [menueOffen, menueSchliessen]);

  // Nach der Löschfrage den Fokus auf „Nein“ setzen, damit er nicht verloren geht.
  useEffect(() => {
    if (loeschenFrage) menueRef.current?.querySelector<HTMLElement>('[data-loeschen-nein]')?.focus();
  }, [loeschenFrage]);

  // Scroll-Fortschritt: kein setState, nur die Referenz für die Bühne.
  const beiScroll = () => {
    const seite = seiteRef.current;
    const arbeit = arbeitsRef.current;
    if (!seite || !arbeit) return;
    const oberkante = arbeit.getBoundingClientRect().top - seite.getBoundingClientRect().top + seite.scrollTop;
    fortschritt.current = scrollFortschritt(seite.scrollTop, 0, oberkante - seite.clientHeight);
  };

  const menueTasten = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab') return;
    if (e.key === 'Tab') {
      e.preventDefault();
      menueSchliessen(true);
      return;
    }
    const eintraege = [...(menueRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    if (!eintraege.length) return;
    e.preventDefault();
    const i = eintraege.indexOf(document.activeElement as HTMLElement);
    const n = e.key === 'ArrowDown' ? (i + 1) % eintraege.length : (i - 1 + eintraege.length) % eintraege.length;
    eintraege[n].focus();
  };

  const kopieren = () => {
    menueSchliessen(true);
    kopiereSteckbrief(uc).then(() => setKopiertHinweis(true), () => undefined);
  };

  const exportieren = () => {
    menueSchliessen(true);
    exportiereSteckbriefMarkdown(uc);
  };

  const menueEintrag =
    'w-full flex items-center gap-2 px-3 py-2 text-left text-sm rounded-md text-zs-blau-schwarz hover:bg-zinc-100 focus:bg-zinc-100 outline-none cursor-pointer';

  return createPortal(
    <div
      ref={seiteRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titelId}
      onScroll={beiScroll}
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-canvas text-zs-blau-schwarz"
    >
      {/* Bühne: klebt im Hintergrund, der Inhalt scrollt darüber. */}
      <div className="sticky top-0 h-[100dvh] w-full" aria-hidden="true">
        <AnlagenBuehne typ={typ} ki={ki} fortschritt={fortschritt} reduziert={reduziert} className="h-full w-full" />
        {/* leichte Aufhellung unten links, damit der Titel auf jeder Szene lesbar bleibt */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#F6F5F2]/90 via-[#F6F5F2]/25 to-transparent" />
      </div>

      <div className="relative -mt-[100dvh]">
        {/* ── Feste Leiste ── */}
        <div className="sticky top-0 z-20 h-14 flex items-center gap-3 px-3 sm:px-5 bg-white/75 backdrop-blur-md border-b border-zinc-200/70">
          <button
            type="button"
            onClick={onSchliessen}
            aria-label="Zurück zur Use-Case-Übersicht"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold text-zs-blau-schwarz hover:bg-zinc-100 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Zurück</span>
          </button>
          <div className="min-w-0 flex-1 truncate text-sm text-zinc-600">
            <span className="hidden sm:inline">Use Case · </span>
            <span className="font-medium text-zs-blau-schwarz">{uc.titel}</span>
          </div>
          <span role="status" aria-live="polite" className="text-xs font-medium text-zs-textil-gruen-text shrink-0">
            {kopiertHinweis ? 'Steckbrief kopiert' : ''}
          </span>
          <button
            type="button"
            onClick={onBearbeiten}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-zinc-300 bg-white text-sm font-semibold text-zs-blau-schwarz hover:bg-zinc-50 cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Bearbeiten</span>
            <span className="sr-only sm:hidden">Bearbeiten</span>
          </button>
          <div className="relative shrink-0">
            <button
              ref={menueKnopfRef}
              type="button"
              aria-label="Weitere Aktionen"
              aria-haspopup="menu"
              aria-expanded={menueOffen}
              aria-controls={menueOffen ? menueId : undefined}
              onClick={() => (menueOffen ? menueSchliessen(false) : setMenueOffen(true))}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-zinc-300 bg-white text-zs-blau-schwarz hover:bg-zinc-50 cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
            {menueOffen && (
              <div
                ref={menueRef}
                id={menueId}
                role="menu"
                aria-label="Weitere Aktionen"
                onKeyDown={menueTasten}
                className="absolute right-0 top-11 w-64 p-1.5 rounded-xl bg-white border border-zinc-200 shadow-xl"
              >
                {loeschenFrage ? (
                  <div className="flex items-center justify-between gap-2 bg-red-50 p-2 rounded-lg border border-red-200">
                    <span className="text-xs text-red-700 font-bold">Löschen?</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onLoeschen}
                        className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition cursor-pointer"
                      >
                        Ja
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-loeschen-nein
                        onClick={() => setLoeschenFrage(false)}
                        className="px-2.5 py-1 rounded-md bg-zinc-200 text-zinc-700 text-xs font-bold hover:bg-zinc-300 transition cursor-pointer"
                      >
                        Nein
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button type="button" role="menuitem" onClick={kopieren} className={menueEintrag}>
                      <Copy className="w-4 h-4 text-zinc-500" aria-hidden="true" /> Steckbrief kopieren
                    </button>
                    <button type="button" role="menuitem" onClick={exportieren} className={menueEintrag}>
                      <Download className="w-4 h-4 text-zinc-500" aria-hidden="true" /> Als Markdown exportieren
                    </button>
                    <div className="my-1 border-t border-zinc-100" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setLoeschenFrage(true)}
                      className={`${menueEintrag} text-red-700 hover:bg-red-50 focus:bg-red-50`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" /> Löschen
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Titelblock: erster Bildschirm, unten links ── */}
        <header className="min-h-[calc(100dvh-3.5rem)] flex flex-col justify-end px-5 sm:px-10 lg:px-16 pb-10 sm:pb-14">
          <div className="max-w-4xl space-y-4">
            <div className="flex flex-wrap gap-2">
              {uc.branche && <Chip>{uc.branche}</Chip>}
              {uc.batch && <Chip>{uc.batch}</Chip>}
              {uc.status && <Chip className="text-[#2a7060]">{uc.status}</Chip>}
              {uc.reifegrad && <Chip className="font-mono text-zs-blau-schwarz">{uc.reifegrad}</Chip>}
            </div>
            <h1
              id={titelId}
              ref={ueberschriftRef}
              tabIndex={-1}
              className="font-display font-semibold text-3xl sm:text-5xl lg:text-6xl leading-[1.05] tracking-tight text-zs-blau-schwarz break-words hyphens-auto outline-none [text-shadow:0_0_24px_rgba(246,245,242,0.95),0_0_6px_rgba(246,245,242,0.8)]"
            >
              {uc.titel}
            </h1>
            <p className="text-sm sm:text-base text-zinc-700 flex flex-wrap gap-x-3 gap-y-1">
              {partnerZeile && <span className="font-medium break-words">{partnerZeile}</span>}
              <span className="tabular-nums">Erfolg {uc.erfolgswahrscheinlichkeit} %</span>
            </p>
          </div>
          <div className="mt-8 text-xs font-medium text-zinc-500 self-end" aria-hidden="true">
            ↓ scrollen
          </div>
        </header>

        {/* ── Erzählabschnitte ── */}
        {abschnitte.map((a, i) => (
          <section
            key={a.schluessel}
            aria-labelledby={`${titelId}-${a.schluessel}`}
            className={`min-h-[100dvh] flex items-center px-4 sm:px-10 lg:px-16 py-16 ${i % 2 === 0 ? 'lg:justify-start' : 'lg:justify-end'}`}
          >
            <div className="w-full lg:max-w-xl bg-white/70 backdrop-blur-md rounded-2xl shadow-xl border border-white/60 p-6 sm:p-8 space-y-3">
              <div className="text-xs font-medium text-zinc-500 tabular-nums">
                {String(i + 1).padStart(2, '0')} / {String(abschnitte.length).padStart(2, '0')}
              </div>
              <h2 id={`${titelId}-${a.schluessel}`} className="font-display font-semibold text-2xl text-zs-blau-schwarz">
                {a.titel}
              </h2>
              {a.schluessel === 'partner' ? (
                <PartnerBoxen uc={uc} />
              ) : (
                <p className="text-base leading-relaxed text-zinc-800 whitespace-pre-line break-words">{a.text}</p>
              )}
            </div>
          </section>
        ))}

        {/* ── Arbeitsbereich ── */}
        <section
          ref={arbeitsRef}
          aria-labelledby={arbeitsTitelId}
          className="relative min-h-[100dvh] bg-[#F6F5F2]/85 backdrop-blur-xl border-t border-white/60 shadow-[0_-12px_40px_rgba(4,20,34,0.08)] px-4 sm:px-10 lg:px-16 py-10 sm:py-14"
        >
          <div className="max-w-6xl mx-auto space-y-6">
            <h2 id={arbeitsTitelId} className="scroll-mt-20 font-display font-semibold text-2xl text-zs-blau-schwarz">
              Arbeitsbereich
            </h2>
            {arbeitsbereich}
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
