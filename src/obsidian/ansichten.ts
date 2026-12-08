import { stringify } from 'yaml';
import { datumDE } from '../dokument';
import { TYPEN, type DashboardStand, type MidTyp } from './abbildung';
import { NOTIZEN_ANFANG, NOTIZEN_ENDE } from './notiz';

export interface VaultDatei { pfad: string; inhalt: string }

type Obj = Record<string, unknown>;

// Ordnerunabhängig: der Vault-Stamm kann über MiD-PCT liegen, daher Filter per Tag
const nurTyp = (...typen: MidTyp[]): Obj => ({
  and: [
    `file.hasTag(${typen.map((t) => `"${TYPEN[t].tag}"`).join(', ')})`,
    '!file.folder.endsWith("_Archiv")',
    '!file.folder.endsWith("_Vorlagen")',
  ],
});

const tabelle = (name: string, order: string[], extra: Obj = {}): Obj => ({ type: 'table', name, order, ...extra });
const gruppe = (property: string): Obj => ({ property, direction: 'ASC' });
const sortAuf = (property: string): Obj[] => [{ property, direction: 'ASC' }];

// Einfache Anführungszeichen, damit Formeln mit " gültig bleiben
const base = (o: Obj): string => stringify(o, { lineWidth: 0, singleQuote: true, aliasDuplicateObjects: false });

const SPALTEN_UC = ['file.name', 'status', 'reifegrad', 'deadline', 'unternehmen'];
const SPALTEN_AUFGABE = ['file.name', 'status', 'prioritaet', 'frist', 'kategorien'];

function ansichten(typ: MidTyp, views: Obj[], extra: Obj = {}): string {
  return base({ filters: nurTyp(typ), ...extra, views });
}

const useCases = ansichten('usecase', [
  tabelle('Alle', SPALTEN_UC),
  { type: 'cards', name: 'Nach Reifegrad', groupBy: gruppe('reifegrad'), order: ['file.name', 'status', 'deadline'] },
  tabelle('Kritisch', SPALTEN_UC, { filters: { and: ['status == "kritisch"'] } }),
]);

const aufgaben = ansichten('aufgabe', [
  tabelle('Offen', SPALTEN_AUFGABE, { filters: { and: ['status != "erledigt"'] }, sort: sortAuf('frist') }),
  tabelle('Überfällig', SPALTEN_AUFGABE, {
    filters: { and: ['frist && date(frist) < today() && status != "erledigt"'] }, sort: sortAuf('frist'),
  }),
  tabelle('Nach Kategorie', SPALTEN_AUFGABE, { groupBy: gruppe('kategorien') }),
]);

const vergaben = ansichten('vergabe', [
  tabelle('Nach Status', ['file.name', 'status', 'abgabefrist', 'auftragnehmer'], { groupBy: gruppe('status'), sort: sortAuf('abgabefrist') }),
]);

const partner = ansichten('partner', [
  tabelle('Nach Typ', ['file.name', 'typ', 'status', 'branche'], { groupBy: gruppe('typ') }),
]);

const FRIST_TYPEN: MidTyp[] = ['usecase', 'aufgabe', 'vergabe', 'partner', 'meilenstein', 'oekoprofit'];
const fristen = base({
  filters: nurTyp(...FRIST_TYPEN),
  formulas: { termin: 'if(frist, frist, if(deadline, deadline, if(abgabefrist, abgabefrist, if(datum, datum, termin_1))))' },
  properties: { 'formula.termin': { displayName: 'Termin' } },
  views: [tabelle('Nächste 60 Tage', ['file.name', 'mid_typ', 'status', 'formula.termin'], {
    filters: { and: ['formula.termin', 'date(formula.termin) >= today()', 'date(formula.termin) <= today() + "60d"'] },
    sort: sortAuf('formula.termin'),
  })],
});

const RECHNUNG_SPALTEN = ['file.name', 'rechnungssteller', 'datum', 'brutto', 'uebergeben_am'];
const rechnungen = ansichten('rechnung', [
  tabelle('Nicht übergeben', RECHNUNG_SPALTEN, { filters: { and: ['!uebergeben_am'] }, sort: sortAuf('datum') }),
  tabelle('Seit über 14 Tagen offen', RECHNUNG_SPALTEN, {
    filters: { and: ['!uebergeben_am', '(today() - date(datum)).days > 14'] }, sort: sortAuf('datum'),
  }),
]);

const vorlage = `---
titel:
status: offen
prioritaet: mittel
frist:
kategorien: []
bezuege: []
tags:
  - ${TYPEN.aufgabe.tag}
---
## Notizen

${NOTIZEN_ANFANG}
${NOTIZEN_ENDE}
`;

function uebersicht(s: DashboardStand, jetztISO: string): string {
  // nur das Datum, nie die Uhrzeit: gleicher Tag liefert gleichen Inhalt, nichts wird unnötig neu geschrieben
  const heute = jetztISO.slice(0, 10);
  const offen = s.tasks.filter((t) => t.status !== 'erledigt');
  // überfällig = offene Aufgaben (dueDate < heute) + Use Cases (deadline < heute, nicht abgeschlossen) + offene Vergaben (abgabeFrist < heute)
  const ueberfaellig =
    offen.filter((t) => t.dueDate && t.dueDate < heute).length +
    s.usecases.filter((u) => u.deadline && u.deadline < heute && u.status !== 'abgeschlossen').length +
    s.vergaben.filter((v) => v.abgabeFrist && v.abgabeFrist < heute && v.status !== 'abgeschlossen').length;
  const je = new Map<string, number>();
  for (const u of s.usecases) je.set(u.reifegrad, (je.get(u.reifegrad) ?? 0) + 1);
  const reife = [...je].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([r, n]) => `- ${r}: ${n}`);
  return `# MiD-PCT Übersicht

**Stand:** ${datumDE(heute)}

## Kennzahlen
- **Offene Aufgaben:** ${offen.length}
- **Überfällige Fristen:** ${ueberfaellig}

## Use Cases je Reifegrad
${reife.length ? reife.join('\n') : '- keine'}

## Ansichten
- [[Use Cases.base]]
- [[Aufgaben.base]]
- [[Vergaben.base]]
- [[Partner.base]]
- [[Fristen.base]]
- [[Rechnungen.base]]

## Offene Aufgaben
![[Aufgaben.base#Offen]]

## Nächste Fristen
![[Fristen.base#Nächste 60 Tage]]

## Use Cases nach Reifegrad
![[Use Cases.base#Nach Reifegrad]]

## Hinweis
Aus beliebigen eigenen Notizen lässt sich auf Dashboard-Notizen verlinken, z. B. \`[[UC-3 …]]\` oder \`[[P-12 …]]\`. Die Rückverweise erscheinen an der Dashboard-Notiz.
Diese Übersicht und die Ansichten werden bei jedem Speichern neu geschrieben. Eigene Anpassungen bitte in eine Kopie außerhalb von \`MiD-PCT/\` legen.
`;
}

export const VORLAGE_PFAD = '_Vorlagen/Neue Aufgabe.md';

export function ansichtsDateien(stand: DashboardStand, jetztISO: string): VaultDatei[] {
  return [
    { pfad: '00 Übersicht.md', inhalt: uebersicht(stand, jetztISO) },
    { pfad: '_Ansichten/Use Cases.base', inhalt: useCases },
    { pfad: '_Ansichten/Aufgaben.base', inhalt: aufgaben },
    { pfad: '_Ansichten/Vergaben.base', inhalt: vergaben },
    { pfad: '_Ansichten/Partner.base', inhalt: partner },
    { pfad: '_Ansichten/Fristen.base', inhalt: fristen },
    { pfad: '_Ansichten/Rechnungen.base', inhalt: rechnungen },
    { pfad: VORLAGE_PFAD, inhalt: vorlage },
  ];
}
