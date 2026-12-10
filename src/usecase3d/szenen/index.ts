import type { AnlagenTyp } from '../anlagen';
import type { AnlagenSzene } from '../szene';
import { bauePapiermaschine } from './papiermaschine';
import { baueH2Kessel } from './h2Kessel';

const BAUER: Partial<Record<AnlagenTyp, () => AnlagenSzene>> = {
  'papiermaschine': bauePapiermaschine,
  'h2-kessel': baueH2Kessel,
};

/** Baut die Szene eines Anlagentyps. Noch fehlende Typen fallen vorübergehend auf die Papiermaschine zurück. */
export function baueSzene(typ: AnlagenTyp): AnlagenSzene {
  return (BAUER[typ] ?? bauePapiermaschine)();
}
