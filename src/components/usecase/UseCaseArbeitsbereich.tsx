import React from 'react';
import { CheckSquare, Square, Trash2, FileText, Copy, Download, Printer, Check, Receipt, FolderOpen, NotebookPen, Building2 } from 'lucide-react';
import { BewegteListe, Haken, ListenEintrag } from '../ui/Bewegung';
import type { UseCase, Rechnungsbeleg } from '../../types';
import { formatEuro, formatDate, getUseCaseSteckbrief } from '../../utils';
import { exportiereSteckbriefMarkdown } from './steckbriefAktionen';
import { PartnerBoxen } from './UseCasePartnerBoxen';
import { hatPartnerAbschnitt } from '../../usecase3d/abschnitte';

export type NotizTyp = 'update' | 'meilenstein' | 'problem' | 'meeting';

export interface UseCaseNotiz {
  id: number;
  text: string;
  type: string;
  date: string;
}

export interface UseCaseArbeitsbereichProps {
  uc: UseCase;

  // To-dos
  todoText: string;
  onTodoTextChange: (text: string) => void;
  todoDueDate: string;
  onTodoDueDateChange: (date: string) => void;
  onToggleTodo: (ucId: number, todoId: string) => void;
  onAddTodo: (ucId: number, text: string, dueDate?: string) => void;
  onDeleteTodo: (ucId: number, todoId: string) => void;

  // Verknüpfte Rechnungen
  invoices: Rechnungsbeleg[];
  invoicesSum: number;
  assignableInvoices: Rechnungsbeleg[];
  assocInvoiceId: string;
  onAssocInvoiceIdChange: (id: string) => void;
  onAddInvoiceAssociation: () => void;
  onUnlinkInvoice: (ucId: number, invoiceId: number) => void;

  // Timeline-Notizen
  notes: UseCaseNotiz[];
  newNoteText: string;
  onNewNoteTextChange: (text: string) => void;
  newNoteType: NotizTyp;
  onNewNoteTypeChange: (type: NotizTyp) => void;
  onAddNoteSubmit: (e: React.FormEvent) => void;
  onDeleteNote: (ucId: number, noteId: number) => void;

  // Steckbrief
  steckbriefCopied: boolean;
  onSteckbriefKopieren: () => void;
}

const karte = 'bg-white rounded-xl border border-zinc-200/80 shadow-sm p-5 space-y-3 print:shadow-none print:break-inside-avoid';
const kartenTitel = 'font-display text-sm font-semibold text-zs-blau-schwarz flex items-center gap-2';

/**
 * Alle Inhalte der früheren Seitenleiste (beide Reiter) untereinander bzw. zweispaltig ab `lg`.
 * Zustände und Handler kommen unverändert aus der UseCasePage.
 */
export function UseCaseArbeitsbereich(props: UseCaseArbeitsbereichProps) {
  const {
    uc,
    todoText,
    onTodoTextChange,
    todoDueDate,
    onTodoDueDateChange,
    onToggleTodo,
    onAddTodo,
    onDeleteTodo,
    invoices,
    invoicesSum,
    assignableInvoices,
    assocInvoiceId,
    onAssocInvoiceIdChange,
    onAddInvoiceAssociation,
    onUnlinkInvoice,
    notes,
    newNoteText,
    onNewNoteTextChange,
    newNoteType,
    onNewNoteTypeChange,
    onAddNoteSubmit,
    onDeleteNote,
    steckbriefCopied,
    onSteckbriefKopieren,
  } = props;

  const sb = getUseCaseSteckbrief(uc);

  const todoAnlegen = () => {
    if (todoText.trim()) {
      onAddTodo(uc.id, todoText, todoDueDate);
      onTodoTextChange('');
      onTodoDueDateChange('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* ── Linke Spalte ── */}
        <div className="space-y-6 min-w-0">
          {/* ── INTERAKTIVE TO-DOS & NÄCHSTE SCHRITTE ── */}
          <section className={karte} aria-label="Nächste To-Dos & Aufgaben">
            <div className="flex justify-between items-baseline gap-2">
              <h3 className={kartenTitel}>
                <CheckSquare className="w-4 h-4 text-zs-textil-gruen-text" aria-hidden="true" />
                Nächste To-Dos &amp; Aufgaben
              </h3>
              {uc.todos && uc.todos.length > 0 && (
                <span className="text-xs font-bold text-[#2a7060] bg-[#58B49D]/10 px-2 py-0.5 rounded-md whitespace-nowrap">
                  {uc.todos.filter((t) => t.completed).length} von {uc.todos.length} erledigt
                </span>
              )}
            </div>

            <div className="relative space-y-2">
              {(!uc.todos || uc.todos.length === 0) ? (
                <div className="text-zinc-500 text-xs italic bg-zinc-50 p-3 rounded-lg border border-dashed border-zinc-200">
                  Noch keine To-Dos hinterlegt. Nutzen Sie das Formular unten, um nächste Schritte anzulegen.
                </div>
              ) : (
                <BewegteListe>
                {uc.todos.map((todo) => (
                  <ListenEintrag
                    key={todo.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-colors ${
                      todo.completed
                        ? 'bg-zinc-50 border-zinc-200/60 text-zinc-500'
                        : 'bg-white border-zinc-200 hover:border-zs-blau-schwarz text-zinc-800'
                    }`}
                  >
                    <div
                      className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer"
                      onClick={() => onToggleTodo(uc.id, todo.id)}
                    >
                      <button type="button" className="text-zinc-500 hover:text-zs-blau-schwarz shrink-0">
                        <Haken an={!!todo.completed}>
                          {todo.completed ? (
                            <CheckSquare className="w-4 h-4 text-zs-textil-gruen-text" />
                          ) : (
                            <Square className="w-4 h-4 text-zinc-500" />
                          )}
                        </Haken>
                      </button>
                      <span className={`break-words min-w-0 ${todo.completed ? 'line-through text-zinc-500' : 'font-medium'}`}>
                        {todo.text}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {todo.dueDate && (
                        <span className="text-xs font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md">
                          {formatDate(todo.dueDate)}
                        </span>
                      )}
                      <button
                        onClick={() => onDeleteTodo(uc.id, todo.id)}
                        className="text-red-600 hover:text-red-600 hover:bg-red-50 p-1 rounded-md cursor-pointer"
                        title="Löschen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </ListenEintrag>
                ))}
                </BewegteListe>
              )}
            </div>

            {/* To-do anlegen */}
            <div className="bg-zinc-50 p-3 rounded-xl border border-zinc-200/80 space-y-2 print:hidden">
              <div className="text-xs font-medium text-zinc-500">+ Neues To-Do hinzufügen</div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="z.B. Machbarkeitsanalyse mit Startup abstimmen..."
                  value={todoText}
                  onChange={(e) => onTodoTextChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      todoAnlegen();
                    }
                  }}
                  className="flex-1 min-w-[12rem] px-3 py-1.5 text-xs bg-white border border-zinc-250 rounded-lg outline-none focus:border-zs-blau-schwarz"
                />
                <input
                  type="date"
                  value={todoDueDate}
                  onChange={(e) => onTodoDueDateChange(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-white border border-zinc-250 rounded-lg outline-none focus:border-zs-blau-schwarz tabular-nums text-zinc-600"
                />
                <button
                  type="button"
                  onClick={todoAnlegen}
                  className="px-4 py-1.5 bg-zs-blau-schwarz text-zs-signal-gelb font-bold text-xs rounded-lg hover:opacity-90 transition cursor-pointer"
                >
                  Hinzufügen
                </button>
              </div>
            </div>
          </section>

          {/* ── VERKNÜPFTE RECHNUNGEN ── */}
          <section className={karte} aria-label="Verknüpfte Sachmittel-Belege">
            <div className="flex justify-between items-baseline gap-2">
              <h3 className={kartenTitel}>
                <Receipt className="w-4 h-4 text-zinc-600" aria-hidden="true" />
                Verknüpfte Sachmittel-Belege
              </h3>
              <span className="text-xs font-bold text-zs-textil-gruen-text bg-zs-textil-gruen/10 px-2 py-0.5 rounded-md whitespace-nowrap">
                {formatEuro(invoicesSum)} netto
              </span>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {invoices.length === 0 ? (
                <div className="text-zinc-500 text-xs italic bg-zinc-50 p-2.5 rounded-lg border border-dashed border-zinc-200">
                  Noch keine Sachmittelrechnungen verknüpft.
                </div>
              ) : (
                invoices.map((r) => (
                  <div key={r.id} className="flex justify-between items-center bg-zinc-50 p-2.5 rounded-lg border border-zinc-150 text-xs">
                    <div className="truncate max-w-[70%] font-semibold text-zinc-800">
                      {r.rechnungsnummer} &middot; {r.rechnungssteller}
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <strong>{formatEuro(r.betragNetto)}</strong>
                      <button
                        onClick={() => onUnlinkInvoice(uc.id, r.id)}
                        className="text-red-600 font-bold hover:bg-red-50 p-1 rounded-md cursor-pointer"
                        title="Zuordnung entfernen"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {assignableInvoices.length > 0 && (
              <div className="flex gap-2 pt-1 print:hidden">
                <select
                  value={assocInvoiceId}
                  onChange={(e) => onAssocInvoiceIdChange(e.target.value)}
                  aria-label="Rechnung zuordnen"
                  className="flex-grow min-w-0 px-2 py-1.5 bg-zinc-50 border border-zinc-300 rounded-lg text-xs outline-none focus:border-zs-blau-schwarz text-left"
                >
                  <option value="">-- Neue Rechnung zuordnen --</option>
                  {assignableInvoices.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.rechnungsnummer} ({r.rechnungssteller}) &middot; {formatEuro(r.betragNetto)}
                    </option>
                  ))}
                </select>
                <button
                  onClick={onAddInvoiceAssociation}
                  className="px-3.5 py-1.5 rounded-full bg-zs-blau-schwarz text-zs-signal-gelb text-xs font-bold transition hover:opacity-90 cursor-pointer"
                >
                  Verknüpfen
                </button>
              </div>
            )}
          </section>

          {/* ── EXTERNE LINKS & DOKUMENTATION ── */}
          <section className={karte} aria-label="Dokumentation & Cloud-Speicher">
            <h3 className={kartenTitel}>
              <FolderOpen className="w-4 h-4 text-zinc-600" aria-hidden="true" />
              Dokumentation &amp; Cloud-Speicher
            </h3>
            <div className="flex gap-2 flex-wrap">
              {uc.sharepointUrl ? (
                <a
                  href={uc.sharepointUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-700 bg-zinc-50 hover:bg-zs-blau-schwarz hover:text-zs-signal-gelb border border-zinc-200 rounded-full transition"
                >
                  📂 SharePoint-Ordner öffnen
                </a>
              ) : (
                <span className="text-xs text-zinc-500 italic">Kein SharePoint Link definiert.</span>
              )}
              {uc.websiteUrl && (
                <a
                  href={uc.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs font-semibold text-[#2a7060] bg-[#58B49D]/10 hover:bg-zs-textil-gruen hover:text-white border border-[#58B49D]/20 rounded-full transition"
                >
                  🌐 zukunftsstoff.de Pilotsteckbrief
                </a>
              )}
            </div>
          </section>
        </div>

        {/* ── Rechte Spalte ── */}
        <div className="space-y-6 min-w-0">
          {/* ── PARTNER (nur wenn es keinen Partner-Erzählabschnitt gibt, damit die Links erreichbar bleiben) ── */}
          {!hatPartnerAbschnitt(uc) && (
            <section className={karte} aria-label="Beteiligte Partner & Stakeholder">
              <h3 className={kartenTitel}>
                <Building2 className="w-4 h-4 text-zinc-600" aria-hidden="true" />
                Beteiligte Partner &amp; Stakeholder
              </h3>
              <PartnerBoxen uc={uc} />
            </section>
          )}

          {/* ── TIMELINE NOTES ── */}
          <section className={karte} aria-label="Fortschrittsverlauf & Notizen">
            <h3 className={kartenTitel}>
              <NotebookPen className="w-4 h-4 text-zinc-600" aria-hidden="true" />
              Fortschrittsverlauf &amp; Notizen
            </h3>

            <form onSubmit={onAddNoteSubmit} className="bg-zinc-50 p-3 rounded-xl border border-zinc-200/80 space-y-2.5 print:hidden">
              <div className="flex gap-1.5 flex-wrap">
                {(['update', 'meilenstein', 'meeting', 'problem'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onNewNoteTypeChange(type)}
                    className={`px-2.5 py-0.5 rounded-full text-xs  font-bold cursor-pointer transition border ${
                      newNoteType === type
                        ? 'bg-zs-blau-schwarz border-zs-blau-schwarz text-zs-signal-gelb'
                        : 'bg-white border-zinc-200 text-zinc-500 hover:border-zinc-300'
                    }`}
                  >
                    {type === 'meilenstein' ? '★ ' : type === 'problem' ? '⚠ ' : ''}{type}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Statusupdate oder Notiz eingeben..."
                value={newNoteText}
                onChange={(e) => onNewNoteTextChange(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-zinc-200 outline-none focus:border-zs-blau-schwarz rounded-lg text-xs"
                required
              />
              <div className="flex justify-between items-center text-xs text-zinc-500 tabular-nums">
                <span>Revisionssicher protokolliert</span>
                <button
                  type="submit"
                  className="px-3 py-1 bg-zs-blau-schwarz text-zs-signal-gelb rounded-full font-bold cursor-pointer hover:bg-zs-blau-schwarz/90"
                >
                  Speichern
                </button>
              </div>
            </form>

            <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-1.5 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-zinc-200">
              {notes.length === 0 ? (
                <div className="text-zinc-500 text-xs italic pl-1">Noch keine Statusnotizen vorhanden.</div>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="relative text-xs leading-normal">
                    <div className={`absolute -left-[18.5px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
                      n.type === 'meilenstein' ? 'bg-zs-signal-gelb shadow-[0_0_0_1px_#041422/20]' :
                      n.type === 'problem' ? 'bg-red-500' :
                      n.type === 'meeting' ? 'bg-zs-textil-gruen' :
                      'bg-zs-blau-schwarz'
                    }`} />
                    <div className="flex justify-between items-baseline text-xs text-zinc-500 mb-0.5 tabular-nums">
                      <span className="font-semibold uppercase text-zinc-500">{n.type} &middot; {formatDate(n.date)}</span>
                      <button
                        onClick={() => onDeleteNote(uc.id, n.id)}
                        className="text-red-600 opacity-40 hover:opacity-100 hover:text-red-600 font-bold ml-2 cursor-pointer"
                      >
                        Löschen
                      </button>
                    </div>
                    <p className="text-zinc-700 font-sans break-words">{n.text}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* ── PROJEKTBESCHREIBUNG ── */}
          <section className={karte} aria-label="Projektbeschreibung">
            <h3 className={kartenTitel}>
              <FileText className="w-4 h-4 text-zinc-600" aria-hidden="true" />
              Projektbeschreibung
            </h3>
            <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200/70 text-xs font-sans text-zinc-700 leading-relaxed space-y-2 break-words">
              <p>{uc.projektbeschreibung || 'Keine detaillierte Projektbeschreibung hinterlegt.'}</p>
              {uc.risiken && (
                <div className="mt-2 pt-2 border-t border-zinc-200/60 text-xs text-zinc-600">
                  <strong className="text-amber-800">Risiken &amp; Auflagen:</strong> {uc.risiken}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ── 6-FELDER-STECKBRIEF & EXPORT ── */}
      <section className={`${karte} scroll-mt-20`} aria-label="6-Felder-Steckbrief & Export" data-anker="steckbrief">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 tabIndex={-1} className={`${kartenTitel} outline-none`}>6-Felder-Steckbrief &amp; Export</h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onSteckbriefKopieren}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              {steckbriefCopied ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
              {steckbriefCopied ? 'Kopiert' : 'Text kopieren'}
            </button>
            <button
              type="button"
              onClick={() => exportiereSteckbriefMarkdown(uc)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <Download className="w-3 h-3" /> .md Export
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <Printer className="w-3 h-3" /> Drucken
            </button>
          </div>
        </div>
        <p className="text-xs font-medium text-zinc-500">Steckbrief-Schema (6 Pflichtfelder)</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { nr: '1. Titel', val: sb.titel },
            { nr: '2. Partner', val: sb.partner },
            { nr: '3. Problemstellung', val: sb.problemstellung },
            { nr: '4. Lösungsansatz', val: sb.loesungsansatz },
            { nr: '5. Status & Next Steps', val: sb.statusNextSteps },
            { nr: '6. Standort-Mehrwert', val: sb.standortMehrwert },
          ].map((field) => (
            <div key={field.nr} className="p-3.5 rounded-xl border border-zinc-200 bg-white space-y-1 min-w-0">
              <div className="text-xs font-medium text-zinc-500">{field.nr}</div>
              <div className="text-xs text-zs-blau-schwarz leading-relaxed whitespace-pre-line break-words">
                {field.val}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
