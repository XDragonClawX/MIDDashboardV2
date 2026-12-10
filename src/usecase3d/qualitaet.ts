/** Ab dieser Breite (in CSS-Pixeln) gilt der volle Modus. */
const SPAR_BREITE = 768;

/**
 * Darstellungsqualität aus Bildschirmbreite, Zeigerart und Pixeldichte.
 * Sparmodus bei Breite < 768 px oder grobem Zeiger: Pixeldichte ≤ 1,5, keine Schattenkarte.
 * Sonst Pixeldichte ≤ 2 mit Schattenkarte.
 */
export function qualitaet(e: { breite: number; grobZeiger: boolean; dpr: number }): {
  pixelRatio: number;
  schatten: boolean;
  sparmodus: boolean;
} {
  const sparmodus = e.grobZeiger || e.breite < SPAR_BREITE;
  const dpr = Number.isFinite(e.dpr) && e.dpr > 0 ? e.dpr : 1;
  return {
    pixelRatio: Math.min(dpr, sparmodus ? 1.5 : 2),
    schatten: !sparmodus,
    sparmodus,
  };
}

/**
 * Ob die Bühne ein Bild zeichnen soll. Nur bei offener Seite und sichtbarem Tab;
 * bei reduzierter Bewegung nur, bis das erste Bild gezeichnet ist (die Bühne setzt
 * `bildGezeichnet` bei Größen- oder Szenenwechsel zurück).
 */
export function sollRendern(e: { offen: boolean; sichtbar: boolean; reduziert: boolean; bildGezeichnet: boolean }): boolean {
  if (!e.offen || !e.sichtbar) return false;
  return !e.reduziert || !e.bildGezeichnet;
}
