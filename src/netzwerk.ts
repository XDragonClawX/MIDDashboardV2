/**
 * Startups & Netzwerk (Paket C): Kohorten-Pipeline der Ökoprofit-Checkups,
 * regelbasiertes Matching Startup ↔ Industrie, Kontakthistorie.
 * Reine Funktionen, testbar ohne React.
 */
import type { OekoprofitCheckup, Partner, PartnerMatch, Task, UseCase } from './types';
import { addDaysISO } from './utils';
import { normName } from './foerderrecht';
import type { Kontakt } from './pmDaten';

// ─────────────────────────────────────────────────────────────────────────────
// 8. Kohorten-Pipeline
// ─────────────────────────────────────────────────────────────────────────────

export const PIPELINE_STUFEN = [
  { key: 'netzwerk', label: 'Startups im Netzwerk' },
  { key: 'checkup', label: 'Checkup begonnen' },
  { key: 'abgeschlossen', label: 'Checkup abgeschlossen' },
  { key: 'pitch', label: 'Pitch' },
  { key: 'kooperation', label: 'KMU-Kooperation' },
  { key: 'usecase', label: 'Use Case' },
] as const;

export type PipelineStufe = (typeof PIPELINE_STUFEN)[number]['key'];

const gleicherName = (a?: string, b?: string) => {
  const x = normName(a || '');
  const y = normName(b || '');
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

export interface CheckupFortschritt {
  checkup: OekoprofitCheckup;
  kohorte: string; // z. B. 2026-Q2
  startupPartner: Partner | null;
  kooperation: Partner | null;
  useCase: UseCase | null;
  stufe: PipelineStufe;
  /** erreichte Stufen in Reihenfolge */
  erreicht: Record<PipelineStufe, boolean>;
}

export function kohorteVon(c: OekoprofitCheckup): string {
  if (!c.termin1Datum) return 'ohne Termin';
  return `${c.termin1Datum.slice(0, 4)}-Q${Math.ceil(Number(c.termin1Datum.slice(5, 7)) / 3)}`;
}

export function checkupFortschritt(params: {
  checkups: OekoprofitCheckup[];
  partners: Partner[];
  usecases: UseCase[];
  matches: PartnerMatch[];
}): CheckupFortschritt[] {
  return params.checkups.map((c) => {
    const startupPartner = params.partners.find((p) => gleicherName(p.name, c.startupName)) ?? null;
    // Kooperation: ausdrücklich gesetzt, sonst ein bestehendes Match in der Partnerdatenbank
    let kooperation = params.partners.find((p) => p.id === c.kooperationPartnerId) ?? null;
    if (!kooperation && startupPartner) {
      const m = params.matches.find((x) => x.providerId === startupPartner.id && x.type !== 'NONE');
      kooperation = params.partners.find((p) => p.id === m?.industryId) ?? null;
    }
    const useCase =
      params.usecases.find((u) => u.id === c.useCaseId) ?? params.usecases.find((u) => gleicherName(u.startupPartner, c.startupName)) ?? null;
    const begonnen = !!c.termin1Datum || c.status !== 'Geplant';
    const erreicht: Record<PipelineStufe, boolean> = {
      netzwerk: true,
      checkup: begonnen,
      abgeschlossen: c.status === 'Abgeschlossen',
      pitch: !!c.pitchDatum || !!c.pitchEvent,
      kooperation: !!kooperation,
      usecase: !!useCase,
    };
    const stufe = [...PIPELINE_STUFEN].reverse().find((s) => erreicht[s.key])!.key;
    return { checkup: c, kohorte: kohorteVon(c), startupPartner, kooperation, useCase, stufe, erreicht };
  });
}

export function pipelineTrichter(params: {
  fortschritt: CheckupFortschritt[];
  partners: Partner[];
}): { key: PipelineStufe; label: string; anzahl: number }[] {
  const startupsImNetzwerk = params.partners.filter((p) => p.typ === 'Startup / Lösungspartner' && p.status !== 'abgelehnt').length;
  // Checkup-Startups, die nicht in der Partnerdatenbank stehen, zählen zusätzlich zum Netzwerk
  const ohnePartner = params.fortschritt.filter((f) => !f.startupPartner).length;
  return PIPELINE_STUFEN.map((s) => ({
    key: s.key,
    label: s.label,
    anzahl: s.key === 'netzwerk' ? startupsImNetzwerk + ohnePartner : params.fortschritt.filter((f) => f.erreicht[s.key]).length,
  }));
}

/** Aufgaben aus den Handlungsempfehlungen des Abschluss-Reportings. */
export function empfehlungenAlsAufgaben(c: OekoprofitCheckup, heuteISO: string): Omit<Task, 'id' | 'createdAt'>[] {
  return (c.empfehlungen || [])
    .map((e) => e.trim())
    .filter(Boolean)
    .map((e, i) => ({
      title: `Empfehlung ${i + 1} umsetzen: ${c.startupName}`,
      description: `${e}\n\nAus dem Ökoprofit-Abschluss-Reporting (Berater: ${c.berater || 'offen'}).`,
      dueDate: addDaysISO(heuteISO, 30 * (i + 1)),
      status: 'offen' as const,
      priority: i === 0 ? ('hoch' as const) : ('mittel' as const),
      bezuege: [{ typ: 'oekoprofit' as const, id: c.id }, ...(c.useCaseId ? [{ typ: 'usecase' as const, id: c.useCaseId }] : [])],
      useCaseId: c.useCaseId ?? null,
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. Matching Startup ↔ Industrie (regelbasiert)
// ─────────────────────────────────────────────────────────────────────────────

const STOPP = new Set(
  'und oder der die das den dem des ein eine einer eines mit für fuer von vom zur zum bei auf aus durch sowie über ueber unter nach als wie ist sind wird werden im in an zu gmbh ag group unternehmen führend fuehrend globaler weltweit sehr aktiv projekt projekte'.split(
    ' '
  )
);

/** zu allgemeine Wortstämme, die fast überall vorkommen */
const STAMM_STOPP = new Set(['spezia', 'indust', 'loesun', 'entwic', 'techno', 'innova', 'partne', 'region', 'anwend']);

/** Wortstämme (6 Zeichen) aus Freitext, ohne Füllwörter. */
export function stichworte(text: string): Set<string> {
  return new Set(
    normName(text)
      .split(/[\s-]+/)
      .filter((w) => w.length >= 4 && !STOPP.has(w))
      .map((w) => w.slice(0, 6))
      .filter((w) => !STAMM_STOPP.has(w))
  );
}

/** Branchen, die fachlich gut zusammenpassen (symmetrisch gelesen). */
const NACHBARN: Record<string, string[]> = {
  papier: ['chemie', 'energie', 'it / software', 'kreislauf'],
  textil: ['chemie', 'kreislauf', 'it / software'],
  chemie: ['papier', 'textil', 'kreislauf', 'energie'],
  energie: ['papier', 'chemie', 'it / software'],
  'it / software': ['papier', 'textil', 'energie', 'chemie'],
};

const branchenNah = (a: string, b: string) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return (NACHBARN[x] || []).includes(y) || (NACHBARN[y] || []).includes(x);
};

export interface MatchVorschlag {
  industrie: Partner;
  startup: Partner;
  score: number;
  gruende: string[];
  gemeinsameStichworte: string[];
}

export function matchVorschlaege(params: {
  partners: Partner[];
  usecases: UseCase[];
  matches: PartnerMatch[];
  jeIndustrie?: number;
  minScore?: number;
}): MatchVorschlag[] {
  const jeIndustrie = params.jeIndustrie ?? 3;
  const minScore = params.minScore ?? 25;
  const aktiv = (p: Partner) => !['abgelehnt', 'abgeschlossen'].includes(p.status);
  const industrie = params.partners.filter((p) => p.typ === 'Industrieunternehmen' && aktiv(p));
  const startups = params.partners.filter((p) => p.typ === 'Startup / Lösungspartner' && aktiv(p));
  const vorhanden = new Set(params.matches.filter((m) => m.type !== 'NONE').map((m) => `${m.industryId}-${m.providerId}`));

  const out: MatchVorschlag[] = [];
  industrie.forEach((ind) => {
    const ucTexte = params.usecases
      .filter((u) => gleicherName(u.unternehmen, ind.name))
      .map((u) => `${u.titel} ${u.problemstellung || ''} ${u.thema || ''}`)
      .join(' ');
    const indWorte = stichworte(`${ind.tech || ''} ${ind.beschr || ''} ${ind.useCase || ''} ${ucTexte}`);
    const kandidaten = startups
      .filter((s) => !vorhanden.has(`${ind.id}-${s.id}`))
      .map((s) => {
        const gruende: string[] = [];
        let score = 0;
        if (ind.branche && s.branche && ind.branche.toLowerCase() === s.branche.toLowerCase()) {
          score += 40;
          gruende.push(`gleiche Branche (${s.branche})`);
        } else if (ind.branche && s.branche && branchenNah(ind.branche, s.branche)) {
          score += 20;
          gruende.push(`benachbarte Branchen (${ind.branche} ↔ ${s.branche})`);
        }
        const sWorte = stichworte(`${s.tech || ''} ${s.beschr || ''}`);
        const gemeinsam = [...sWorte].filter((w) => indWorte.has(w));
        if (gemeinsam.length) {
          score += Math.min(40, gemeinsam.length * 10);
          gruende.push(`${gemeinsam.length} gemeinsame Stichworte`);
        }
        if ((s.bewertung ?? 0) >= 4) {
          score += 10;
          gruende.push(`Bewertung ${s.bewertung}/5`);
        }
        if (/düren|dueren|aachen|köln|koeln|jülich|juelich|heinsberg|euskirchen/i.test(s.ort || '')) {
          score += 10;
          gruende.push(`regional (${s.ort})`);
        }
        return { industrie: ind, startup: s, score: Math.min(100, score), gruende, gemeinsameStichworte: gemeinsam };
      })
      .filter((v) => v.score >= minScore)
      .sort((a, b) => b.score - a.score || a.startup.name.localeCompare(b.startup.name))
      .slice(0, jeIndustrie);
    out.push(...kandidaten);
  });
  return out.sort((a, b) => b.score - a.score);
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. Kontakthistorie
// ─────────────────────────────────────────────────────────────────────────────

export interface PartnerKontaktStatus {
  partner: Partner;
  letzterKontakt: string | null;
  tageSeit: number | null;
  anzahl: number;
  ungepflegt: boolean;
  naechsterSchritt: Kontakt | null;
}

const tage = (von: string, bis: string) =>
  Math.round((new Date(bis + 'T12:00:00').getTime() - new Date(von + 'T12:00:00').getTime()) / 86400000);

export function kontaktStatus(params: {
  partners: Partner[];
  kontakte: Kontakt[];
  heuteISO: string;
  grenzeTage?: number;
}): PartnerKontaktStatus[] {
  const grenze = params.grenzeTage ?? 60;
  return params.partners
    .filter((p) => !['abgelehnt', 'abgeschlossen'].includes(p.status))
    .map((p) => {
      const eigene = params.kontakte.filter((k) => k.partnerId === p.id && k.datum <= params.heuteISO);
      const letzter = eigene.map((k) => k.datum).sort().pop() ?? (p.datum && p.datum <= params.heuteISO ? p.datum : null);
      const tageSeit = letzter ? tage(letzter, params.heuteISO) : null;
      const offen = params.kontakte
        .filter((k) => k.partnerId === p.id && !k.erledigt && k.naechsterSchritt.trim())
        .sort((a, b) => (a.faelligAm || '9999').localeCompare(b.faelligAm || '9999'));
      return {
        partner: p,
        letzterKontakt: letzter,
        tageSeit,
        anzahl: eigene.length,
        ungepflegt: tageSeit === null || tageSeit > grenze,
        naechsterSchritt: offen[0] ?? null,
      };
    })
    .sort((a, b) => (b.tageSeit ?? 99999) - (a.tageSeit ?? 99999));
}
