import { describe, it, expect } from 'vitest';
import {
  ENTITY_TYP, MANIFEST_PFAD, MANIFEST_UNLESBAR, liesManifest, planeLaden, planeSpeichern, wendeLadenAn,
  type Manifest, type SpeicherPlan,
} from './abgleich';
import { eintraegeVon, felderAusDashboard, type DashboardStand } from './abbildung';
import { ansichtsDateien, type VaultDatei } from './ansichten';
import { NOTIZEN_ANFANG, NOTIZEN_ENDE, liesNotiz } from './notiz';
import type { Partner, Task, UseCase, Vergabe } from '../types';
import type { Meilenstein } from '../pmDaten';

// ── Testdaten ─────────────────────────────────────────────────────────

const uc = (o: Partial<UseCase> = {}): UseCase => ({
  id: 3, uid: 'uc-3', titel: 'Kreislauf-Fasern', unternehmen: 'Musterfirma GmbH', startupPartner: 'FaserTech',
  ansprechpartner: 'Frau Muster', branche: 'Papier', reifegrad: 'Prototyp', batch: 'Batch 2', thema: '', risiken: '',
  politischeRelevanz: 4, deadline: '2027-03-31', erfolgswahrscheinlichkeit: 60, status: 'aktiv',
  notizen: 'UC-Notiz', sharepointUrl: '', websiteUrl: '', problemstellung: 'Abfall', loesungsansatz: 'Recycling',
  createdAt: '2026-01-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', ...o,
});
const aufgabe = (id: number, title: string, o: Partial<Task> = {}): Task => ({
  id, uid: `a-${id}`, title, description: 'Beschreibung', dueDate: '2026-12-12', status: 'offen', priority: 'hoch',
  kategorien: ['Gremien'], bezuege: [{ typ: 'usecase', id: 3 }], createdAt: '2026-11-01', ...o,
});
const vergabe = (o: Partial<Vergabe> = {}): Vergabe => ({
  id: 5, uid: 'v-5', titel: 'Messtechnik', auftragnehmer: 'X GmbH', vergabeart: 'Direktvergabe', auftragswert: 1000,
  ausschreibungsDatum: null, abgabeFrist: '2026-12-20', zuschlagsDatum: null, vertragsende: null, arbeitspaket: null,
  bafaFreigabe: false, useCaseId: 3, status: 'Angebotsphase', notizen: 'Vergabenotiz', ...o,
});
const partner = (o: Partial<Partner> = {}): Partner => ({
  id: 12, uid: 'p-12', name: 'Musterfirma GmbH', typ: 'Industrieunternehmen', branche: 'Papier', status: 'aktiv', notizen: 'Partnernotiz', ...o,
});
const meilenstein = (o: Partial<Meilenstein> = {}): Meilenstein => ({ id: 4, uid: 'm-4', titel: 'Zwischenbericht', datum: '2026-12-01', budget: 0, erledigt: false, ...o });

const stand: DashboardStand = {
  usecases: [uc()], tasks: [aufgabe(42, 'Sachbericht')], vergaben: [vergabe()], partners: [partner()], meilensteine: [meilenstein()],
  oekoprofit: [], rechnungen: [], kontakte: [], ucNotes: {}, wirkung: {},
};
const mit = (o: Partial<DashboardStand>): DashboardStand => ({ ...stand, ...o });

const JETZT = '2026-12-08T14:32:00Z';
const UC = 'Use Cases/UC-3 Kreislauf-Fasern.md';
const A42 = 'Aufgaben/A-42 Sachbericht.md';
const LEER = liesManifest(null).manifest;

// ── Hilfen: Vault im Speicher, wie ihn Task 6 bedienen wird ───────────

const text = (v: VaultDatei[], pfad: string) => v.find((d) => d.pfad === pfad)?.inhalt ?? null;
const pfade = (v: VaultDatei[]) => v.map((d) => d.pfad).sort();

// Reihenfolge wie in useObsidian: schreiben (ohne Manifest), verschieben, Manifest; bis = Abbruch nach dieser Phase
function anwenden(vault: VaultDatei[], plan: SpeicherPlan, bis: 'schreiben' | 'alles' = 'alles'): VaultDatei[] {
  const m = new Map(vault.map((d) => [d.pfad, d.inhalt]));
  for (const d of plan.schreiben) if (d.pfad !== MANIFEST_PFAD) m.set(d.pfad, d.inhalt);
  if (bis === 'alles') {
    for (const { von, nach } of plan.verschieben) {
      if (m.has(nach)) throw new Error(`Ziel belegt: ${nach}`);
      if (!m.has(von)) throw new Error(`Quelle fehlt: ${von}`);
      m.set(nach, m.get(von)!);
      m.delete(von);
    }
    for (const d of plan.schreiben) if (d.pfad === MANIFEST_PFAD) m.set(d.pfad, d.inhalt);
  }
  return [...m].map(([pfad, inhalt]) => ({ pfad, inhalt }));
}

function speichern(s: DashboardStand, vault: VaultDatei[] = [], manifest: Manifest = LEER, jetzt = JETZT) {
  const plan = planeSpeichern(s, vault, manifest, jetzt);
  const neu = anwenden(vault, plan);
  return { plan, vault: neu, manifest: liesManifest(text(neu, MANIFEST_PFAD)).manifest };
}

const aendere = (v: VaultDatei[], pfad: string, fn: (t: string) => string) => {
  if (!v.some((d) => d.pfad === pfad)) throw new Error(`fehlt: ${pfad}`);
  return v.map((d) => (d.pfad === pfad ? { ...d, inhalt: fn(d.inhalt) } : d));
};
const setzeFm = (feld: string, wert: string) => (t: string) => {
  const re = new RegExp(`^${feld}:.*$`, 'm');
  if (!re.test(t)) throw new Error(`Feld fehlt: ${feld}`);
  return t.replace(re, `${feld}:${wert === '' ? '' : ` ${wert}`}`);
};
const ohne = (v: VaultDatei[], pfad: string) => v.filter((d) => d.pfad !== pfad);
const dazu = (v: VaultDatei[], pfad: string, inhalt: string) => [...v, { pfad, inhalt }];

const vorlage = ansichtsDateien(stand, JETZT).find((d) => d.pfad === '_Vorlagen/Neue Aufgabe.md')!.inhalt;
const neueAufgabeText = (titel: string, bezuege: string, notiz = 'Mit Presse sprechen') =>
  vorlage
    .replace(/^titel:.*$/m, `titel: ${titel}`)
    .replace(/^bezuege:.*$/m, `bezuege: ${bezuege}`)
    .replace(`${NOTIZEN_ANFANG}\n`, `${NOTIZEN_ANFANG}\n${notiz}\n`);

const basis = gespeichertesBasis();
function gespeichertesBasis() {
  return speichern(stand);
}

// ── Manifest ──────────────────────────────────────────────────────────

describe('liesManifest', () => {
  it('fehlend → leeres Manifest, Zustand „fehlt“', () => {
    expect(liesManifest(null)).toEqual({ manifest: { version: 1, gespeichertAm: '', eintraege: {} }, zustand: 'fehlt' });
  });
  it('vorhanden, aber unlesbar (abgeschnitten, leer, falsche Version) → leeres Manifest, Zustand „unlesbar“', () => {
    const echt = text(basis.vault, MANIFEST_PFAD)!;
    for (const t of ['', '  \n', echt.slice(0, 20), 'kaputt{', '[]', '{"version":2,"eintraege":{}}', '{"version":1}']) {
      expect(liesManifest(t)).toEqual({ manifest: { version: 1, gespeichertAm: '', eintraege: {} }, zustand: 'unlesbar' });
    }
    expect(liesManifest(echt).zustand).toBe('lesbar');
  });
  it('verwirft fehlerhafte Einträge, keine Prototyp-Fallen', () => {
    const { manifest: m, zustand } = liesManifest(JSON.stringify({
      version: 1, gespeichertAm: JETZT, eintraege: {
        ok: { typ: 'usecase', pfad: UC, basis: { status: 'aktiv' } },
        falscherTyp: { typ: 'x', pfad: 'a.md', basis: {} },
        ohnePfad: { typ: 'usecase', basis: {} },
      },
    }).replace('"ohnePfad"', '"__proto__"'));
    expect(zustand).toBe('lesbar');
    expect(Object.keys(m.eintraege)).toEqual(['ok']);
    expect(m.gespeichertAm).toBe(JETZT);
    expect(Object.getPrototypeOf(m.eintraege)).toBe(Object.prototype);
  });
  it('Manifest-Lookup nur über eigene Schlüssel', () => {
    const s = mit({ tasks: [aufgabe(42, 'Sachbericht', { uid: 'constructor' })] });
    expect(() => planeLaden(s, basis.vault, basis.manifest)).not.toThrow();
    expect(() => planeSpeichern(s, basis.vault, basis.manifest, JETZT)).not.toThrow();
  });
});

// ── Laden: Tabelle §6.2 ───────────────────────────────────────────────

describe('planeLaden', () => {
  it.each([
    ['nur Obsidian geändert', 'kritisch', 'aktiv', 'aenderung'],
    ['beide gleich geändert', 'kritisch', 'kritisch', 'nichts'],
    ['beide verschieden', 'kritisch', 'abgeschlossen', 'konflikt'],
    ['nur Dashboard geändert', 'aktiv', 'abgeschlossen', 'nichts'],
  ] as const)('§6.2 %s', (_, vaultWert, dashWert, erwartet) => {
    const vault = aendere(basis.vault, UC, setzeFm('status', vaultWert));
    const plan = planeLaden(mit({ usecases: [uc({ status: dashWert })] }), vault, basis.manifest);
    const kopf = { uid: 'uc-3', typ: 'usecase', id: 3, titel: 'Kreislauf-Fasern', pfad: UC, feld: 'status' };
    if (erwartet === 'aenderung') {
      expect(plan.aenderungen).toEqual([{ ...kopf, alt: 'aktiv', neu: 'kritisch' }]);
      expect(plan.konflikte).toEqual([]);
    } else if (erwartet === 'konflikt') {
      expect(plan.aenderungen).toEqual([]);
      expect(plan.konflikte).toEqual([{ ...kopf, alt: 'aktiv', neu: 'kritisch', dashboard: 'abgeschlossen' }]);
    } else {
      expect(plan.aenderungen).toEqual([]);
      expect(plan.konflikte).toEqual([]);
    }
    expect(plan.neu).toEqual([]);
    expect(plan.hinweise).toEqual([]);
  });

  it('unveränderter Vault → nichts', () => {
    expect(planeLaden(stand, basis.vault, basis.manifest)).toEqual({ aenderungen: [], konflikte: [], neu: [], hinweise: [] });
  });

  it('Texte normalisiert verglichen (CRLF, Leerzeichen am Zeilenende)', () => {
    const vault = aendere(basis.vault, UC, (t) => t.replace(/\n/g, '\r\n').replace('UC-Notiz', 'UC-Notiz   '));
    expect(planeLaden(stand, vault, basis.manifest).aenderungen).toEqual([]);
  });

  it('mehrere Felder und Leeren eines Datums', () => {
    const vault = aendere(basis.vault, A42, (t) =>
      setzeFm('frist', '')(setzeFm('status', 'erledigt')(t)).replace('Beschreibung', 'Neue Beschreibung'));
    const a = planeLaden(stand, vault, basis.manifest).aenderungen;
    expect(a.map((x) => [x.feld, x.alt, x.neu])).toEqual([
      ['status', 'offen', 'erledigt'], ['frist', '2026-12-12', null], ['notizen', 'Beschreibung', 'Neue Beschreibung'],
    ]);
  });

  it('ohne Manifest wird nichts geladen', () => {
    const vault = aendere(basis.vault, UC, setzeFm('status', 'kritisch'));
    for (const m of [LEER, liesManifest('kaputt').manifest]) {
      const plan = planeLaden(stand, vault, m);
      expect(plan.aenderungen).toEqual([]);
      expect(plan.konflikte).toEqual([]);
      expect(plan.hinweise).toEqual([]);
    }
    // fehlt nur der eine Eintrag, gilt das nur für ihn
    const { ['uc-3']: _, ...rest } = basis.manifest.eintraege;
    const v2 = aendere(vault, A42, setzeFm('status', 'erledigt'));
    expect(planeLaden(stand, v2, { ...basis.manifest, eintraege: rest }).aenderungen.map((x) => x.uid)).toEqual(['a-42']);
  });

  it('unlesbare Abgleichsdatei: Hinweis in der Vorschau, nichts geladen; fehlende: kein Hinweis', () => {
    const vault = aendere(basis.vault, A42, (t) => t.replace('Beschreibung', 'Aus Obsidian'));
    const unlesbar = planeLaden(stand, vault, LEER, 'unlesbar');
    expect(unlesbar.hinweise).toEqual([MANIFEST_UNLESBAR]);
    expect(MANIFEST_UNLESBAR).toBe('Abgleichsdatei _System/abgleich.json ist unlesbar – Änderungen in Obsidian können nicht erkannt werden.');
    expect(unlesbar.aenderungen).toEqual([]);
    expect(planeLaden(stand, vault, LEER, 'fehlt').hinweise).toEqual([]);
    expect(planeLaden(stand, vault, LEER).hinweise).toEqual([]);
  });

  it('Hinweise zu leeren und ungültigen Werten nur bei Abweichung von der Basis', () => {
    let vault = aendere(basis.vault, UC, (t) => setzeFm('reifegrad', 'Alpha')(setzeFm('status', '')(t)).replace('UC-Notiz', ''));
    vault = aendere(vault, A42, setzeFm('prioritaet', 'dringend'));
    const plan = planeLaden(stand, vault, basis.manifest);
    expect(plan.aenderungen).toEqual([]);
    expect(plan.hinweise.sort()).toEqual([
      'A-42 „Sachbericht“: prioritaet: „dringend“ ist kein gültiger Wert – ignoriert',
      'UC-3 „Kreislauf-Fasern“: notizen ist leer – bleibt unverändert',
      'UC-3 „Kreislauf-Fasern“: reifegrad: „Alpha“ ist kein gültiger Wert – ignoriert',
      'UC-3 „Kreislauf-Fasern“: status ist leer – bleibt unverändert',
    ]);
    // ohne Manifest-Eintrag: keine Hinweise
    expect(planeLaden(stand, vault, LEER).hinweise).toEqual([]);
  });

  it('Zahl als Text im Dashboard gilt nicht als Änderung', () => {
    const s = mit({ usecases: [uc({ erfolgswahrscheinlichkeit: '60' as unknown as number })] });
    const g = speichern(s);
    expect(planeLaden(s, g.vault, g.manifest)).toEqual({ aenderungen: [], konflikte: [], neu: [], hinweise: [] });
  });

  it('kein wiederkehrender Hinweis, wenn der Dashboard-Wert selbst ungültig/leer ist', () => {
    const s = mit({ usecases: [uc({ reifegrad: 'Alpha', notizen: '' })] });
    const g = speichern(s);
    expect(planeLaden(s, g.vault, g.manifest).hinweise).toEqual([]);
  });

  it('Notiz fehlt im Vault → Hinweis „bleibt im Dashboard erhalten“, beim Speichern neu angelegt', () => {
    const vault = ohne(basis.vault, A42);
    const plan = planeLaden(stand, vault, basis.manifest);
    expect(plan.hinweise).toEqual(['A-42 „Sachbericht“: Notiz fehlt im Vault – bleibt im Dashboard erhalten']);
    expect(plan.aenderungen).toEqual([]);
    const s = speichern(stand, vault, basis.manifest);
    expect(s.plan.schreiben.map((d) => d.pfad)).toContain(A42);
    expect(s.plan.zaehler).toEqual({ neu: 1, aktualisiert: 0, archiviert: 0 });
    expect(s.manifest.eintraege['a-42'].pfad).toBe(A42);
  });

  it('umbenannte/verschobene Notiz wird über uid gefunden', () => {
    const neuPfad = 'Use Cases/Archivierte Ideen/Meine Fasern.md';
    const inhalt = text(basis.vault, UC)!;
    const vault = dazu(ohne(basis.vault, UC), neuPfad, setzeFm('status', 'kritisch')(inhalt));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen).toEqual([expect.objectContaining({ uid: 'uc-3', pfad: neuPfad, neu: 'kritisch' })]);
    expect(l.hinweise).toEqual([]);
    // Speichern schreibt an den neuen Ort, legt nichts neu an
    const s = speichern(mit({ usecases: [uc({ notizen: 'geändert' })] }), vault, basis.manifest);
    expect(s.plan.schreiben.map((d) => d.pfad)).toContain(neuPfad);
    expect(s.plan.schreiben.map((d) => d.pfad)).not.toContain(UC);
    expect(s.plan.zaehler.neu).toBe(0);
    expect(s.manifest.eintraege['uc-3'].pfad).toBe(neuPfad);
    expect(text(s.vault, neuPfad)).toContain('geändert');
  });

  it('doppelte uid: Manifest-Pfad gilt, Hinweis zur Kopie', () => {
    const kopie = 'Use Cases/A Kopie.md';
    const vault = dazu(basis.vault, kopie, setzeFm('status', 'kritisch')(text(basis.vault, UC)!));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen).toEqual([]);
    expect(l.hinweise).toEqual([`${kopie}: doppelte Kennung – Kopie wird ignoriert`]);
    const s = planeSpeichern(mit({ usecases: [uc({ notizen: 'neu' })] }), vault, basis.manifest, JETZT);
    expect(s.schreiben.map((d) => d.pfad)).toContain(UC);
    expect(s.schreiben.map((d) => d.pfad)).not.toContain(kopie);
    expect(s.verschieben).toEqual([]);
    expect(s.hinweise).toEqual([`${kopie}: doppelte Kennung – Kopie wird ignoriert`]);
    expect(s.ungeladen).toBe(0);
  });

  it('doppelte uid ohne Datei am Manifest-Pfad: erster Pfad gilt', () => {
    const inhalt = text(basis.vault, UC)!;
    const vault = dazu(dazu(ohne(basis.vault, UC), 'Use Cases/B.md', setzeFm('status', 'kritisch')(inhalt)), 'Use Cases/A.md', inhalt);
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen).toEqual([]);
    expect(l.hinweise).toEqual(['Use Cases/B.md: doppelte Kennung – Kopie wird ignoriert']);
  });

  it('Dateien in _Archiv/, _System/, _Vorlagen/ und Ansichten zählen nicht', () => {
    const archiv = setzeFm('status', 'erledigt')(text(basis.vault, A42)!);
    let vault = dazu(ohne(basis.vault, A42), '_Archiv/A-42 Sachbericht.md', archiv);
    vault = dazu(vault, '_System/Notiz.md', neueAufgabeText('Systemnotiz', '[]'));
    vault = dazu(vault, '_Archiv/Alt.md', neueAufgabeText('Alte Aufgabe', '[]'));
    expect(text(vault, '_Vorlagen/Neue Aufgabe.md')).not.toBeNull();
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen).toEqual([]);
    expect(l.neu).toEqual([]);
    expect(l.hinweise).toEqual(['A-42 „Sachbericht“: Notiz fehlt im Vault – bleibt im Dashboard erhalten']);
    const s = speichern(stand, vault, basis.manifest);
    expect(s.plan.verschieben).toEqual([]);
    expect(s.plan.schreiben.map((d) => d.pfad)).toContain(A42);
    expect(text(s.vault, '_Archiv/A-42 Sachbericht.md')).toBe(archiv);
  });
});

// ── Beschädigte Notizen ───────────────────────────────────────────────

describe('beschädigte Notizen', () => {
  const kaputt = (t: string) => t.replace(/^status: aktiv$/m, 'status: [aktiv');

  it('kaputtes Frontmatter: nicht geladen, nicht überschrieben, Hinweis', () => {
    const vault = aendere(basis.vault, UC, kaputt);
    expect(liesNotiz(text(vault, UC)!).fmFehler).toBe(true);
    const hinweis = 'UC-3 „Kreislauf-Fasern“: Eigenschaften fehlerhaft – übersprungen';
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen).toEqual([]);
    expect(l.hinweise).toEqual([hinweis]);
    const s = planeSpeichern(mit({ usecases: [uc({ status: 'kritisch', notizen: 'neu' })] }), vault, basis.manifest, JETZT);
    expect(s.schreiben.filter((d) => d.pfad.startsWith('Use Cases/'))).toEqual([]);
    expect(s.verschieben).toEqual([]);
    expect(s.hinweise).toEqual([hinweis]);
    expect(liesManifest(text(s.schreiben, MANIFEST_PFAD)).manifest.eintraege['uc-3']).toEqual(basis.manifest.eintraege['uc-3']);
    // auch nicht archiviert, wenn im Dashboard gelöscht
    const weg = planeSpeichern(mit({ usecases: [] }), vault, basis.manifest, JETZT);
    expect(weg.verschieben).toEqual([]);
    expect(weg.zaehler.archiviert).toBe(0);
    expect(liesManifest(text(weg.schreiben, MANIFEST_PFAD)).manifest.eintraege['uc-3']).toEqual(basis.manifest.eintraege['uc-3']);
  });

  it('Markierungen beschädigt: Eigenschaften geladen, Notizen ignoriert, Speichern überspringt', () => {
    const vault = aendere(basis.vault, UC, (t) => setzeFm('status', 'kritisch')(t).replace(NOTIZEN_ENDE, '').replace('UC-Notiz', 'Anders'));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.aenderungen.map((a) => [a.feld, a.neu])).toEqual([['status', 'kritisch']]);
    expect(l.hinweise).toEqual(['UC-3 „Kreislauf-Fasern“: Markierungen beschädigt – Notizen-Bereich ignoriert']);
    const s = planeSpeichern(mit({ usecases: [uc({ status: 'kritisch' })] }), vault, basis.manifest, JETZT);
    expect(s.schreiben.map((d) => d.pfad)).not.toContain(UC);
    expect(s.hinweise).toEqual(['UC-3 „Kreislauf-Fasern“: Markierungen beschädigt – übersprungen']);
    expect(liesManifest(text(s.schreiben, MANIFEST_PFAD)).manifest.eintraege['uc-3']).toEqual(basis.manifest.eintraege['uc-3']);
  });

  it('P4: umbenannte Notiz mit kaputtem YAML gilt als kaputt, nicht als fehlend', () => {
    const MB = 'Aufgaben/Mein Bericht.md';
    const vault = dazu(ohne(basis.vault, A42), MB, setzeFm('titel', 'Foo: Bar')(text(basis.vault, A42)!));
    expect(liesNotiz(text(vault, MB)!).fmFehler).toBe(true);
    const hinweis = 'A-42 „Sachbericht“: Eigenschaften fehlerhaft – übersprungen';
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.hinweise).toEqual([hinweis]);
    expect(l.neu).toEqual([]);
    const geaendert = mit({ tasks: [aufgabe(42, 'Sachbericht', { description: 'Neu' })] });
    const s = speichern(geaendert, vault, basis.manifest);
    expect(s.plan.schreiben.filter((d) => d.pfad.startsWith('Aufgaben/'))).toEqual([]);
    expect(s.plan.verschieben).toEqual([]);
    expect(s.plan.hinweise).toEqual([hinweis]);
    expect(s.manifest.eintraege['a-42']).toEqual(basis.manifest.eintraege['a-42']);
    // im Dashboard gelöscht: nicht archiviert
    expect(planeSpeichern(mit({ tasks: [] }), vault, basis.manifest, JETZT).verschieben).toEqual([]);
    // repariert: die Datei des Nutzers gilt, keine Kopie
    const heil = aendere(s.vault, MB, setzeFm('titel', 'Sachbericht'));
    const p = speichern(geaendert, heil, s.manifest);
    expect(p.plan.hinweise).toEqual([]);
    expect(p.plan.schreiben.map((d) => d.pfad)).toContain(MB);
    expect(p.manifest.eintraege['a-42'].pfad).toBe(MB);
    expect(pfade(p.vault).filter((x) => x.startsWith('Aufgaben/'))).toEqual([MB]);
  });

  it('kaputte Kopie neben lesbarer Notiz: lesbare gilt', () => {
    const kopie = 'Aufgaben/0 Kopie.md';
    const vault = dazu(basis.vault, kopie, setzeFm('titel', 'Foo: Bar')(text(basis.vault, A42)!));
    const l = planeLaden(stand, aendere(vault, A42, setzeFm('status', 'erledigt')), LEER);
    expect(l.hinweise).toEqual([`${kopie}: Eigenschaften fehlerhaft – übersprungen`]);
    const s = planeSpeichern(mit({ tasks: [aufgabe(42, 'Sachbericht', { description: 'Neu' })] }), vault, basis.manifest, JETZT);
    expect(s.schreiben.map((d) => d.pfad)).toContain(A42);
    expect(s.schreiben.map((d) => d.pfad)).not.toContain(kopie);
  });

  it('kaputte Datei ohne Zuordnung wird nicht als neue Aufgabe geladen', () => {
    const vault = dazu(basis.vault, 'Aufgaben/Kaputt.md', '---\ntitel: [x\n---\nText\n');
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.neu).toEqual([]);
    expect(l.hinweise).toEqual(['Aufgaben/Kaputt.md: Eigenschaften fehlerhaft – übersprungen']);
    const s = planeSpeichern(stand, vault, basis.manifest, JETZT);
    expect(s.schreiben.map((d) => d.pfad)).not.toContain('Aufgaben/Kaputt.md');
  });
});

// ── Speichern ─────────────────────────────────────────────────────────

describe('planeSpeichern', () => {
  it('erstes Speichern legt Struktur an', () => {
    const plan = planeSpeichern(stand, [], LEER, JETZT);
    const eintraege = eintraegeVon(stand);
    const erwartet = [
      UC, A42, 'Vergaben/V-5 Messtechnik.md', 'Partner/P-12 Musterfirma GmbH.md', 'Meilensteine/M-4 Zwischenbericht.md',
      ...ansichtsDateien(stand, JETZT).map((d) => d.pfad), MANIFEST_PFAD,
    ];
    expect(plan.schreiben.map((d) => d.pfad).sort()).toEqual(erwartet.sort());
    expect(plan.schreiben.at(-1)!.pfad).toBe(MANIFEST_PFAD);
    expect(plan.zaehler).toEqual({ neu: eintraege.length, aktualisiert: 0, archiviert: 0 });
    expect(plan.verschieben).toEqual([]);
    expect(plan.ungeladen).toBe(0);
    expect(plan.manifest.gespeichertAm).toBe(JETZT);
    for (const e of eintraege) expect(plan.manifest.eintraege[e.uid].basis).toEqual(felderAusDashboard(e));
    expect(plan.manifest.eintraege['uc-3']).toMatchObject({ typ: 'usecase', pfad: UC });
    expect(liesManifest(text(plan.schreiben, MANIFEST_PFAD))).toEqual({ manifest: plan.manifest, zustand: 'lesbar' });
    // Links zeigen auf die geplanten Dateinamen
    expect(text(plan.schreiben, UC)).toContain('unternehmen: "[[P-12 Musterfirma GmbH]]"');
    expect(text(plan.schreiben, A42)).toContain('[[UC-3 Kreislauf-Fasern]]');
  });

  it('zweites Speichern ohne Änderung schreibt nur Manifest', () => {
    const zwei = planeSpeichern(stand, basis.vault, basis.manifest, '2026-12-08T18:00:00Z');
    expect(zwei.schreiben.map((d) => d.pfad)).toEqual([MANIFEST_PFAD]);
    expect(zwei.verschieben).toEqual([]);
    expect(zwei.zaehler).toEqual({ neu: 0, aktualisiert: 0, archiviert: 0 });
    expect(zwei.manifest.eintraege).toEqual(basis.manifest.eintraege);
    // anderer Tag: nur die Übersicht kommt dazu
    const morgen = planeSpeichern(stand, basis.vault, basis.manifest, '2026-12-09T08:00:00Z');
    expect(morgen.schreiben.map((d) => d.pfad)).toEqual(['00 Übersicht.md', MANIFEST_PFAD]);
  });

  it('nur geänderte Notizen werden geschrieben', () => {
    const s = speichern(mit({ tasks: [aufgabe(42, 'Sachbericht', { description: 'Neu' })] }), basis.vault, basis.manifest);
    expect(s.plan.schreiben.map((d) => d.pfad)).toEqual([A42, MANIFEST_PFAD]);
    expect(s.plan.zaehler).toEqual({ neu: 0, aktualisiert: 1, archiviert: 0 });
    expect(s.manifest.eintraege['a-42'].basis.notizen).toBe('Neu');
  });

  it('ungeladene Änderungen werden gezählt', () => {
    let vault = aendere(basis.vault, UC, (t) => setzeFm('reifegrad', 'Konzept')(setzeFm('status', 'kritisch')(t)));
    vault = aendere(vault, A42, setzeFm('status', 'erledigt'));
    vault = dazu(vault, 'Aufgaben/Pressetermin.md', neueAufgabeText('Pressetermin', '[]'));
    // Konflikt bei der Aufgabe zählt mit
    const s = mit({ tasks: [aufgabe(42, 'Sachbericht', { status: 'in_bearbeitung' })] });
    expect(planeSpeichern(s, vault, basis.manifest, JETZT).ungeladen).toBe(4);
    expect(planeSpeichern(stand, basis.vault, basis.manifest, JETZT).ungeladen).toBe(0);
  });

  it('freier Text und fremde Eigenschaften bleiben beim Speichern', () => {
    const vault = aendere(basis.vault, UC, (t) =>
      t.replace('tags:', 'meine_eigenschaft: wichtig\ntags:') + '\n## Eigene Gedanken\nNicht anfassen.\n');
    const s = speichern(mit({ usecases: [uc({ status: 'kritisch', notizen: 'Neue UC-Notiz' })] }), vault, basis.manifest);
    const t = text(s.vault, UC)!;
    expect(t).toContain('## Eigene Gedanken\nNicht anfassen.');
    expect(t).toContain('meine_eigenschaft: wichtig');
    expect(t).toContain('status: kritisch');
    expect(t).toContain('Neue UC-Notiz');
    expect(s.plan.ungeladen).toBe(0);
  });

  it('eigene Tags und Aliasse bleiben beim Speichern (alte Titel bleiben Alias)', () => {
    const vault = aendere(basis.vault, A42, (t) =>
      t.replace('tags:\n  - mid-pct/aufgabe', 'tags:\n  - projekt/wichtig\n  - mid-pct/aufgabe').replace('aliases:\n  - Sachbericht', 'aliases:\n  - Sachbericht\n  - Mein Alias'));
    const s = speichern(mit({ tasks: [aufgabe(42, 'Sachbericht Kapitel 3', { status: 'erledigt' })] }), vault, basis.manifest);
    const fm = liesNotiz(text(s.vault, A42)!).fm;
    expect(fm.tags).toEqual(['projekt/wichtig', 'mid-pct/aufgabe']);
    expect(fm.aliases).toEqual(['Sachbericht', 'Mein Alias', 'Sachbericht Kapitel 3']);
    // stabil: erneutes Speichern ändert nichts
    const s2 = speichern(mit({ tasks: [aufgabe(42, 'Sachbericht Kapitel 3', { status: 'erledigt' })] }), s.vault, s.manifest);
    expect(s2.plan.schreiben.map((d) => d.pfad)).toEqual([MANIFEST_PFAD]);
  });

  it('Vorlage wird nur angelegt, wenn sie fehlt; eigene Anpassungen bleiben', () => {
    const VORLAGE = '_Vorlagen/Neue Aufgabe.md';
    const eigen = aendere(basis.vault, VORLAGE, (t) => t + '\nMeine Ergänzung\n');
    const s = speichern(mit({ tasks: [aufgabe(42, 'Sachbericht', { status: 'erledigt' })] }), eigen, basis.manifest);
    expect(s.plan.schreiben.map((d) => d.pfad)).not.toContain(VORLAGE);
    expect(text(s.vault, VORLAGE)).toContain('Meine Ergänzung');
    const weg = speichern(stand, ohne(basis.vault, VORLAGE), basis.manifest);
    expect(text(weg.vault, VORLAGE)).toBe(vorlage);
  });

  it('gelöschter Eintrag wird archiviert', () => {
    const s = speichern(mit({ tasks: [] }), basis.vault, basis.manifest);
    expect(s.plan.verschieben).toEqual([{ von: A42, nach: '_Archiv/A-42 Sachbericht.md' }]);
    expect(s.plan.zaehler).toEqual({ neu: 0, aktualisiert: 1, archiviert: 1 }); // UC-Notiz verliert ihre Aufgabe
    expect(s.manifest.eintraege['a-42']).toBeUndefined();
    expect(s.plan.schreiben.map((d) => d.pfad)).not.toContain(A42);
    expect(text(s.vault, '_Archiv/A-42 Sachbericht.md')).toBe(text(basis.vault, A42));
    // gleicher Name im Archiv schon vorhanden → (2)
    const vault = dazu(basis.vault, '_Archiv/A-42 Sachbericht.md', 'älter');
    const p = planeSpeichern(mit({ tasks: [] }), vault, basis.manifest, JETZT);
    expect(p.verschieben).toEqual([{ von: A42, nach: '_Archiv/A-42 Sachbericht (2).md' }]);
  });

  it('gelöschter Eintrag mit verlorenem Manifest wird trotzdem über uid archiviert', () => {
    const p = planeSpeichern(mit({ tasks: [] }), basis.vault, LEER, JETZT);
    expect(p.verschieben).toEqual([{ von: A42, nach: '_Archiv/A-42 Sachbericht.md' }]);
  });

  it('zwei Einträge mit gleichem Titel → eindeutige Dateinamen', () => {
    const doppelt = mit({ tasks: [aufgabe(7, 'Bericht'), aufgabe(7, 'Bericht', { uid: 'a-7b' })] });
    const p = planeSpeichern(doppelt, [], LEER, JETZT);
    expect(p.manifest.eintraege['a-7'].pfad).toBe('Aufgaben/A-7 Bericht.md');
    expect(p.manifest.eintraege['a-7b'].pfad).toBe('Aufgaben/A-7 Bericht (2).md');
    // fremde Datei am Wunschpfad (auch in anderer Schreibweise) wird nicht überschrieben
    const fremd = [{ pfad: 'aufgaben/a-7 bericht.md', inhalt: 'eigene Datei' }];
    const q = planeSpeichern(mit({ tasks: [aufgabe(7, 'Bericht')] }), fremd, LEER, JETZT);
    expect(q.manifest.eintraege['a-7'].pfad).toBe('Aufgaben/A-7 Bericht (2).md');
    expect(q.schreiben.map((d) => d.pfad)).not.toContain('aufgaben/a-7 bericht.md');
  });

  it('Titeländerung benennt die Datei nicht um', () => {
    const s = speichern(mit({ tasks: [aufgabe(42, 'Sachbericht Kapitel 3')] }), basis.vault, basis.manifest);
    expect(s.plan.verschieben).toEqual([]);
    expect(s.manifest.eintraege['a-42'].pfad).toBe(A42);
    expect(text(s.vault, A42)).toContain('titel: Sachbericht Kapitel 3');
  });

  it('Datei am Manifest-Pfad ohne Kennung wird weiter benutzt', () => {
    const vault = aendere(basis.vault, A42, (t) => setzeFm('status', 'erledigt')(t).replace(/^mid_uid:.*\n/m, ''));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.neu).toEqual([]);
    expect(l.aenderungen.map((a) => [a.uid, a.neu])).toEqual([['a-42', 'erledigt']]);
    const s = speichern(stand, vault, basis.manifest);
    expect(s.plan.schreiben.map((d) => d.pfad)).toContain(A42);
    expect(s.plan.zaehler.neu).toBe(0);
    expect(text(s.vault, A42)).toContain('mid_uid: a-42');
    // gelöscht im Dashboard: wird archiviert, nicht als neue Aufgabe gesehen
    const weg = planeSpeichern(mit({ tasks: [] }), vault, basis.manifest, JETZT);
    expect(weg.verschieben).toEqual([{ von: A42, nach: '_Archiv/A-42 Sachbericht.md' }]);
  });
});

// ── Neue Aufgaben aus Obsidian ────────────────────────────────────────

describe('neue Aufgaben', () => {
  const PT = 'Aufgaben/Pressetermin.md';

  it('neue Aufgabe mit Bezug', () => {
    const vault = dazu(basis.vault, PT, neueAufgabeText('Pressetermin Papierfabrik', '["[[UC-3 Kreislauf-Fasern]]", "[[P-12 Musterfirma GmbH|Muster]]", "V-5 Messtechnik"]'));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.neu).toHaveLength(1);
    expect(l.neu[0].pfad).toBe(PT);
    expect(l.neu[0].task).toMatchObject({
      title: 'Pressetermin Papierfabrik', description: 'Mit Presse sprechen', status: 'offen', priority: 'mittel', dueDate: null,
      kategorien: [], bezuege: [{ typ: 'usecase', id: 3 }, { typ: 'partner', id: 12 }, { typ: 'vergabe', id: 5 }],
      quelle: 'obsidian:Aufgaben/Pressetermin.md',
    });
    expect(typeof l.neu[0].task.uid).toBe('string');
    expect(l.hinweise).toEqual([]);
  });

  it('Bezug als ungequoteter Wikilink, Titel aus Dateiname, aktuelle id', () => {
    const t = neueAufgabeText('', '\n  - [[UC-3 Kreislauf-Fasern]]');
    // id des Use Case hat sich geändert, uid bleibt
    const s = mit({ usecases: [uc({ id: 8 })] });
    const l = planeLaden(s, dazu(basis.vault, PT, t), basis.manifest);
    expect(l.neu[0].task.title).toBe('Pressetermin');
    expect(l.neu[0].task.bezuege).toEqual([{ typ: 'usecase', id: 8 }]);
  });

  it('nicht auflösbarer Bezug → Hinweis', () => {
    const vault = dazu(basis.vault, PT, neueAufgabeText('Pressetermin', '["[[UC-99 Gibt es nicht]]", "[[A-42 Sachbericht]]"]'));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.neu[0].task.bezuege).toEqual([]);
    expect(l.hinweise).toEqual([
      'Neue Aufgabe „Pressetermin“: Bezug „UC-99 Gibt es nicht“ nicht gefunden – ignoriert',
      'Neue Aufgabe „Pressetermin“: Bezug „A-42 Sachbericht“ ist eine Aufgabe – ignoriert',
    ]);
  });

  it('ungültige Werte der neuen Aufgabe → Hinweis, Standardwert', () => {
    const vault = dazu(basis.vault, PT, setzeFm('prioritaet', 'dringend')(neueAufgabeText('Pressetermin', '[]')));
    const l = planeLaden(stand, vault, basis.manifest);
    expect(l.neu[0].task.priority).toBe('mittel');
    expect(l.hinweise).toEqual(['Neue Aufgabe „Pressetermin“: prioritaet: „dringend“ ist kein gültiger Wert – ignoriert']);
  });

  it('neue Aufgabe wird beim nächsten Speichern umbenannt, nicht verdoppelt', () => {
    const vault = dazu(basis.vault, PT, neueAufgabeText('Pressetermin Papierfabrik', '["[[UC-3 Kreislauf-Fasern]]"]') + '\nEigener Text\n');
    const l = planeLaden(stand, vault, basis.manifest);
    const r = wendeLadenAn(stand, l, {});
    expect(r.neueAufgaben).toEqual(l.neu);
    // App legt die Aufgabe an (id max+1)
    const neu: Task = { ...r.neueAufgaben[0].task, id: 43, createdAt: '2026-12-08' };
    const s2 = { ...r.stand, tasks: [...r.stand.tasks, neu] };
    // vor dem Speichern: erneutes Laden bietet sie nicht nochmals an
    expect(planeLaden(s2, vault, basis.manifest).neu).toEqual([]);
    const ziel = 'Aufgaben/A-43 Pressetermin Papierfabrik.md';
    const s = speichern(s2, vault, basis.manifest);
    expect(s.plan.verschieben).toEqual([{ von: PT, nach: ziel }]);
    expect(s.plan.ungeladen).toBe(0);
    expect(text(s.vault, PT)).toBeNull();
    const t = text(s.vault, ziel)!;
    expect(t).toContain(`mid_uid: ${neu.uid}`);
    expect(t).toContain('mid_id: 43');
    expect(t).toContain('Eigener Text');
    expect(t).toContain('Mit Presse sprechen');
    expect(s.manifest.eintraege[neu.uid!].pfad).toBe(ziel);
    expect(pfade(s.vault).filter((p) => p.startsWith('Aufgaben/'))).toEqual([A42, ziel].sort());
    // danach: keine neuen, keine Änderungen
    const danach = planeLaden(s2, s.vault, s.manifest);
    expect(danach).toEqual({ aenderungen: [], konflikte: [], neu: [], hinweise: [] });
    expect(planeSpeichern(s2, s.vault, s.manifest, JETZT).schreiben.map((d) => d.pfad)).toEqual([MANIFEST_PFAD]);
  });

  it('Übernahme: erst mit Kennung am alten Pfad schreiben, dann verschieben; Abbruch dazwischen verdoppelt nichts', () => {
    const vault = dazu(basis.vault, PT, neueAufgabeText('Pressetermin', '[]'));
    const r = wendeLadenAn(stand, planeLaden(stand, vault, basis.manifest), {});
    const neu: Task = { ...r.neueAufgaben[0].task, id: 43, createdAt: '2026-12-08' };
    const s2 = { ...r.stand, tasks: [...r.stand.tasks, neu] };
    const plan = planeSpeichern(s2, vault, basis.manifest, JETZT);
    expect(plan.verschieben).toEqual([{ von: PT, nach: 'Aufgaben/A-43 Pressetermin.md' }]);
    expect(plan.schreiben.find((d) => d.pfad === PT)?.inhalt).toContain(`mid_uid: ${neu.uid}`);
    expect(plan.schreiben.map((d) => d.pfad)).not.toContain('Aufgaben/A-43 Pressetermin.md');
    // Verschieben schlägt fehl: Datei trägt schon die Kennung → keine neue Aufgabe, keine zweite Notiz
    const teil = anwenden(vault, plan, 'schreiben');
    expect(planeLaden(s2, teil, basis.manifest).neu).toEqual([]);
    const weiter = speichern(s2, teil, basis.manifest);
    expect(weiter.plan.zaehler.neu).toBe(0);
    expect(pfade(weiter.vault).filter((p) => p.startsWith('Aufgaben/'))).toEqual([A42, PT].sort());
  });

  it('Übernahme einer Datei, die schon den festen Namen hat: kein „(2)“', () => {
    const FEST = 'Aufgaben/A-43 Pressetermin.md';
    const vault = dazu(basis.vault, FEST, neueAufgabeText('Pressetermin', '[]'));
    const r = wendeLadenAn(stand, planeLaden(stand, vault, basis.manifest), {});
    const neu: Task = { ...r.neueAufgaben[0].task, id: 43, createdAt: '2026-12-08' };
    const s = speichern({ ...r.stand, tasks: [...r.stand.tasks, neu] }, vault, basis.manifest);
    expect(s.plan.verschieben).toEqual([]);
    expect(s.manifest.eintraege[neu.uid!].pfad).toBe(FEST);
    expect(text(s.vault, FEST)).toContain(`mid_uid: ${neu.uid}`);
    expect(pfade(s.vault).filter((p) => p.startsWith('Aufgaben/'))).toEqual([FEST, A42].sort());
  });

  // Obsidian nennt jede neue Notiz gleich: quelle darf nur bis zum ersten Speichern gelten
  const ersteRunde = () => {
    const UB = 'Aufgaben/Unbenannt.md';
    const v0 = dazu(basis.vault, UB, neueAufgabeText('Erst', '[]'));
    const r = wendeLadenAn(stand, planeLaden(stand, v0, basis.manifest), {});
    const t: Task = { ...r.neueAufgaben[0].task, id: 43, createdAt: '2026-12-08' };
    const s2 = { ...r.stand, tasks: [...r.stand.tasks, t] };
    const g = speichern(s2, v0, basis.manifest);
    expect(g.plan.verschieben).toEqual([{ von: UB, nach: 'Aufgaben/A-43 Erst.md' }]);
    return { UB, s2, g };
  };

  it('P1: zweite Notiz mit demselben Namen wird wieder als neue Aufgabe erkannt', () => {
    const { UB, s2, g } = ersteRunde();
    const v = dazu(g.vault, UB, neueAufgabeText('Zweit', '[]'));
    const l = planeLaden(s2, v, g.manifest);
    expect(l.neu.map((n) => [n.pfad, n.task.title])).toEqual([[UB, 'Zweit']]);
    const p = planeSpeichern(s2, v, g.manifest, JETZT);
    expect(p.ungeladen).toBe(1);
    expect(p.verschieben).toEqual([]);
    expect(p.schreiben.map((d) => d.pfad)).not.toContain(UB);
  });

  it('P2: gelöschte Notiz einer gespeicherten Aufgabe übernimmt keine fremde Datei', () => {
    const { UB, s2, g } = ersteRunde();
    const eigene = neueAufgabeText('Zweit', '[]', 'Mein eigener Text');
    const v = dazu(ohne(g.vault, 'Aufgaben/A-43 Erst.md'), UB, eigene);
    const l = planeLaden(s2, v, g.manifest);
    expect(l.neu.map((n) => n.task.title)).toEqual(['Zweit']);
    expect(l.hinweise).toEqual(['A-43 „Erst“: Notiz fehlt im Vault – bleibt im Dashboard erhalten']);
    const s = speichern(s2, v, g.manifest);
    expect(s.plan.verschieben).toEqual([]);
    expect(s.plan.ungeladen).toBe(1);
    expect(text(s.vault, UB)).toBe(eigene);
    expect(text(s.vault, 'Aufgaben/A-43 Erst.md')).toContain('titel: Erst');
  });

  it('ungeladene neue Aufgabe bleibt beim Speichern unberührt', () => {
    const vault = dazu(basis.vault, PT, neueAufgabeText('Pressetermin', '[]'));
    const p = planeSpeichern(stand, vault, basis.manifest, JETZT);
    expect(p.schreiben.map((d) => d.pfad)).toEqual([MANIFEST_PFAD]);
    expect(p.verschieben).toEqual([]);
    expect(p.ungeladen).toBe(1);
  });
});

// ── Übernehmen ────────────────────────────────────────────────────────

describe('ENTITY_TYP', () => {
  it('Protokoll-Bezeichnungen wie im übrigen Änderungslog', () => {
    expect(ENTITY_TYP).toEqual({
      usecase: 'UseCase', aufgabe: 'Task', vergabe: 'Vergabe', partner: 'Partner',
      meilenstein: 'Meilenstein', oekoprofit: 'OekoprofitCheckup', rechnung: 'Rechnungsbeleg',
    });
  });
});

describe('wendeLadenAn', () => {
  const vorbereitet = () => {
    let vault = aendere(basis.vault, A42, (t) => setzeFm('frist', '')(setzeFm('status', 'erledigt')(t)));
    vault = aendere(vault, UC, setzeFm('status', 'kritisch'));
    vault = aendere(vault, 'Meilensteine/M-4 Zwischenbericht.md', setzeFm('erledigt', 'true'));
    const s = mit({ usecases: [uc({ status: 'abgeschlossen' })] });
    return { s, plan: planeLaden(s, vault, basis.manifest) };
  };

  it('übernimmt Änderungen, Konflikt ohne Entscheidung = Dashboard', () => {
    const { s, plan } = vorbereitet();
    expect(plan.konflikte.map((k) => k.feld)).toEqual(['status']);
    const r = wendeLadenAn(s, plan, {});
    expect(r.stand.tasks[0]).toMatchObject({ status: 'erledigt', dueDate: null, title: 'Sachbericht' });
    expect(r.stand.meilensteine[0].erledigt).toBe(true);
    expect(r.stand.usecases[0].status).toBe('abgeschlossen');
    expect(r.stand.usecases).toBe(s.usecases);
    expect(r.stand.vergaben).toBe(s.vergaben);
    expect(s.tasks[0].status).toBe('offen'); // Eingabe unverändert
    expect(r.protokoll).toEqual([
      {
        aktion: 'IMPORT', entityType: 'Task', entityId: 42,
        details: 'Aus Obsidian übernommen: status offen → erledigt, frist 2026-12-12 → leer',
        beforeJson: JSON.stringify({ status: 'offen', frist: '2026-12-12' }), afterJson: JSON.stringify({ status: 'erledigt', frist: null }),
      },
      {
        aktion: 'IMPORT', entityType: 'Meilenstein', entityId: 4, details: 'Aus Obsidian übernommen: erledigt false → true',
        beforeJson: JSON.stringify({ erledigt: false }), afterJson: JSON.stringify({ erledigt: true }),
      },
    ]);
  });

  it('Konflikt mit Entscheidung Obsidian', () => {
    const { s, plan } = vorbereitet();
    const r = wendeLadenAn(s, plan, { 'uc-3:status': 'obsidian' });
    expect(r.stand.usecases[0].status).toBe('kritisch');
    expect(r.protokoll.find((p) => p.entityType === 'UseCase')).toMatchObject({
      entityId: 3, details: 'Aus Obsidian übernommen: status abgeschlossen → kritisch',
      beforeJson: JSON.stringify({ status: 'abgeschlossen' }), afterJson: JSON.stringify({ status: 'kritisch' }),
    });
    expect(wendeLadenAn(s, plan, { 'uc-3:status': 'dashboard' }).stand.usecases[0].status).toBe('abgeschlossen');
  });

  it('nach Übernehmen und Speichern sind Vault, Manifest und Dashboard gleich', () => {
    const vault = aendere(basis.vault, A42, (t) => setzeFm('status', 'erledigt')(t).replace('Beschreibung', 'Neu'));
    const r = wendeLadenAn(stand, planeLaden(stand, vault, basis.manifest), {});
    expect(r.stand.tasks[0]).toMatchObject({ status: 'erledigt', description: 'Neu' });
    const s = speichern(r.stand, vault, basis.manifest);
    expect(s.plan.ungeladen).toBe(0);
    expect(planeLaden(r.stand, s.vault, s.manifest).aenderungen).toEqual([]);
  });
});
