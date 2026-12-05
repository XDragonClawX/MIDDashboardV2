/**
 * Dateispeicher der Rechnungsablage (Light).
 * PDFs liegen im Browser (IndexedDB) und – wenn der Server läuft – zusätzlich
 * unter data/belege/<sha256>.pdf. Schlüssel ist der SHA-256 des Inhalts:
 * Dubletten werden erkannt, der Inhalt ist nachträglich nicht unbemerkt änderbar.
 */
const DB_NAME = 'midlight_belege';
const STORE = 'dateien';

function oeffne(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Kein IndexedDB verfügbar'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(modus: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await oeffne();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, modus).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function sha256Hex(daten: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', daten);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const istHash = (s: string) => /^[a-f0-9]{64}$/.test(s);

/** Legt die Datei lokal ab und lädt sie, falls möglich, auf den Server. Gibt den Hash zurück. */
export async function speichereDatei(datei: Blob): Promise<{ hash: string; aufServer: boolean }> {
  const buf = await datei.arrayBuffer();
  const hash = await sha256Hex(buf);
  await tx('readwrite', (s) => s.put(new Blob([buf], { type: datei.type || 'application/pdf' }), hash));
  let aufServer = false;
  if (location.protocol.startsWith('http')) {
    try {
      const res = await fetch(`/api/belege/${hash}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
      aufServer = res.ok;
    } catch {
      aufServer = false;
    }
  }
  return { hash, aufServer };
}

/** Lädt die Datei: zuerst lokal, sonst vom Server (und legt sie dann lokal ab). */
export async function ladeDatei(hash: string): Promise<Blob | null> {
  if (!istHash(hash)) return null;
  try {
    const lokal = await tx<Blob | undefined>('readonly', (s) => s.get(hash));
    if (lokal) return lokal;
  } catch {
    /* weiter mit Server */
  }
  if (!location.protocol.startsWith('http')) return null;
  try {
    const res = await fetch(`/api/belege/${hash}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const pdf = new Blob([await blob.arrayBuffer()], { type: 'application/pdf' });
    await tx('readwrite', (s) => s.put(pdf, hash)).catch(() => undefined);
    return pdf;
  } catch {
    return null;
  }
}

/** Entfernt die lokale Kopie (die Server-Kopie bleibt als Revisionsstand erhalten). */
export async function loescheDateiLokal(hash: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(hash)).catch(() => undefined);
}

export async function oeffneDatei(hash: string, name: string, herunterladen = false): Promise<boolean> {
  const blob = await ladeDatei(hash);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  if (herunterladen) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
