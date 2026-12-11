import { forwardRef, useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { transitionBase } from '../../motion';

/**
 * Bausteine für Listen, die nicht springen.
 *
 * Neue Einträge blenden kurz ein, gelöschte blenden aus, und die übrigen
 * rutschen weich an ihren neuen Platz. Animiert werden nur opacity und
 * transform. „Bewegung reduzieren“ greift über MotionConfig in main.tsx.
 *
 * Verwendung:
 *   <ul className="relative ...">
 *     <AnimatePresence initial={false} mode="popLayout">
 *       {liste.map((x) => <ListenEintrag key={x.id}>…</ListenEintrag>)}
 *     </AnimatePresence>
 *   </ul>
 *
 * Der Elterncontainer braucht `relative`, weil mode="popLayout" den
 * ausblendenden Eintrag absolut positioniert.
 */
const eintragBewegung = {
  layout: 'position' as const,
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98 },
  transition: transitionBase,
};

export const ListenEintrag = forwardRef<HTMLDivElement, HTMLMotionProps<'div'>>(function ListenEintrag(props, ref) {
  return <motion.div ref={ref} {...eintragBewegung} {...props} />;
});

/**
 * Wie ListenEintrag, als <li>. Für natives Drag & Drop `onDragStartCapture`
 * statt `onDragStart` verwenden: motion belegt `onDragStart` für eigene Gesten.
 */
export const ListenEintragLi = forwardRef<HTMLLIElement, HTMLMotionProps<'li'>>(function ListenEintragLi(props, ref) {
  return <motion.li ref={ref} {...eintragBewegung} {...props} />;
});

/** Liste mit Ein-/Ausblenden; nach dem ersten Zeichnen ohne Startanimation. */
export function BewegteListe({ children }: { children: ReactNode }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {children}
    </AnimatePresence>
  );
}

/**
 * Kurzes Feedback beim Abhaken: Das Symbol wächst beim Wechsel von 60 % auf
 * 100 %. Beim ersten Zeichnen keine Animation.
 *
 * Bewusst als CSS-Animation: motion gibt `initial={false}` einer umgebenden
 * AnimatePresence an alle verschachtelten Elemente weiter, der Haken würde in
 * Listen sonst nie animieren. „Bewegung reduzieren“ greift über index.css.
 */
export function Haken({ an, children }: { an: boolean; children: ReactNode }) {
  const erstesZeichnen = useRef(true);
  useEffect(() => {
    erstesZeichnen.current = false;
  }, []);
  return (
    <span key={an ? 'an' : 'aus'} className={`inline-flex ${erstesZeichnen.current ? '' : 'animate-haken'}`}>
      {children}
    </span>
  );
}

export type KnopfZustand = 'ruhe' | 'laeuft' | 'fertig';

/**
 * Symbol eines Knopfs mit Ladezustand: Ruhe zeigt das eigene Symbol, „laeuft“
 * einen drehenden Kreis, „fertig“ kurz einen Haken.
 */
export function ZustandsSymbol({ zustand, children, groesse = 'w-3.5 h-3.5' }: { zustand: KnopfZustand; children: ReactNode; groesse?: string }) {
  return (
    <Haken an={zustand === 'fertig'}>
      {zustand === 'laeuft' ? (
        <Loader2 className={`${groesse} animate-spin`} aria-hidden="true" />
      ) : zustand === 'fertig' ? (
        <Check className={`${groesse} text-emerald-600`} aria-hidden="true" />
      ) : (
        children
      )}
    </Haken>
  );
}
