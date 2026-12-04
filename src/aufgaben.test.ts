import { describe, expect, it } from 'vitest';
import type { Task, UseCase } from './types';
import {
  bezuegeVon,
  normalisiereTask,
  migriereUcTodos,
  todosAusTasks,
  todoDiff,
  vorschlaege,
  istEingang,
  filterAnsicht,
  kategorieUmbenennen,
  kategorieEntfernen,
  type AufgabenQuellen,
} from './aufgaben';

const task = (p: Partial<Task>): Task =>
  ({ id: 1, title: 'x', description: '', dueDate: null, status: 'offen', priority: 'mittel', createdAt: '2026-01-01', ...p }) as Task;

const quellen = (): AufgabenQuellen =>
  ({
    usecases: [{ id: 3, titel: 'Prozessdaten Papier', unternehmen: 'Sihl GmbH', startupPartner: 'DataPaper' }] as UseCase[],
    vergaben: [{ id: 7, titel: 'Booster 2 – Vernetzung', auftragnehmer: 'Muster Consult GmbH' }],
    zas: [
      { id: 1, bezeichnung: 'ZA 1', datum: '2026-03-01', status: 'Eingereicht' },
      { id: 2, bezeichnung: 'ZA 2', datum: '2026-09-01', status: 'Entwurf' },
    ],
    rechnungen: [{ id: 9, rechnungsnummer: 'RE-2026-114', rechnungssteller: 'Druckerei Kopp', rechnungsdatum: '2026-05-01' }],
    partners: [{ id: 4, name: 'GKD Gebr. Kufferath AG' }],
    oekoprofitCheckups: [{ id: 5, startupName: 'Fibrecycle' }],
    mitarbeiterStamm: [{ id: 2, name: 'Anna Beispiel' }],
    meilensteine: [{ id: 1, titel: 'Halbzeitbilanz Beirat', datum: '2026-11-01', budget: 0, erledigt: false }],
  }) as unknown as AufgabenQuellen;

describe('Bezüge', () => {
  it('vereint neue Bezüge mit den alten Einzelfeldern ohne Doppelte', () => {
    const b = bezuegeVon(task({ bezuege: [{ typ: 'usecase', id: 3 }], useCaseId: 3, vergabeId: 7 }));
    expect(b).toEqual([
      { typ: 'usecase', id: 3 },
      { typ: 'vergabe', id: 7 },
    ]);
  });
  it('spiegelt beim Normalisieren den ersten Bezug je Typ in die Einzelfelder', () => {
    const t = normalisiereTask(task({ bezuege: [{ typ: 'za', id: 2 }, { typ: 'vergabe', id: 7 }], kategorien: [' Gremien', 'Gremien', ''] }));
    expect(t.vergabeId).toBe(7);
    expect(t.useCaseId).toBeNull();
    expect(t.kategorien).toEqual(['Gremien']);
  });
});

describe('Eingang und Ansichten', () => {
  const tasks = [
    task({ id: 1 }),
    task({ id: 2, kategorien: ['Gremien'] }),
    task({ id: 3, useCaseId: 3, dueDate: '2026-12-01' }),
    task({ id: 4, status: 'erledigt' }),
    task({ id: 5, dueDate: '2026-12-09' }),
  ];
  it('Eingang enthält nur offene Aufgaben ohne Zuordnung', () => {
    expect(tasks.filter(istEingang).map((t) => t.id)).toEqual([1, 5]);
  });
  it('filtert nach Fälligkeit, Typ und Kategorie', () => {
    expect(filterAnsicht(tasks, 'faellig', '2026-12-04').map((t) => t.id)).toEqual([3]);
    expect(filterAnsicht(tasks, 'woche', '2026-12-04').map((t) => t.id)).toEqual([3, 5]);
    expect(filterAnsicht(tasks, 'typ:usecase', '2026-12-04').map((t) => t.id)).toEqual([3]);
    expect(filterAnsicht(tasks, 'kat:Gremien', '2026-12-04').map((t) => t.id)).toEqual([2]);
  });
});

describe('Use-Case-To-dos', () => {
  const ucs = [
    { id: 3, titel: 'A', createdAt: '2026-02-01', todos: [{ id: 't1', text: 'Kickoff', completed: false, dueDate: '2026-04-01' }, { id: 't2', text: 'NDA', completed: true }] },
    { id: 4, titel: 'B', todos: [] },
  ] as unknown as UseCase[];

  it('überführt To-dos einmalig in Aufgaben', () => {
    const r = migriereUcTodos(ucs, [task({ id: 10 })], '2026-12-04');
    expect(r.anzahl).toBe(2);
    expect(r.tasks.map((t) => t.id)).toEqual([10, 11, 12]);
    expect(r.tasks[1]).toMatchObject({ title: 'Kickoff', dueDate: '2026-04-01', useCaseId: 3, quelle: 'uc-todo:3:t1' });
    expect(r.tasks[2].status).toBe('erledigt');
    expect(r.usecases[0]).toMatchObject({ todos: [], todosMigriert: true });
    const zweimal = migriereUcTodos(r.usecases, r.tasks, '2026-12-04');
    expect(zweimal.anzahl).toBe(0);
    expect(zweimal.tasks).toHaveLength(3);
  });
  it('übernimmt nichts doppelt, wenn die Quelle schon existiert', () => {
    const r = migriereUcTodos(ucs, [task({ id: 1, quelle: 'uc-todo:3:t1' })], '2026-12-04');
    expect(r.anzahl).toBe(1);
  });
  it('liefert die Aufgaben eines Use Cases als To-dos und erkennt Änderungen', () => {
    const tasks = [task({ id: 5, title: 'Kickoff', bezuege: [{ typ: 'usecase', id: 3 }] }), task({ id: 6, title: 'Andere' })];
    const alt = todosAusTasks(tasks, 3);
    expect(alt).toEqual([{ id: '5', text: 'Kickoff', completed: false, dueDate: undefined }]);
    const d = todoDiff(alt, [{ ...alt[0], completed: true }, { id: 'neu', text: 'Neu', completed: false }]);
    expect(d.geaendert).toEqual([{ id: 5, patch: { status: 'erledigt' } }]);
    expect(d.neu.map((t) => t.text)).toEqual(['Neu']);
    expect(todoDiff(alt, []).entfernt).toEqual([5]);
  });
});

describe('Vorschläge', () => {
  const kat = ['Öffentlichkeitsarbeit', 'Gremien'];
  const bez = (text: string) => vorschlaege(text, quellen(), kat).map((v) => v.bezug ?? v.kategorie);
  it('ordnet Stichworte ZA/Mittelabruf der jüngsten Entwurfs-ZA zu', () => {
    expect(bez('Mittelabruf in profi online vorbereiten')).toContainEqual({ typ: 'za', id: 2 });
  });
  it('erkennt Vergaben, Use Cases, Partner, Personen, Belege und Kategorien', () => {
    expect(bez('Angebote Booster 2 prüfen')).toContainEqual({ typ: 'vergabe', id: 7 });
    expect(bez('Termin mit Sihl abstimmen')).toContainEqual({ typ: 'usecase', id: 3 });
    expect(bez('GKD zurückrufen')).toContainEqual({ typ: 'partner', id: 4 });
    expect(bez('Stundenzettel Beispiel einsammeln')).toContainEqual({ typ: 'personal', id: 2 });
    expect(bez('Rückfrage zu RE-2026-114')).toContainEqual({ typ: 'rechnung', id: 9 });
    expect(bez('Vorlage für die Gremiensitzung')).toContain('Gremien');
  });
  it('schlägt keine bereits vorhandenen Bezüge vor und bleibt bei Allerweltstext leer', () => {
    expect(vorschlaege('Termin mit Sihl', quellen(), kat, [{ typ: 'usecase', id: 3 }])).toEqual([]);
    expect(vorschlaege('Kaffee kaufen', quellen(), kat)).toEqual([]);
  });
});

describe('Kategorien', () => {
  it('benennt um und entfernt über alle Aufgaben', () => {
    const tasks = [task({ id: 1, kategorien: ['Gremien', 'Presse'] }), task({ id: 2 })];
    expect(kategorieUmbenennen(tasks, 'Gremien', 'Presse')[0].kategorien).toEqual(['Presse']);
    expect(kategorieEntfernen(tasks, 'Gremien')[0].kategorien).toEqual(['Presse']);
  });
});
