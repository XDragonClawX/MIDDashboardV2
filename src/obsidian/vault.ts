// Vault-Zugriff über die File System Access API (Ordner `MiD-PCT/` im gewählten Vault).
import type { VaultDatei } from './ansichten';
import { MANIFEST_PFAD } from './abgleich';

export interface VaultZugriff {
  lesen(): Promise<VaultDatei[]>;
  schreiben(pfad: string, inhalt: string): Promise<void>;
  verschieben(von: string, nach: string): Promise<void>;
}

const WURZEL = 'MiD-PCT';

// Pfad prüfen: relativ, `/`-getrennt, keine leeren/`.`/`..`-Segmente.
function pruefePfad(pfad: string): string[] {
  const teile = pfad.split('/');
  const ungueltig =
    pfad === '' ||
    pfad.includes('\\') ||
    /^[A-Za-z]:/.test(pfad) ||
    teile.some((t) => t === '' || t === '.' || t === '..');
  if (ungueltig) throw new Error(`Ungültiger Pfad: ${pfad}`);
  return teile;
}

const istLesbar = (pfad: string) => pfad.endsWith('.md') || pfad.endsWith('.base') || pfad === MANIFEST_PFAD;
const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mitWiederholung(fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch {
    await warte(500);
    await fn();
  }
}

export function vaultAusHandle(wurzel: FileSystemDirectoryHandle): VaultZugriff {
  const basis = () => wurzel.getDirectoryHandle(WURZEL, { create: true });

  async function ordner(teile: string[], anlegen: boolean): Promise<FileSystemDirectoryHandle> {
    let h = await basis();
    for (const t of teile) h = await h.getDirectoryHandle(t, { create: anlegen });
    return h;
  }

  async function sammle(h: FileSystemDirectoryHandle, praefix: string, aus: VaultDatei[]): Promise<void> {
    for await (const [name, eintrag] of h.entries()) {
      const pfad = praefix + name;
      if (eintrag.kind === 'directory') {
        if (name.startsWith('.')) continue;
        await sammle(eintrag as FileSystemDirectoryHandle, `${pfad}/`, aus);
      } else if (istLesbar(pfad)) {
        const datei = await (eintrag as FileSystemFileHandle).getFile();
        aus.push({ pfad, inhalt: await datei.text() });
      }
    }
  }

  async function schreibeEinmal(teile: string[], inhalt: string): Promise<void> {
    const dir = await ordner(teile.slice(0, -1), true);
    const fh = await dir.getFileHandle(teile[teile.length - 1], { create: true });
    const w = await fh.createWritable();
    await w.write(inhalt);
    await w.close();
  }

  return {
    async lesen() {
      const aus: VaultDatei[] = [];
      await sammle(await basis(), '', aus);
      return aus;
    },
    async schreiben(pfad, inhalt) {
      const teile = pruefePfad(pfad);
      await mitWiederholung(() => schreibeEinmal(teile, inhalt));
    },
    async verschieben(von, nach) {
      const teileVon = pruefePfad(von);
      const teileNach = pruefePfad(nach);
      const quelle = await ordner(teileVon.slice(0, -1), false);
      const quellName = teileVon[teileVon.length - 1];
      const inhalt = await (await quelle.getFileHandle(quellName)).getFile().then((f) => f.text());
      // Ziel vorhanden? Vergleich ohne Groß-/Kleinschreibung (Windows).
      let zielOrdner: FileSystemDirectoryHandle | null = null;
      try {
        zielOrdner = await ordner(teileNach.slice(0, -1), false);
      } catch {
        zielOrdner = null;
      }
      if (zielOrdner) {
        const zielName = teileNach[teileNach.length - 1].toLowerCase();
        for await (const [name] of zielOrdner.entries()) {
          if (name.toLowerCase() === zielName) throw new Error(`Ziel existiert bereits: ${nach}`);
        }
      }
      await mitWiederholung(() => schreibeEinmal(teileNach, inhalt));
      await quelle.removeEntry(quellName);
    },
  };
}

// In-Memory-Variante für Tests; verhält sich wie die Handle-Variante.
export function speicherVault(start: VaultDatei[] = []): VaultZugriff & { dateien(): VaultDatei[] } {
  const karte = new Map<string, string>(start.map((d) => [d.pfad, d.inhalt]));
  const dateien = () => [...karte].map(([pfad, inhalt]) => ({ pfad, inhalt }));
  return {
    dateien,
    async lesen() {
      return dateien().filter((d) => istLesbar(d.pfad));
    },
    async schreiben(pfad, inhalt) {
      pruefePfad(pfad);
      karte.set(pfad, inhalt);
    },
    async verschieben(von, nach) {
      pruefePfad(von);
      pruefePfad(nach);
      const inhalt = karte.get(von);
      if (inhalt === undefined) throw new Error(`Datei fehlt: ${von}`);
      const klein = nach.toLowerCase();
      for (const pfad of karte.keys()) {
        if (pfad.toLowerCase() === klein) throw new Error(`Ziel existiert bereits: ${nach}`);
      }
      karte.set(nach, inhalt);
      karte.delete(von);
    },
  };
}

export function wirdUnterstuetzt(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.isSecureContext;
}

export async function waehleOrdner(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker!({ mode: 'readwrite', id: 'midpct-vault' });
}

// --- Gemerkter Ordner (IndexedDB), schlägt still fehl ---
const DB_NAME = 'midlight_obsidian';
const STORE = 'handles';
const SCHLUESSEL = 'vault';

function oeffneDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const anfrage = indexedDB.open(DB_NAME, 1);
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(STORE);
      anfrage.onsuccess = () => resolve(anfrage.result);
      anfrage.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function gespeicherterOrdner(): Promise<FileSystemDirectoryHandle | null> {
  const db = await oeffneDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const a = db.transaction(STORE, 'readonly').objectStore(STORE).get(SCHLUESSEL);
      a.onsuccess = () => resolve((a.result as FileSystemDirectoryHandle | undefined) ?? null);
      a.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function merkeOrdner(h: FileSystemDirectoryHandle | null): Promise<void> {
  const db = await oeffneDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      if (h) store.put(h, SCHLUESSEL);
      else store.delete(SCHLUESSEL);
      store.transaction.oncomplete = () => resolve();
      store.transaction.onerror = () => resolve();
      store.transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function hatBerechtigung(h: FileSystemDirectoryHandle, fragen: boolean): Promise<boolean> {
  try {
    const opt = { mode: 'readwrite' } as const;
    if ((await h.queryPermission?.(opt)) === 'granted') return true;
    if (!fragen) return false;
    return (await h.requestPermission?.(opt)) === 'granted';
  } catch {
    return false;
  }
}
