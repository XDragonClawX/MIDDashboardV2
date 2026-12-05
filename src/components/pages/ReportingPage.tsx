import * as XLSX from 'xlsx';
import { FileText, Printer, Download, Table2, ClipboardList, Receipt, Gavel, Lightbulb } from 'lucide-react';
import type { Rechnungsbeleg, Task, UseCase, Vergabe } from '../../types';
import type { Frist } from '../../fristen';
import type { AufgabenQuellen } from '../../aufgaben';
import { bezugLabel } from '../../aufgaben';
import { uebergabeZeilen } from '../../belege';
import { Karte, PageHeader, btnPrimaer, btnSekundaer } from '../ui/PmUi';

/**
 * Berichte (Light): Gremienbericht, Sachbericht und Excel-Exporte zum Projektstand.
 * Finanzberichte (Belegjournale, Forecast, Quartalsbericht) entfallen; sie liegen beim Finanzteam.
 */
interface Props {
  rechnungen: Rechnungsbeleg[];
  vergaben: Vergabe[];
  usecases: UseCase[];
  tasks: Task[];
  fristen: Frist[];
  quellen: AufgabenQuellen;
  heuteISO: string;
  onGremienbericht: () => void;
  onSachbericht: () => void;
}

const STATUS_AUFGABE: Record<Task['status'], string> = { offen: 'offen', in_bearbeitung: 'in Bearbeitung', erledigt: 'erledigt' };

export default function ReportingPage({ rechnungen, vergaben, usecases, tasks, fristen, quellen, heuteISO, onGremienbericht, onSachbericht }: Props) {
  const blaetter = {
    useCases: () =>
      usecases.map((u) => ({
        Titel: u.titel,
        Unternehmen: u.unternehmen,
        'Start-up / Lösungspartner': u.startupPartner || '',
        Branche: u.branche,
        Reifegrad: u.reifegrad,
        Status: u.status,
        Batch: u.batch,
        Deadline: u.deadline,
      })),
    vergaben: () =>
      vergaben.map((v) => ({
        Titel: v.titel,
        Auftragnehmer: v.auftragnehmer,
        Vergabeart: v.vergabeart,
        'Auftragswert (€)': v.auftragswert,
        Status: v.status,
        Angebotsfrist: v.abgabeFrist || '',
        Zuschlag: v.zuschlagsDatum || '',
        Vertragsende: v.vertragsende || '',
      })),
    aufgaben: () =>
      tasks.map((t) => ({
        Aufgabe: t.title,
        Status: STATUS_AUFGABE[t.status] ?? t.status,
        Priorität: t.priority,
        Fällig: t.dueDate || '',
        Bezug: (t.bezuege ?? []).map((b) => bezugLabel(b, quellen)).join('; '),
        Kategorien: (t.kategorien ?? []).join(', '),
      })),
    fristen: () =>
      fristen
        .filter((f) => !f.erledigt)
        .map((f) => ({ Datum: f.datum, Frist: f.titel, Bereich: f.kategorie })),
    rechnungen: () => uebergabeZeilen(rechnungen, quellen),
  };

  const exportiere = (dateiname: string, teile: { name: string; zeilen: Record<string, unknown>[] }[]) => {
    const wb = XLSX.utils.book_new();
    teile.forEach((t) => {
      const ws = XLSX.utils.json_to_sheet(t.zeilen.length ? t.zeilen : [{ Hinweis: 'Keine Einträge' }]);
      XLSX.utils.book_append_sheet(wb, ws, t.name);
    });
    XLSX.writeFile(wb, `${dateiname}_${heuteISO}.xlsx`);
  };

  const exporte = [
    { icon: Lightbulb, titel: 'Use Cases', anzahl: usecases.length, los: () => exportiere('UseCases', [{ name: 'Use Cases', zeilen: blaetter.useCases() }]) },
    { icon: Gavel, titel: 'Vergaben', anzahl: vergaben.length, los: () => exportiere('Vergaben', [{ name: 'Vergaben', zeilen: blaetter.vergaben() }]) },
    { icon: ClipboardList, titel: 'Aufgaben', anzahl: tasks.length, los: () => exportiere('Aufgaben', [{ name: 'Aufgaben', zeilen: blaetter.aufgaben() }]) },
    { icon: Receipt, titel: 'Rechnungsablage', anzahl: rechnungen.length, los: () => exportiere('Rechnungen', [{ name: 'Rechnungen', zeilen: blaetter.rechnungen() }]) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        titel="Berichte"
        untertitel="Gremienbericht, Sachbericht und Exporte zum Projektstand. Finanzberichte erstellt das Finanzteam."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Karte titel="Gremienbericht">
          <div className="flex gap-4">
            <div className="shrink-0 w-11 h-11 rounded-lg bg-petrol/10 text-petrol flex items-center justify-center">
              <Printer size={20} aria-hidden="true" />
            </div>
            <div className="space-y-3">
              <p className="text-sm text-zinc-600">
                Zwei DIN-A4-Seiten für Aufsichtsrat oder Lenkungskreis: Meilensteine, Fristen, Aufgaben, Use Cases, Vergaben, Wirkung und
                Stand der Rechnungsablage. Öffnet den Druckdialog, dort als PDF speichern.
              </p>
              <button type="button" onClick={onGremienbericht} className={btnPrimaer}>
                <FileText size={14} aria-hidden="true" /> Gremienbericht erstellen
              </button>
            </div>
          </div>
        </Karte>

        <Karte titel="Sachbericht">
          <div className="flex gap-4">
            <div className="shrink-0 w-11 h-11 rounded-lg bg-petrol/10 text-petrol flex items-center justify-center">
              <FileText size={20} aria-hidden="true" />
            </div>
            <div className="space-y-3">
              <p className="text-sm text-zinc-600">
                Zwischen- oder Schlussbericht mit vorbefüllten Abschnitten. Den Abschnitt zur finanziellen Umsetzung ergänzt das Finanzteam.
              </p>
              <button type="button" onClick={onSachbericht} className={btnSekundaer}>
                Zur Projektsteuerung
              </button>
            </div>
          </div>
        </Karte>
      </div>

      <Karte
        titel="Excel-Exporte"
        aktion={
          <button
            type="button"
            className={btnPrimaer}
            onClick={() =>
              exportiere('Projektstand', [
                { name: 'Use Cases', zeilen: blaetter.useCases() },
                { name: 'Vergaben', zeilen: blaetter.vergaben() },
                { name: 'Aufgaben', zeilen: blaetter.aufgaben() },
                { name: 'Fristen', zeilen: blaetter.fristen() },
                { name: 'Rechnungen', zeilen: blaetter.rechnungen() },
              ])
            }
          >
            <Table2 size={14} aria-hidden="true" /> Gesamtstand (alle Blätter)
          </button>
        }
      >
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {exporte.map(({ icon: Icon, titel, anzahl, los }) => (
            <li key={titel}>
              <button
                type="button"
                onClick={los}
                className="w-full text-left rounded-lg border border-zinc-200 hover:border-petrol/50 hover:bg-zinc-50 px-4 py-3 flex items-center gap-3 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-petrol"
              >
                <Icon size={18} className="text-petrol shrink-0" aria-hidden="true" />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-zs-blau-schwarz">{titel}</span>
                  <span className="block text-xs text-zinc-500">{anzahl} Einträge</span>
                </span>
                <Download size={14} className="text-zinc-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-zinc-500 mt-3">
          Der Rechnungsexport enthält Steller, Nummer, Datum, Brutto, Zuordnung, Übergabestatus und Notiz – dasselbe Format wie die
          Übergabeliste in der Rechnungsablage.
        </p>
      </Karte>
    </div>
  );
}
