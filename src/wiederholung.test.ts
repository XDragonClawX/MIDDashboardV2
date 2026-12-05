import { describe, it, expect } from 'vitest';
import { ergaenzeFolgeaufgaben, naechsteFrist, plusRhythmus } from './wiederholung';
import type { Task } from './types';

describe('plusRhythmus', () => {
  it('rechnet Wochen, Monate, Quartale, Jahre', () => {
    expect(plusRhythmus('2026-12-28', 'woechentlich')).toBe('2027-01-04');
    expect(plusRhythmus('2026-12-28', 'zweiwoechentlich')).toBe('2027-01-11');
    expect(plusRhythmus('2026-12-15', 'monatlich')).toBe('2027-01-15');
    expect(plusRhythmus('2026-11-30', 'quartalsweise')).toBe('2027-02-28');
    expect(plusRhythmus('2028-02-29', 'jaehrlich')).toBe('2029-02-28');
  });
  it('bleibt am Monatsende statt überzulaufen', () => {
    expect(plusRhythmus('2027-01-31', 'monatlich')).toBe('2027-02-28');
  });
});

describe('naechsteFrist', () => {
  it('liegt immer nach heute', () => {
    expect(naechsteFrist('2026-12-01', 'monatlich', '2026-12-05')).toBe('2027-01-01');
    expect(naechsteFrist('2026-09-01', 'monatlich', '2026-12-05')).toBe('2027-01-01');
    expect(naechsteFrist('2026-12-05', 'woechentlich', '2026-12-05')).toBe('2026-12-12');
    expect(naechsteFrist('2026-12-20', 'monatlich', '2026-12-05')).toBe('2027-01-20');
    expect(naechsteFrist(null, 'woechentlich', '2026-12-05')).toBe('2026-12-12');
  });
});

describe('ergaenzeFolgeaufgaben', () => {
  const basis: Task = {
    id: 3, title: 'Jour fixe vorbereiten', description: 'Agenda', dueDate: '2026-12-04', status: 'offen', priority: 'hoch',
    kategorien: ['Gremien'], bezuege: [{ typ: 'usecase', id: 2 }], useCaseId: 2, wiederholung: 'woechentlich', createdAt: '2026-11-01', zugeordnetAm: '2026-11-02',
  };
  const andere: Task = { id: 7, title: 'x', description: '', dueDate: null, status: 'offen', priority: 'mittel', createdAt: '2026-11-01' };

  it('legt beim Erledigen die Folgeaufgabe an', () => {
    const erledigt = { ...basis, status: 'erledigt' as const, erledigtAm: '2026-12-05' };
    const { tasks, neu } = ergaenzeFolgeaufgaben([basis, andere], [erledigt, andere], '2026-12-05');
    expect(neu).toHaveLength(1);
    const f = neu[0];
    expect(f).toMatchObject({ id: 8, status: 'offen', dueDate: '2026-12-11', priority: 'hoch', wiederholung: 'woechentlich', kategorien: ['Gremien'], useCaseId: 2 });
    expect(f.erledigtAm).toBeUndefined();
    expect(f.zugeordnetAm).toBe('2026-12-05');
    expect(tasks.find((t) => t.id === 3)!.folgeId).toBe(8);
    expect(tasks).toHaveLength(3);
  });
  it('erzeugt beim Wiederöffnen und erneuten Erledigen keine zweite Folge', () => {
    const mitFolge = { ...basis, folgeId: 8 };
    const { neu } = ergaenzeFolgeaufgaben([mitFolge], [{ ...mitFolge, status: 'erledigt' }], '2026-12-05');
    expect(neu).toHaveLength(0);
  });
  it('ignoriert nicht wiederkehrende und bereits erledigte Aufgaben', () => {
    const r = ergaenzeFolgeaufgaben([andere], [{ ...andere, status: 'erledigt' }], '2026-12-05');
    expect(r.neu).toHaveLength(0);
    const e = { ...basis, status: 'erledigt' as const };
    expect(ergaenzeFolgeaufgaben([e], [{ ...e, title: 'neu' }], '2026-12-05').neu).toHaveLength(0);
  });
});
