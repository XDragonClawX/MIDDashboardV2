import { ExternalLink, Rocket } from 'lucide-react';
import type { UseCase } from '../../types';

/** Die zwei Partnerboxen, Markup aus der früheren Seitenleiste. */
export function PartnerBoxen({ uc }: { uc: UseCase }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Industrieunternehmen */}
        <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200/80 space-y-1 min-w-0">
          <div className="text-xs font-medium text-zinc-500">Industrieunternehmen</div>
          <div className="font-bold text-sm text-zs-blau-schwarz break-words">{uc.unternehmen}</div>
          {uc.industrieWebsite && (
            <a
              href={uc.industrieWebsite}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-zs-textil-gruen-text hover:underline flex items-center gap-1"
            >
              <ExternalLink className="w-2.5 h-2.5" /> Website öffnen
            </a>
          )}
        </div>

        {/* Startup / Lösungspartner */}
        <div className="p-3.5 bg-[#58B49D]/5 rounded-xl border border-[#58B49D]/20 space-y-1 min-w-0">
          <div className="text-xs font-medium text-[#2a7060] flex items-center gap-1">
            <Rocket className="w-3 h-3 text-zs-textil-gruen-text" />
            Startup-Partner
          </div>
          <div className="font-bold text-sm text-zs-blau-schwarz break-words">
            {uc.startupPartner || uc.loesung || <span className="text-zinc-500 italic font-normal">In Vorbereitung</span>}
          </div>
          {uc.loesungWebsite && (
            <a
              href={uc.loesungWebsite}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-[#2a7060] hover:underline flex items-center gap-1"
            >
              <ExternalLink className="w-2.5 h-2.5" /> Startup Website
            </a>
          )}
        </div>
      </div>

      {uc.ansprechpartner && (
        <div className="text-xs font-mono text-zinc-600 bg-zinc-50/80 p-2.5 rounded-lg border border-zinc-150 break-words">
          <strong>Ansprechpartner:</strong> {uc.ansprechpartner}
        </div>
      )}
    </div>
  );
}
