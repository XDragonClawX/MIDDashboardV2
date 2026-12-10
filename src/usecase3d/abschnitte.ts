import type { UseCase } from '../types';
import { getUseCaseSteckbrief } from '../utils';

export interface ErzaehlAbschnitt {
  schluessel: 'problem' | 'loesung' | 'partner' | 'stand' | 'standort';
  titel: string;
  text?: string;
}

/** So speichert das Bearbeiten-Formular ein leeres Industrieunternehmen. */
export const PLATZHALTER_UNTERNEHMEN = 'Noch nicht definiert';

function gefuellt(s: string | undefined | null): s is string {
  return typeof s === 'string' && s.trim().length > 0;
}

/** Gefüllt und nicht bloß der Platzhalter, den der Steckbrief für das leere Feld erzeugt. */
function eigenerText(s: string | undefined | null, platzhalter: string): s is string {
  return gefuellt(s) && s.trim() !== platzhalter.trim();
}

/**
 * Erzählabschnitte der Detailseite, je befülltem Feld einer.
 *
 * Die Texte kommen aus `getUseCaseSteckbrief`. Der Steckbrief füllt leere Felder mit
 * erzeugten Platzhaltern auf; diese zählen hier als leer. Maßgeblich ist darum, ob das
 * Feld am Use Case selbst gefüllt ist, und zwar nicht mit genau diesem Platzhalter
 * (das Bearbeiten-Formular füllt ihn vor, Speichern schreibt ihn in den Use Case).
 */
export function erzaehlAbschnitte(uc: UseCase): ErzaehlAbschnitt[] {
  const sb = getUseCaseSteckbrief(uc);
  const platzhalter = getUseCaseSteckbrief({
    ...uc,
    problemstellung: '',
    loesungsansatz: '',
    statusNextSteps: '',
    standortMehrwert: '',
  });
  const liste: ErzaehlAbschnitt[] = [];

  if (eigenerText(uc.problemstellung, platzhalter.problemstellung)) {
    liste.push({ schluessel: 'problem', titel: 'Problemstellung', text: sb.problemstellung });
  }

  if (eigenerText(uc.loesungsansatz, platzhalter.loesungsansatz)) {
    liste.push({ schluessel: 'loesung', titel: 'Lösungsansatz', text: sb.loesungsansatz });
  } else if (gefuellt(uc.projektbeschreibung)) {
    liste.push({ schluessel: 'loesung', titel: 'Lösungsansatz', text: uc.projektbeschreibung.trim() });
  }

  if (hatPartnerAbschnitt(uc)) {
    liste.push({ schluessel: 'partner', titel: 'Partner' });
  }

  if (eigenerText(uc.statusNextSteps, platzhalter.statusNextSteps)) {
    liste.push({ schluessel: 'stand', titel: 'Stand & nächste Schritte', text: sb.statusNextSteps });
  }

  if (eigenerText(uc.standortMehrwert, platzhalter.standortMehrwert)) {
    liste.push({ schluessel: 'standort', titel: 'Standort-Mehrwert', text: sb.standortMehrwert });
  }

  return liste;
}

/**
 * Gibt es einen Partner-Erzählabschnitt? Wenn nicht, zeigt der Arbeitsbereich die Partnerboxen,
 * damit Website-Links nicht verloren gehen.
 */
export function hatPartnerAbschnitt(uc: UseCase): boolean {
  return eigenerText(uc.unternehmen, PLATZHALTER_UNTERNEHMEN) || gefuellt(uc.startupPartner) || gefuellt(uc.loesung);
}

/**
 * Fortschritt der Kamerafahrt in [0,1] aus der Scrollposition.
 * Liegt das Ende nicht hinter dem Start, springt der Wert hinter dem Start von 0 auf 1.
 */
export function scrollFortschritt(scrollTop: number, erzaehlStart: number, erzaehlEnde: number): number {
  if (!Number.isFinite(scrollTop)) return 0;
  // Bis einschließlich Start 0 (sonst stünde die Szene schon ungescrollt am Ende).
  if (!(erzaehlEnde > erzaehlStart)) return scrollTop <= erzaehlStart ? 0 : 1;
  const t = (scrollTop - erzaehlStart) / (erzaehlEnde - erzaehlStart);
  return Math.min(1, Math.max(0, t));
}
