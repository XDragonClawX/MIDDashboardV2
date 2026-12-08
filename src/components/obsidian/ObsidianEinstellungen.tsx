import React from 'react';
import { FolderOpen, NotebookPen, Unlink } from 'lucide-react';
import type { Obsidian } from '../../obsidian/useObsidian';

const zeit = (iso?: string) => (iso ? new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '—');

const STATUS_TEXT: Record<Obsidian['status'], string> = {
  'nicht-unterstuetzt': 'Browser wird nicht unterstützt',
  'nicht-eingerichtet': 'Nicht eingerichtet',
  'freigabe-noetig': 'Freigabe nötig',
  bereit: 'Bereit',
  arbeitet: 'Arbeitet …',
};

/** Systemeinstellungen → Abschnitt „Obsidian-Abgleich“ (§4.2). */
export default function ObsidianEinstellungen({ o }: { o: Obsidian }) {
  const unterstuetzt = o.status !== 'nicht-unterstuetzt';
  const eingerichtet = unterstuetzt && o.status !== 'nicht-eingerichtet';
  const knopf =
    'px-3.5 py-2 text-xs font-bold rounded-full transition cursor-pointer flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <section className="bg-white p-6 rounded-xl border border-zinc-200 space-y-4" aria-labelledby="obsidian-einstellungen">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
        <div>
          <h3 id="obsidian-einstellungen" className="font-black text-sm text-[#041422] flex items-center gap-2">
            <NotebookPen className="w-4 h-4 text-petrol" aria-hidden="true" /> Obsidian-Abgleich
          </h3>
          <p className="text-xs text-zinc-500 font-sans mt-0.5 max-w-2xl">
            Das Dashboard schreibt und liest nur im Unterordner <code className="font-mono">MiD-PCT/</code> des gewählten
            Vault-Ordners. Laden geschieht immer mit Vorschau. Funktioniert in Chrome oder Edge.
          </p>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-zinc-50 text-zinc-700 border-zinc-200 whitespace-nowrap">
          {STATUS_TEXT[o.status]}
        </span>
      </div>

      {!unterstuetzt ? (
        <p className="text-xs text-zinc-600">Obsidian-Abgleich geht in Chrome oder Edge.</p>
      ) : (
        <>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-zinc-200">
              <dt className="text-zinc-500">Vault-Ordner</dt>
              <dd className="font-semibold text-zs-blau-schwarz mt-0.5 break-all">{o.ordnerName ?? '—'}</dd>
            </div>
            <div className="p-3 rounded-lg border border-zinc-200">
              <dt className="text-zinc-500">Zuletzt gespeichert</dt>
              <dd className="font-semibold text-zs-blau-schwarz mt-0.5">{zeit(o.zuletzt.gespeichert)}</dd>
            </div>
            <div className="p-3 rounded-lg border border-zinc-200">
              <dt className="text-zinc-500">Zuletzt geladen</dt>
              <dd className="font-semibold text-zs-blau-schwarz mt-0.5">{zeit(o.zuletzt.geladen)}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void o.einrichten()} disabled={o.status === 'arbeitet'} className={`${knopf} bg-petrol text-white hover:bg-petrol-dark`}>
              <FolderOpen className="w-4 h-4" aria-hidden="true" /> Vault-Ordner wählen …
            </button>
            {eingerichtet && (
              <button type="button" onClick={() => void o.aufheben()} disabled={o.status === 'arbeitet'} className={`${knopf} bg-zinc-100 text-zinc-700 hover:bg-zinc-200`}>
                <Unlink className="w-4 h-4" aria-hidden="true" /> Freigabe aufheben
              </button>
            )}
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-200 flex items-center justify-between gap-3">
            <div>
              <div id="obsidian-auto-label" className="text-xs font-bold text-zinc-800">Nach Änderungen automatisch speichern</div>
              <div className="text-xs text-zinc-500">
                30 Sekunden nach der letzten Änderung, nur mit bestehender Freigabe. Liegen in Obsidian ungeladene Änderungen,
                müssten Notizen archiviert werden oder ist die Abgleichsdatei unlesbar, pausiert die Automatik.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={o.auto}
              aria-labelledby="obsidian-auto-label"
              onClick={() => o.setAuto(!o.auto)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                o.auto ? 'bg-petrol text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {o.auto ? 'Aktiv' : 'Aus'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
