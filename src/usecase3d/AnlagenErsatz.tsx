import { BatteryCharging, Bot, Flame, PaintRoller, Recycle, ScanLine, ScrollText, Thermometer } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ANLAGEN_NAME } from './anlagen';
import type { AnlagenTyp } from './anlagen';

const SYMBOL: Record<AnlagenTyp, LucideIcon> = {
  'recycling-reaktor': Recycle,
  'papiermaschine': ScrollText,
  'webmaschine-inspektion': ScanLine,
  'roboterzelle-walze': Bot,
  'h2-kessel': Flame,
  'beschichtungsanlage': PaintRoller,
  'waermespeicher': Thermometer,
  'batteriespeicher': BatteryCharging,
};

interface AnlagenErsatzProps {
  typ: AnlagenTyp;
}

/**
 * Ersatzbild, wenn WebGL fehlt oder der Kontext verloren geht: dieselbe
 * Verlaufsfläche wie die Szene, ein großes Symbol und der Name der Anlage.
 */
export function AnlagenErsatz({ typ }: AnlagenErsatzProps) {
  const Symbol = SYMBOL[typ];
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-b from-zs-beige to-canvas text-petrol">
      <Symbol aria-hidden="true" className="h-24 w-24" strokeWidth={1.25} />
      <span className="font-display text-lg font-semibold text-zs-deep-teal">{ANLAGEN_NAME[typ]}</span>
    </div>
  );
}
