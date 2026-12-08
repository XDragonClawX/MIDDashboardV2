/** Stabile Kennung je Eintrag (Grundlage für den Obsidian-Abgleich). */
export const neueUid = (): string => crypto.randomUUID();

/** Vergibt fehlende oder doppelte uids; gibt dieselbe Referenz zurück, wenn nichts fehlt. */
export function ergaenzeUids<T extends { uid?: string }>(liste: T[]): T[] {
  const gesehen = new Set<string>();
  let geaendert = false;
  const neu = liste.map((e) => {
    if (e.uid && !gesehen.has(e.uid)) {
      gesehen.add(e.uid);
      return e;
    }
    geaendert = true;
    const uid = neueUid();
    gesehen.add(uid);
    return { ...e, uid };
  });
  return geaendert ? neu : liste;
}
