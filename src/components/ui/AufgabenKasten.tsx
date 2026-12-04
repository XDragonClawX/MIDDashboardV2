import { useState } from 'react';
import type { Task, TaskBezug } from '../../types';
import { bezuegeVon, mitBezuegen, sortiereAufgaben } from '../../aufgaben';
import { formatDate } from '../../utils';
import { CheckCircle2, Circle, ListTodo, Plus } from 'lucide-react';

/**
 * Aufgaben eines Objekts (Partner, ZA, Vergabe …) direkt im Modul:
 * zeigt die zugeordneten Aufgaben der zentralen Liste und legt neue mit diesem Bezug an.
 */
export default function AufgabenKasten({
  bezug,
  tasks,
  onAddTask,
  onUpdateTask,
  onOpenAlle,
  titel = 'Aufgaben',
  heuteISO,
}: {
  bezug: TaskBezug;
  tasks: Task[];
  onAddTask: (t: Omit<Task, 'id' | 'createdAt'>) => void;
  onUpdateTask: (id: number, patch: Partial<Task>) => void;
  onOpenAlle?: () => void;
  titel?: string;
  heuteISO: string;
}) {
  const [text, setText] = useState('');
  const [zeigeErledigt, setZeigeErledigt] = useState(false);
  const eigene = sortiereAufgaben(tasks.filter((t) => bezuegeVon(t).some((b) => b.typ === bezug.typ && b.id === bezug.id)));
  const offen = eigene.filter((t) => t.status !== 'erledigt');
  const erledigt = eigene.length - offen.length;
  const liste = zeigeErledigt ? eigene : offen;
  const anlegen = () => {
    if (!text.trim()) return;
    onAddTask(mitBezuegen({ title: text.trim(), description: '', dueDate: null, status: 'offen', priority: 'mittel', kategorien: [] } as Omit<Task, 'id' | 'createdAt'>, [bezug]));
    setText('');
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white" aria-label={titel}>
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <h3 className="text-sm font-semibold text-zs-blau-schwarz inline-flex items-center gap-1.5">
          <ListTodo className="w-4 h-4 text-petrol" /> {titel}
          <span className="text-xs font-normal text-zinc-500 tabular-nums">
            {offen.length} offen{erledigt ? ` · ${erledigt} erledigt` : ''}
          </span>
        </h3>
        <div className="flex gap-2 text-xs">
          {erledigt > 0 && (
            <button type="button" className="text-zinc-600 hover:text-petrol cursor-pointer" onClick={() => setZeigeErledigt((v) => !v)}>
              {zeigeErledigt ? 'Erledigte ausblenden' : 'Erledigte zeigen'}
            </button>
          )}
          {onOpenAlle && (
            <button type="button" className="text-petrol-dark font-medium hover:underline cursor-pointer" onClick={onOpenAlle}>
              Zur Aufgabenliste
            </button>
          )}
        </div>
      </div>
      <ul className="px-2">
        {liste.length === 0 && <li className="px-2 py-2 text-xs text-zinc-500">Keine offenen Aufgaben.</li>}
        {liste.map((t) => {
          const ueber = t.status !== 'erledigt' && !!t.dueDate && t.dueDate < heuteISO;
          return (
            <li key={t.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-50">
              <button
                type="button"
                className="mt-0.5 cursor-pointer text-zinc-400 hover:text-petrol shrink-0"
                onClick={() => onUpdateTask(t.id, { status: t.status === 'erledigt' ? 'offen' : 'erledigt' })}
                aria-label={t.status === 'erledigt' ? `„${t.title}“ wieder öffnen` : `„${t.title}“ als erledigt markieren`}
              >
                {t.status === 'erledigt' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Circle className="w-4 h-4" />}
              </button>
              <span className={`flex-1 text-sm ${t.status === 'erledigt' ? 'line-through text-zinc-500' : 'text-zinc-800'}`}>{t.title}</span>
              {t.dueDate && <span className={`text-xs tabular-nums ${ueber ? 'text-red-700 font-semibold' : 'text-zinc-600'}`}>{formatDate(t.dueDate)}</span>}
            </li>
          );
        })}
      </ul>
      <div className="flex gap-1 p-2 border-t border-zinc-100">
        <input
          className="flex-1 h-8 px-2 text-sm rounded-lg border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-petrol/30"
          placeholder="Aufgabe hinzufügen …"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault(); // steht ggf. in einem fremden Formular (ZA-Editor)
              anlegen();
            }
          }}
          aria-label={`Aufgabe zu ${titel} hinzufügen`}
        />
        <button type="button" onClick={anlegen} className="h-8 w-8 rounded-lg bg-petrol text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-50" disabled={!text.trim()} aria-label="Hinzufügen">
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
