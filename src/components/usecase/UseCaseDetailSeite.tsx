import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Box, FileText, MoreHorizontal, Pencil, Copy, Download, Trash2 } from 'lucide-react';
import { PartnerBoxen } from './UseCasePartnerBoxen';
import type { UseCase } from '../../types';
import { AnlagenBuehne } from '../../usecase3d/AnlagenBuehne';
import { anlageFuer, hatKiAkzent } from '../../usecase3d/anlagen';
import { PLATZHALTER_UNTERNEHMEN, erzaehlAbschnitte, scrollFortschritt } from '../../usecase3d/abschnitte';
import { exportiereSteckbriefMarkdown, kopiereSteckbrief } from './steckbriefAktionen';

export interface UseCaseDetailSeiteProps {
  uc: UseCase;
  onSchliessen(): void;
  onBearbeiten(e: React.MouseEvent): void;
  onLoeschen(): void;
  arbeitsbereich: React.ReactNode;
  /** Beim Öffnen direkt an diese Stelle springen statt an den Anfang (Kachel-Knopf „Steckbrief“). */
  startAnker?: 'steckbrief';
}

/** Markiert Sprungziele im Arbeitsbereich, z. B. `data-anker="steckbrief"`. */
export const ANKER_ATTR = 'data-anker';

/** Abstand eines Sprungziels zur Oberkante: Höhe der festen Leiste plus Luft. */
const ANKER_ABSTAND = 80;

/** Fallback für den Rückfokus: die Überschrift der Use-Case-Übersicht. */
export const UEBERSICHT_UEBERSCHRIFT_ATTR = 'data-usecase-uebersicht';

const REDUZIERT_QUERY = '(prefers-reduced-motion: reduce)';

/** Fokussierbare Elemente für die Fokusfalle (wie im Obsidian-Dialog). */
const FOKUSSIERBAR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Ob über der Seite ein anderer modaler Dialog offen ist (Formular, Suche …). */
function anderesModalOffen(seite: HTMLElement | null): boolean {
  return [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some((d) => d !== seite && !seite?.contains(d));
}

function bewegungReduziert(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUZIERT_QUERY).matches;
}

function Chip({ children, className = 'text-zs-blau-schwarz' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`px-2.5 py-1 rounded-md text-xs font-semibold bg-white/80 backdrop-blur-sm print:backdrop-blur-none border border-zinc-200/80 ${className}`}>
      {children}
    </span>
  );
}

/** Ansicht der Detailseite: 3D-Anlage mit Scroll-Geschichte oder reiner Steckbrief (Texte, ohne Szene). */
export type Ansicht = '3d' | 'steckbrief';

const ANSICHTEN: { wert: Ansicht; label: string; Icon: typeof Box }[] = [
  { wert: 'steckbrief', label: 'Steckbrief', Icon: FileText },
  { wert: '3d', label: '3D-Ansicht', Icon: Box },
];

/**
 * Zweiteiliger Schieberegler (Radiogruppe): Der Balken gleitet zur gewählten Seite.
 * Pfeiltasten wechseln die Auswahl, wie bei einer Radiogruppe üblich.
 */
export function AnsichtSchieber({ wert, onWechsel }: { wert: Ansicht; onWechsel(neu: Ansicht): void }) {
  const index = ANSICHTEN.findIndex((a) => a.wert === wert);
  const beiTaste = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const n =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? ANSICHTEN.length - 1
          : (index + (e.key === 'ArrowRight' ? 1 : -1) + ANSICHTEN.length) % ANSICHTEN.length;
    onWechsel(ANSICHTEN[n].wert);
    // Fokus folgt der Auswahl, sonst bleibt er auf dem alten Feld.
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[n]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Ansicht wählen"
      className="relative grid grid-cols-2 h-9 p-0.5 rounded-lg bg-zinc-200/70 shrink-0"
    >
      <span
        aria-hidden="true"
        className="absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-md bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ transform: index === 0 ? 'translateX(0)' : 'translateX(100%)' }}
      />
      {ANSICHTEN.map(({ wert: w, label, Icon }) => {
        const aktiv = w === wert;
        return (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={aktiv}
            tabIndex={aktiv ? 0 : -1}
            aria-label={label}
            onClick={() => onWechsel(w)}
            onKeyDown={beiTaste}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
              aktiv ? 'text-zs-blau-schwarz' : 'text-zinc-600 hover:text-zs-blau-schwarz'
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Vollbild-Detailseite eines Use Case: 3D-Anlage im Hintergrund, Titelblock, Erzählabschnitte
 * und darunter der Arbeitsbereich. Wechselt `uc` bei offener Seite, bleibt die Bühne bestehen;
 * die Seite springt dann nach oben und setzt ihren eigenen Zustand zurück.
 */
export function UseCaseDetailSeite({ uc, onSchliessen, onBearbeiten, onLoeschen, arbeitsbereich, startAnker }: UseCaseDetailSeiteProps) {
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
  /** Arbeitsbereich füllt den Bildschirm: die Szene ist ganz verdeckt. Ändert sich nur an der Schwelle. */
  const [arbeitDeckt, setArbeitDeckt] = useState(false);
  /** Ein Modal (Formular, Suche) liegt über der Seite. */
  const [modalDarueber, setModalDarueber] = useState(false);
  /** Ansicht per Schieberegler: Standard ist die 3D-Ansicht. */
  const [ansicht, setAnsicht] = useState<Ansicht>('3d');
  const szeneSichtbar = ansicht === '3d';

  const menueOffenRef = useRef(menueOffen);
  menueOffenRef.current = menueOffen;
  const onSchliessenRef = useRef(onSchliessen);
  onSchliessenRef.current = onSchliessen;

  const typ = anlageFuer(uc);
  const ki = hatKiAkzent(uc);
  const abschnitte = useMemo(() => erzaehlAbschnitte(uc), [uc]);
  const startup = uc.startupPartner || uc.loesung || '';
  // Der Formular-Platzhalter „Noch nicht definiert“ ist kein Partner und erscheint nicht in der Titelzeile.
  const unternehmen = uc.unternehmen?.trim() === PLATZHALTER_UNTERNEHMEN ? '' : uc.unternehmen;
  const partnerZeile = [unternehmen, startup].filter((s) => s && s.trim()).join(' × ');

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

  // Beim Öffnen und bei jedem Wechsel des Use Case: nach oben (oder zum Start-Anker), Fahrt auf Anfang,
  // Menü zu, Fokus auf die Überschrift (bzw. auf die Überschrift am Anker).
  useEffect(() => {
    const seite = seiteRef.current;
    fortschritt.current = 0;
    setMenueOffen(false);
    setLoeschenFrage(false);
    setKopiertHinweis(false);
    const anker = startAnker ? seite?.querySelector<HTMLElement>(`[${ANKER_ATTR}="${startAnker}"]`) : null;
    if (seite && anker) {
      seite.scrollTop = anker.getBoundingClientRect().top - seite.getBoundingClientRect().top + seite.scrollTop - ANKER_ABSTAND;
      beiScroll();
      (anker.querySelector<HTMLElement>('[tabindex="-1"]') ?? anker).focus({ preventScroll: true });
      return;
    }
    if (seite) seite.scrollTop = 0;
    ueberschriftRef.current?.focus({ preventScroll: true });
    // beiScroll liest nur Refs; der Effekt soll nur bei neuem Use Case oder Anker laufen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uc.id, startAnker]);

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
      if (anderesModalOffen(seiteRef.current)) return;
      e.preventDefault();
      onSchliessenRef.current();
    };
    window.addEventListener('keydown', beiTaste);
    return () => window.removeEventListener('keydown', beiTaste);
  }, [menueSchliessen]);

  // Fokusfalle: Tab bleibt in der Seite (aria-modal). Liegt ein Modal oder die Suche darüber, kümmert sich
  // jenes um den Fokus. Steht der Fokus außerhalb (z. B. auf body, nachdem ein Modal geschlossen wurde),
  // holt Tab ihn an den Anfang bzw. Shift+Tab ans Ende der Seite zurück. Kein `inert` auf #root,
  // denn die globale Suche wird dort gerendert.
  useEffect(() => {
    const beiTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      const seite = seiteRef.current;
      if (!seite || anderesModalOffen(seite)) return;
      const liste = [...seite.querySelectorAll<HTMLElement>(FOKUSSIERBAR)].filter(
        (x) => x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden',
      );
      if (!liste.length) return;
      const erstes = liste[0];
      const letztes = liste[liste.length - 1];
      const aktiv = document.activeElement;
      if (!aktiv || !seite.contains(aktiv)) {
        e.preventDefault();
        (e.shiftKey ? letztes : erstes).focus();
      } else if (e.shiftKey && (aktiv === erstes || aktiv === seite)) {
        e.preventDefault();
        letztes.focus();
      } else if (!e.shiftKey && aktiv === letztes) {
        e.preventDefault();
        erstes.focus();
      }
    };
    window.addEventListener('keydown', beiTab);
    return () => window.removeEventListener('keydown', beiTab);
  }, []);

  // Modal über der Seite (Formular, Suche): die Szene ist verdeckt, die Bühne pausiert.
  useEffect(() => {
    const pruefe = () => setModalDarueber(anderesModalOffen(seiteRef.current));
    pruefe();
    const beobachter = new MutationObserver(pruefe);
    beobachter.observe(document.body, { childList: true, subtree: true });
    return () => beobachter.disconnect();
  }, []);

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
    const abstand = arbeit.getBoundingClientRect().top - seite.getBoundingClientRect().top;
    const oberkante = abstand + seite.scrollTop;
    fortschritt.current = scrollFortschritt(seite.scrollTop, 0, oberkante - seite.clientHeight);
    // Erreicht der Arbeitsbereich die Oberkante, deckt er die Szene ganz ab. setState nur an der Schwelle
    // (gleicher Wert → React rendert nicht neu).
    setArbeitDeckt(abstand <= 0);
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

  // Ansicht wechseln: nach oben, damit die neue Ansicht von Anfang an sichtbar ist.
  const ansichtWechseln = (neu: Ansicht) => {
    if (neu === ansicht) return;
    if (seiteRef.current) seiteRef.current.scrollTop = 0;
    setAnsicht(neu);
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
      data-usecase-detailseite=""
      role="dialog"
      aria-modal="true"
      aria-labelledby={titelId}
      onScroll={beiScroll}
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-canvas text-zs-blau-schwarz print:static print:overflow-visible print:bg-white"
    >
      {/* Bühne: klebt im Hintergrund, der Inhalt scrollt darüber. */}
      {/* Bei Steckbrief-Ansicht ausgeblendet: die Bühne bleibt eingehängt, pausiert und baut beim Zurückschalten nichts neu auf. */}
      <div className={`sticky top-0 h-[100dvh] w-full print:hidden ${szeneSichtbar ? '' : 'hidden'}`} aria-hidden="true">
        <AnlagenBuehne
          typ={typ}
          ki={ki}
          fortschritt={fortschritt}
          reduziert={reduziert}
          verdeckt={!szeneSichtbar || arbeitDeckt || modalDarueber}
          className="h-full w-full"
        />
        {/* leichte Aufhellung unten links, damit der Titel auf jeder Szene lesbar bleibt */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#F6F5F2]/90 via-[#F6F5F2]/25 via-40% to-transparent to-75%" />
      </div>

      <div className={`relative print:mt-0 ${szeneSichtbar ? '-mt-[100dvh]' : ''}`}>
        {/* ── Feste Leiste ── */}
        <div className="print:hidden sticky top-0 z-20 h-14 flex items-center gap-3 px-3 sm:px-5 bg-white/75 backdrop-blur-md border-b border-zinc-200/70">
          <button
            type="button"
            onClick={onSchliessen}
            aria-label="Zurück zur Use-Case-Übersicht"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold text-zs-blau-schwarz hover:bg-zinc-100 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Zurück</span>
          </button>
          <AnsichtSchieber wert={ansicht} onWechsel={ansichtWechseln} />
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
        {/* overflow-x-clip: der Schleier ragt seitlich über den Rand, darf aber keine waagrechte Scrollleiste erzeugen (Telefon). */}
        <div
          className={`overflow-x-clip flex flex-col px-5 sm:px-10 lg:px-16 print:min-h-0 print:p-0 print:pb-4 ${
            szeneSichtbar ? 'min-h-[calc(100dvh-3.5rem)] justify-end pb-10 sm:pb-14' : 'pt-10 sm:pt-14 pb-6'
          }`}
        >
          <div className="relative isolate max-w-4xl space-y-4">
            {/* weicher, heller Schleier nur hinter dem Titelblock: hält den Titel auch über dunklen Anlagenteilen lesbar */}
            <div
              className="pointer-events-none absolute -inset-x-10 -inset-y-8 -z-10 rounded-[3rem] bg-[#F6F5F2]/60 blur-2xl print:hidden"
              aria-hidden="true"
            />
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
              className="font-display font-semibold text-3xl sm:text-5xl lg:text-6xl print:text-2xl leading-[1.05] tracking-tight text-zs-blau-schwarz break-words hyphens-auto outline-none [text-shadow:0_0_24px_rgba(246,245,242,0.95),0_0_6px_rgba(246,245,242,0.8)]"
            >
              {uc.titel}
            </h1>
            <p className="text-sm sm:text-base text-zinc-700 flex flex-wrap gap-x-3 gap-y-1">
              {partnerZeile && <span className="font-medium break-words">{partnerZeile}</span>}
              <span className="tabular-nums">Erfolg {uc.erfolgswahrscheinlichkeit} %</span>
            </p>
          </div>
          {szeneSichtbar && (
            <div className="mt-8 text-xs font-medium text-zinc-500 self-end print:hidden" aria-hidden="true">
              ↓ scrollen
            </div>
          )}
        </div>

        {/* ── Erzählabschnitte ── */}
        {abschnitte.map((a, i) => (
          <section
            key={a.schluessel}
            aria-labelledby={`${titelId}-${a.schluessel}`}
            className={`flex items-center px-4 sm:px-10 lg:px-16 print:min-h-0 print:block print:p-0 print:py-2 print:break-inside-avoid ${
              szeneSichtbar ? 'min-h-[100dvh] py-16' : 'py-6'
            } ${i % 2 === 0 ? 'lg:justify-start' : 'lg:justify-end'} pointer-coarse:lg:justify-center`}
          >
            <div className="scroll-mt-20 w-full lg:max-w-xl pointer-coarse:lg:max-w-none bg-white/70 backdrop-blur-md rounded-2xl shadow-xl border border-white/60 p-6 sm:p-8 space-y-3 print:max-w-none print:bg-white print:backdrop-blur-none print:shadow-none print:border-zinc-300 print:p-3">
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
          className={`relative ${szeneSichtbar ? 'min-h-[100dvh]' : ''} bg-[#F6F5F2]/85 backdrop-blur-xl border-t border-white/60 shadow-[0_-12px_40px_rgba(4,20,34,0.08)] px-4 sm:px-10 lg:px-16 py-10 sm:py-14 print:min-h-0 print:bg-white print:backdrop-blur-none print:shadow-none print:border-0 print:p-0 print:pt-4`}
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
