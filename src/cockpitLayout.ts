/**
 * Anordnung der Cockpit-Fenster im Raster (reine Funktionen, testbar).
 * Das Raster füllt sich Zeile für Zeile von links nach rechts. Ein halbes Fenster,
 * das allein in seiner Zeile stünde, wird auf volle Breite gezogen – so entstehen keine Lücken.
 */
export type Breite = 'halb' | 'voll';
export type Richtung = 'links' | 'rechts' | 'hoch' | 'runter';

export interface Platz {
  id: string;
  zeile: number;
  spalte: number;
  span: 1 | 2;
}

export function rasterLayout(ids: string[], breite: (id: string) => Breite, spalten: 1 | 2): Platz[] {
  if (spalten === 1) return ids.map((id, i) => ({ id, zeile: i, spalte: 0, span: 1 }));
  const out: Platz[] = [];
  let zeile = 0;
  let spalte = 0;
  ids.forEach((id, i) => {
    if (breite(id) === 'voll') {
      out.push({ id, zeile, spalte: 0, span: 2 });
      zeile += 1;
      spalte = 0;
      return;
    }
    if (spalte === 0) {
      const naechstes = ids[i + 1];
      if (naechstes === undefined || breite(naechstes) === 'voll') {
        out.push({ id, zeile, spalte: 0, span: 2 });
        zeile += 1;
      } else {
        out.push({ id, zeile, spalte: 0, span: 1 });
        spalte = 1;
      }
      return;
    }
    out.push({ id, zeile, spalte: 1, span: 1 });
    zeile += 1;
    spalte = 0;
  });
  return out;
}

const tausche = (liste: string[], a: number, b: number) => {
  const neu = [...liste];
  [neu[a], neu[b]] = [neu[b], neu[a]];
  return neu;
};

/** Ziel einer Verschiebung oder null, wenn es in diese Richtung nicht weitergeht. */
export function zielVon(reihenfolge: string[], layout: Platz[], id: string, richtung: Richtung): string | null {
  const i = reihenfolge.indexOf(id);
  if (i < 0) return null;
  if (richtung === 'links') return i > 0 ? reihenfolge[i - 1] : null;
  if (richtung === 'rechts') return i < reihenfolge.length - 1 ? reihenfolge[i + 1] : null;
  const p = layout.find((x) => x.id === id);
  if (!p) return null;
  const zeile = p.zeile + (richtung === 'hoch' ? -1 : 1);
  const kandidaten = layout.filter((x) => x.zeile === zeile);
  if (!kandidaten.length) return null;
  const mitte = p.span === 2 ? 0 : p.spalte;
  const treffer = kandidaten.find((x) => x.spalte <= mitte && mitte < x.spalte + x.span) ?? kandidaten[0];
  return treffer.id;
}

/** Verschiebt ein Fenster um eine Position (links/rechts) oder eine Zeile (hoch/runter) durch Tausch. */
export function verschiebe(reihenfolge: string[], layout: Platz[], id: string, richtung: Richtung): string[] {
  const ziel = zielVon(reihenfolge, layout, id, richtung);
  if (!ziel) return reihenfolge;
  return tausche(reihenfolge, reihenfolge.indexOf(id), reihenfolge.indexOf(ziel));
}

/** Ziehen & Ablegen: das gezogene Fenster nimmt den Platz des Ziels ein, die anderen rücken nach. */
export function verschiebeAuf(reihenfolge: string[], id: string, zielId: string): string[] {
  const von = reihenfolge.indexOf(id);
  const nach = reihenfolge.indexOf(zielId);
  if (von < 0 || nach < 0 || von === nach) return reihenfolge;
  const neu = reihenfolge.filter((x) => x !== id);
  neu.splice(nach, 0, id);
  return neu;
}

/**
 * Bringt eine gespeicherte Reihenfolge in Form: unbekannte und doppelte Einträge fallen weg,
 * neu hinzugekommene Fenster stehen hinter ihrem Vorgänger aus der Standardreihenfolge.
 */
export function normalisiere(gespeichert: unknown, standard: string[]): string[] {
  const bekannt = new Set(standard);
  const liste = Array.isArray(gespeichert) ? gespeichert.filter((x): x is string => typeof x === 'string' && bekannt.has(x)) : [];
  const out = [...new Set(liste)];
  standard.forEach((id, i) => {
    if (out.includes(id)) return;
    const vorgaenger = standard.slice(0, i).reverse().find((v) => out.includes(v));
    out.splice(vorgaenger ? out.indexOf(vorgaenger) + 1 : 0, 0, id);
  });
  return out;
}

/** Schreibt die neue Reihenfolge der sichtbaren Fenster zurück; ausgeblendete behalten ihren Platz. */
export function ersetzeSichtbare(alle: string[], sichtbarNeu: string[]): string[] {
  const sichtbar = new Set(sichtbarNeu);
  let k = 0;
  return alle.map((id) => (sichtbar.has(id) ? sichtbarNeu[k++] : id));
}
