import type { UseCase } from '../types';

export type AnlagenTyp =
  | 'recycling-reaktor'
  | 'papiermaschine'
  | 'webmaschine-inspektion'
  | 'roboterzelle-walze'
  | 'h2-kessel'
  | 'beschichtungsanlage'
  | 'waermespeicher'
  | 'batteriespeicher';

export const ANLAGEN_TYPEN: readonly AnlagenTyp[] = [
  'recycling-reaktor',
  'papiermaschine',
  'webmaschine-inspektion',
  'roboterzelle-walze',
  'h2-kessel',
  'beschichtungsanlage',
  'waermespeicher',
  'batteriespeicher',
];

export const ANLAGEN_NAME: Record<AnlagenTyp, string> = {
  'recycling-reaktor': 'Recycling-Reaktor',
  'papiermaschine': 'Papiermaschine',
  'webmaschine-inspektion': 'Webmaschine mit Inspektion',
  'roboterzelle-walze': 'Roboterzelle an Großwalze',
  'h2-kessel': 'Wasserstoff-Kessel',
  'beschichtungsanlage': 'Beschichtungsanlage',
  'waermespeicher': 'Wärmespeicher',
  'batteriespeicher': 'Batteriespeicher',
};

export function istAnlagenTyp(x: unknown): x is AnlagenTyp {
  return typeof x === 'string' && (ANLAGEN_TYPEN as readonly string[]).includes(x);
}

/** Reihenfolge ist maßgeblich: der erste Treffer gewinnt. */
const STICHWORTE: ReadonlyArray<readonly [AnlagenTyp, readonly string[]]> = [
  ['recycling-reaktor', ['recycling']],
  ['h2-kessel', ['wasserstoff', 'h2', 'h₂']],
  ['waermespeicher', ['abwärme', 'wärmespeicher', 'hochtemperatur', 'prozesswärme']],
  ['batteriespeicher', ['batterie', 'peak-shaving', 'stromnetz']],
  ['beschichtungsanlage', ['beschichtung', 'barriere']],
  ['roboterzelle-walze', ['roboter', 'robotik', 'walzenbearbeitung', 'automation']],
  ['webmaschine-inspektion', ['inspektion', 'qualitätsprüfung', 'qualitätsüberwachung', 'gewebe', 'vlies']],
];

const BRANCHE_RUECKFALL: Record<string, AnlagenTyp> = {
  Papier: 'papiermaschine',
  Textil: 'webmaschine-inspektion',
  Chemie: 'recycling-reaktor',
  Energie: 'batteriespeicher',
};

export function anlageAutomatisch(u: Pick<UseCase, 'titel' | 'thema' | 'branche'>): AnlagenTyp {
  const text = `${u.titel ?? ''} ${u.thema ?? ''}`.toLowerCase();
  for (const [typ, woerter] of STICHWORTE) {
    if (woerter.some(w => text.includes(w))) return typ;
  }
  return BRANCHE_RUECKFALL[u.branche] ?? 'papiermaschine';
}

export function anlageFuer(u: Pick<UseCase, 'titel' | 'thema' | 'branche' | 'anlage'>): AnlagenTyp {
  return istAnlagenTyp(u.anlage) ? u.anlage : anlageAutomatisch(u);
}

const KI_WORT = /(^|[^A-Za-zÄÖÜäöüß])KI([^A-Za-zÄÖÜäöüß]|$)/;

export function hatKiAkzent(u: Pick<UseCase, 'titel' | 'thema'>): boolean {
  const original = `${u.titel ?? ''} ${u.thema ?? ''}`;
  if (KI_WORT.test(original)) return true;
  const klein = original.toLowerCase();
  return ['künstliche intelligenz', 'chatbot', 'computer vision'].some(w => klein.includes(w));
}

export function anlagenOptionen(automatisch: AnlagenTyp): { wert: AnlagenTyp | ''; label: string }[] {
  return [
    { wert: '', label: 'Automatisch (' + ANLAGEN_NAME[automatisch] + ')' },
    ...ANLAGEN_TYPEN.map(a => ({ wert: a, label: ANLAGEN_NAME[a] })),
  ];
}
