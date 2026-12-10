import type { AnlagenTyp } from '../anlagen';
import type { AnlagenSzene } from '../szene';
import { baueRecyclingReaktor } from './recyclingReaktor';
import { bauePapiermaschine } from './papiermaschine';
import { baueWebmaschineInspektion } from './webmaschineInspektion';
import { baueRoboterzelleWalze } from './roboterzelleWalze';
import { baueH2Kessel } from './h2Kessel';
import { baueBeschichtungsanlage } from './beschichtungsanlage';
import { baueWaermespeicher } from './waermespeicher';
import { baueBatteriespeicher } from './batteriespeicher';

const BAUER: Record<AnlagenTyp, () => AnlagenSzene> = {
  'recycling-reaktor': baueRecyclingReaktor,
  'papiermaschine': bauePapiermaschine,
  'webmaschine-inspektion': baueWebmaschineInspektion,
  'roboterzelle-walze': baueRoboterzelleWalze,
  'h2-kessel': baueH2Kessel,
  'beschichtungsanlage': baueBeschichtungsanlage,
  'waermespeicher': baueWaermespeicher,
  'batteriespeicher': baueBatteriespeicher,
};

/** Baut die Szene eines Anlagentyps; jeder Aufruf liefert eine neue, eigene Szene. */
export function baueSzene(typ: AnlagenTyp): AnlagenSzene {
  return BAUER[typ]();
}
