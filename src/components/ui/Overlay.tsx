import { motion, type HTMLMotionProps } from 'motion/react';
import { transitionBase, transitionSlow, DURATION, EASE_EMPHASIZED } from '../../motion';

/**
 * Gemeinsame Bausteine für Modals, Drawer und Overlays.
 * Sie müssen direkt in <AnimatePresence> stehen, damit das Ausblenden läuft:
 *
 *   <AnimatePresence>
 *     {open && (
 *       <OverlayBackdrop className="fixed inset-0 ...">
 *         <ModalPanel className="bg-white ...">…</ModalPanel>
 *       </OverlayBackdrop>
 *     )}
 *   </AnimatePresence>
 *
 * Positionierung und Farben kommen weiter über className. Die Bausteine
 * steuern nur die Bewegung. Mit MotionConfig reducedMotion="user" (App.tsx)
 * entfallen Verschiebung und Skalierung, wenn das System "Bewegung reduzieren" meldet.
 */

type DivMotionProps = HTMLMotionProps<'div'>;

/** Abdunklung: nur Deckkraft. */
export function OverlayBackdrop(props: DivMotionProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transitionBase}
      {...props}
    />
  );
}

/** Dialog: Einblenden mit leichter Skalierung, Ausblenden etwas schneller. */
export function ModalPanel(props: DivMotionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 4, transition: { duration: DURATION.fast, ease: EASE_EMPHASIZED } }}
      transition={transitionBase}
      {...props}
    />
  );
}

/** Dialog als Formular (gleiche Bewegung wie ModalPanel). */
export function ModalForm(props: HTMLMotionProps<'form'>) {
  return (
    <motion.form
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 4, transition: { duration: DURATION.fast, ease: EASE_EMPHASIZED } }}
      transition={transitionBase}
      {...props}
    />
  );
}

/** Seitenpanel von rechts. */
export function DrawerPanel(props: DivMotionProps) {
  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%', transition: { duration: DURATION.base, ease: EASE_EMPHASIZED } }}
      transition={transitionSlow}
      {...props}
    />
  );
}
