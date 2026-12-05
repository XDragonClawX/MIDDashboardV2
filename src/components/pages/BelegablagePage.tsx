import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { AnimatePresence } from 'motion/react';
import { Download, Eye, FileUp, FileText, Pencil, Send, Trash2, X, Plus, Search, AlertTriangle } from 'lucide-react';
import type { BelegDatei, BezugTyp, Rechnungsbeleg, TaskBezug } from '../../types';
import { bezugLabel, bezugOptionen, type AufgabenQuellen } from '../../aufgaben';
import { ausDateiname, BELEG_BEZUG_TYPEN, belegBezuege, filterBelege, LIEGEFRIST_TAGE, liegtZuLange, uebergabeZeilen, type BelegEingabe, type BelegFilter } from '../../belege';
import { oeffneDatei, speichereDatei } from '../../belegDateien';
import { datumDE, euroDE } from '../../dokument';
import { Kachel, Karte, Leer, PageHeader, btnPrimaer, btnSekundaer, eingabe } from '../ui/PmUi';
import { ModalForm, OverlayBackdrop } from '../ui/Overlay';
import SaeulenDiagramm from '../ui/SaeulenDiagramm';
import { BELEG_SERIEN, rechnungenAusserhalb, rechnungenJeMonat } from '../../diagramme';

interface Props {
  rechnungen: Rechnungsbeleg[];
  quellen: AufgabenQuellen;
  heuteISO: string;
  onAblegen: (e: BelegEingabe, datei?: BelegDatei) => void;
  onAendern: (id: number, e: BelegEingabe) => void;
  onSetzeUebergabe: (ids: number[], datum: string | null) => void;
  onLoeschen: (id: number) => void;
}

interface Entwurf {
  id: number | null;
  e: BelegEingabe;
  datei?: BelegDatei;
  dublette?: Rechnungsbeleg;
}

const LEER: BelegEingabe = { rechnungssteller: '', rechnungsnummer: '', rechnungsdatum: '', betragBrutto: 0, leistungsbeschreibung: '', notiz: '', bezuege: [] };
const typLabel = (t: BezugTyp) => BELEG_BEZUG_TYPEN.find((b) => b.typ === t)?.label ?? t;

/** Rechnungen als PDF ablegen, zuordnen und an das Finanzteam übergeben. */
export default function BelegablagePage({ rechnungen, quellen, heuteISO, onAblegen, onAendern, onSetzeUebergabe, onLoeschen }: Props) {
  const [filter, setFilter] = useState<BelegFilter>('alle');
  const [suche, setSuche] = useState('');
  const [auswahl, setAuswahl] = useState<Set<number>>(new Set());
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [warteschlange, setWarteschlange] = useState<Entwurf[]>([]);
  const [ziehen, setZiehen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [loeschId, setLoeschId] = useState<number | null>(null);
  const dateiInput = useRef<HTMLInputElement>(null);

  const liste = useMemo(() => filterBelege(rechnungen, filter, suche, quellen, heuteISO), [rechnungen, filter, suche, quellen, heuteISO]);
  const ohne = rechnungen.filter((r) => belegBezuege(r).length === 0).length;
  const offen = rechnungen.filter((r) => !r.uebergebenAm).length;
  const liegend = rechnungen.filter((r) => liegtZuLange(r, heuteISO)).length;
  const summeOffen = rechnungen.filter((r) => !r.uebergebenAm).reduce((s, r) => s + (r.betragBrutto || 0), 0);

  // ── Hochladen ──
  const dateienAufnehmen = async (files: FileList | File[]) => {
    setFehler(null);
    const neu: Entwurf[] = [];
    for (const f of Array.from(files)) {
      if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) {
        setFehler(`„${f.name}“ ist keine PDF-Datei und wurde übersprungen.`);
        continue;
      }
      if (f.size > 25 * 1024 * 1024) {
        setFehler(`„${f.name}“ ist größer als 25 MB und wurde übersprungen.`);
        continue;
      }
      try {
        const { hash, aufServer } = await speichereDatei(f);
        const dublette = rechnungen.find((r) => r.datei?.hash === hash);
        neu.push({ id: null, e: { ...LEER, ...ausDateiname(f.name) }, datei: { name: f.name, groesse: f.size, typ: f.type || 'application/pdf', hash }, dublette });
        if (!aufServer && location.protocol.startsWith('http')) setFehler('Server nicht erreichbar: Die PDF liegt vorerst nur in diesem Browser.');
      } catch {
        setFehler(`„${f.name}“ konnte nicht gespeichert werden (Browser-Speicher nicht verfügbar).`);
      }
    }
    if (!neu.length) return;
    if (entwurf) setWarteschlange((w) => [...w, ...neu]);
    else {
      setEntwurf(neu[0]);
      setWarteschlange(neu.slice(1));
    }
  };

  const naechster = () => {
    setEntwurf(warteschlange[0] ?? null);
    setWarteschlange((w) => w.slice(1));
  };

  const speichern = () => {
    if (!entwurf) return;
    if (entwurf.id === null) onAblegen(entwurf.e, entwurf.datei);
    else onAendern(entwurf.id, entwurf.e);
    naechster();
  };

  const bearbeiten = (r: Rechnungsbeleg) =>
    setEntwurf({
      id: r.id,
      e: {
        rechnungssteller: r.rechnungssteller,
        rechnungsnummer: r.rechnungsnummer,
        rechnungsdatum: r.rechnungsdatum,
        betragBrutto: r.betragBrutto,
        leistungsbeschreibung: r.leistungsbeschreibung,
        notiz: r.notiz ?? '',
        bezuege: belegBezuege(r),
      },
      datei: r.datei,
    });

  const exportieren = (belege: Rechnungsbeleg[]) => {
    const ws = XLSX.utils.json_to_sheet(uebergabeZeilen(belege, quellen));
    ws['!cols'] = [{ wch: 12 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 36 }, { wch: 44 }, { wch: 30 }, { wch: 66 }, { wch: 12 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Übergabe');
    XLSX.writeFile(wb, `Rechnungen_Uebergabe_${heuteISO}.xlsx`);
  };

  const ausgewaehlt = rechnungen.filter((r) => auswahl.has(r.id));
  const toggle = (id: number) =>
    setAuswahl((a) => {
      const n = new Set(a);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const FILTER: { id: BelegFilter; label: string; n: number }[] = [
    { id: 'alle', label: 'Alle', n: rechnungen.length },
    { id: 'ohne', label: 'Ohne Zuordnung', n: ohne },
    { id: 'offen', label: 'Nicht übergeben', n: offen },
    ...(liegend ? [{ id: 'liegend' as BelegFilter, label: `Seit über ${LIEGEFRIST_TAGE} Tagen offen`, n: liegend }] : []),
    { id: 'uebergeben', label: 'Übergeben', n: rechnungen.length - offen },
    ...BELEG_BEZUG_TYPEN.map((t) => ({ id: `typ:${t.typ}` as BelegFilter, label: t.label, n: rechnungen.filter((r) => belegBezuege(r).some((b) => b.typ === t.typ)).length })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        titel="Rechnungsablage"
        untertitel="Rechnungen als PDF ablegen und Use Cases, Vergaben, Partnern oder Meilensteinen zuordnen. Prüfung, Förderfähigkeit und Abrechnung übernimmt das Finanzteam: Abgelegtes per Übergabeliste weitergeben."
      >
        <button type="button" className={btnSekundaer} onClick={() => exportieren(rechnungen.filter((r) => !r.uebergebenAm))} disabled={!offen}>
          <Download className="w-4 h-4" /> Übergabeliste (offen)
        </button>
        <button type="button" className={btnPrimaer} onClick={() => dateiInput.current?.click()}>
          <FileUp className="w-4 h-4" /> PDF ablegen
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kachel label="Abgelegte Rechnungen" wert={rechnungen.length} sub={`${rechnungen.filter((r) => r.datei).length} mit PDF`} />
        <Kachel label="Ohne Zuordnung" wert={ohne} sub={ohne ? 'bitte zuordnen' : 'alles zugeordnet'} ton={ohne ? 'warn' : 'gut'} />
        <Kachel
          label="Noch nicht übergeben"
          wert={offen}
          sub={liegend ? `davon ${liegend} seit über ${LIEGEFRIST_TAGE} Tagen` : offen ? 'an das Finanzteam übergeben' : 'alles übergeben'}
          ton={liegend ? 'kritisch' : offen ? 'warn' : 'gut'}
        />
        <Kachel label="Summe offen (brutto)" wert={euroDE(summeOffen)} sub="nur zur Information" />
      </div>

      {/* Ablagefläche */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setZiehen(true);
        }}
        onDragLeave={() => setZiehen(false)}
        onDrop={(e) => {
          e.preventDefault();
          setZiehen(false);
          if (e.dataTransfer.files.length) dateienAufnehmen(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${ziehen ? 'border-petrol bg-petrol/5' : 'border-zinc-300 bg-white'}`}
      >
        <FileUp className="w-8 h-8 mx-auto text-petrol" aria-hidden />
        <p className="mt-2 text-sm font-medium text-zs-blau-schwarz">PDF-Rechnungen hierher ziehen</p>
        <p className="text-xs text-zinc-600 mt-1">
          oder{' '}
          <button type="button" className="text-petrol-dark font-medium underline cursor-pointer" onClick={() => dateiInput.current?.click()}>
            Dateien auswählen
          </button>{' '}
          · mehrere möglich · Datum, Nummer und Absender werden aus dem Dateinamen vorgeschlagen
        </p>
        <input
          ref={dateiInput}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          aria-label="PDF-Rechnungen auswählen"
          onChange={(e) => {
            if (e.target.files?.length) dateienAufnehmen(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="mt-3 text-xs text-zinc-600 hover:text-petrol cursor-pointer"
          onClick={() => setEntwurf({ id: null, e: { ...LEER, rechnungsdatum: heuteISO } })}
        >
          Ohne PDF erfassen (Papierbeleg)
        </button>
        {fehler && (
          <p role="alert" className="mt-3 text-xs text-amber-800 inline-flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> {fehler}
          </p>
        )}
      </div>

      <Karte>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter">
            {FILTER.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer inline-flex items-center gap-1 ${filter === f.id ? 'bg-petrol text-white font-semibold' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
              >
                {f.label}
                <span className={`tabular-nums ${filter === f.id ? 'text-white/85' : 'text-zinc-500'}`}>{f.n}</span>
              </button>
            ))}
          </div>
          <label className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-zinc-500" aria-hidden />
            <input className={`${eingabe} pl-8 w-64`} placeholder="Absender, Nummer, Zuordnung …" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Rechnungen durchsuchen" />
          </label>
        </div>

        {auswahl.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-zs-blau-schwarz text-white rounded-xl px-3 py-2 text-sm mb-3" role="toolbar" aria-label="Sammelaktionen">
            <span className="font-semibold tabular-nums">{auswahl.size} ausgewählt</span>
            <button type="button" className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1 cursor-pointer" onClick={() => { onSetzeUebergabe([...auswahl], heuteISO); }}>
              <Send className="w-4 h-4" /> Als übergeben markieren
            </button>
            <button type="button" className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1 cursor-pointer" onClick={() => exportieren(ausgewaehlt)}>
              <Download className="w-4 h-4" /> Übergabeliste
            </button>
            <button type="button" className="ml-auto h-8 px-2 rounded-lg hover:bg-white/10 cursor-pointer" onClick={() => setAuswahl(new Set())}>
              Auswahl aufheben
            </button>
          </div>
        )}

        {liste.length === 0 ? (
          <Leer>{rechnungen.length === 0 ? 'Noch keine Rechnungen abgelegt. PDF oben hineinziehen.' : 'Keine Rechnungen in dieser Ansicht.'}</Leer>
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-zinc-600 border-b border-zinc-200">
                  <th className="pl-5 pr-3 py-2 w-12">
                    <input type="checkbox" className="accent-petrol" aria-label="Alle auswählen" checked={liste.every((r) => auswahl.has(r.id))} onChange={(e) => setAuswahl(e.target.checked ? new Set(liste.map((r) => r.id)) : new Set())} />
                  </th>
                  <th className="py-2 font-medium">Datum</th>
                  <th className="py-2 font-medium">Rechnungssteller · Nr.</th>
                  <th className="py-2 font-medium text-right">Brutto</th>
                  <th className="py-2 font-medium pl-4">Zuordnung</th>
                  <th className="py-2 font-medium">Übergabe</th>
                  <th className="py-2 pr-5 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {liste.map((r) => {
                  const b = belegBezuege(r);
                  return (
                    <tr key={r.id} className="border-b border-zinc-100 align-top hover:bg-zinc-50/60">
                      <td className="pl-5 pr-3 py-2.5">
                        <input type="checkbox" className="accent-petrol" checked={auswahl.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Rechnung ${r.rechnungsnummer || r.rechnungssteller} auswählen`} />
                      </td>
                      <td className="py-2.5 tabular-nums text-zinc-700 whitespace-nowrap">{datumDE(r.rechnungsdatum)}</td>
                      <td className="py-2.5">
                        <div className="font-medium text-zs-blau-schwarz">{r.rechnungssteller || '–'}</div>
                        <div className="text-xs text-zinc-600">
                          {r.rechnungsnummer || 'ohne Nummer'}
                          {r.leistungsbeschreibung ? ` · ${r.leistungsbeschreibung}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 text-right tabular-nums whitespace-nowrap">{euroDE(r.betragBrutto)}</td>
                      <td className="py-2.5 pl-4">
                        <div className="flex flex-wrap gap-1">
                          {b.length === 0 ? (
                            <button type="button" onClick={() => bearbeiten(r)} className="text-xs text-amber-800 font-medium underline cursor-pointer">
                              zuordnen
                            </button>
                          ) : (
                            b.map((x) => (
                              <span key={`${x.typ}-${x.id}`} className="inline-flex rounded-md bg-petrol/10 text-petrol-dark text-xs px-2 py-0.5 max-w-[15rem] truncate">
                                <span className="font-semibold mr-1">{typLabel(x.typ)}:</span> {bezugLabel(x, quellen)}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 whitespace-nowrap">
                        {r.uebergebenAm ? (
                          <button type="button" title="Übergabe zurücknehmen" onClick={() => onSetzeUebergabe([r.id], null)} className="text-xs text-emerald-700 font-medium cursor-pointer hover:underline">
                            {datumDE(r.uebergebenAm)}
                          </button>
                        ) : (
                          <button type="button" onClick={() => onSetzeUebergabe([r.id], heuteISO)} className="text-xs text-zinc-700 border border-zinc-200 rounded-md px-2 py-0.5 cursor-pointer hover:border-petrol hover:text-petrol inline-flex items-center gap-1">
                            <Send className="w-3 h-3" /> übergeben
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 pr-5">
                        <div className="flex justify-end gap-1">
                          {r.datei && (
                            <>
                              <button type="button" className="p-1.5 rounded-md text-zinc-600 hover:text-petrol hover:bg-zinc-100 cursor-pointer" title={`${r.datei.name} öffnen`} aria-label="PDF öffnen" onClick={async () => !(await oeffneDatei(r.datei!.hash, r.datei!.name)) && setFehler(`PDF „${r.datei!.name}“ ist in diesem Browser nicht vorhanden und auf dem Server nicht erreichbar.`)}>
                                <Eye className="w-4 h-4" />
                              </button>
                              <button type="button" className="p-1.5 rounded-md text-zinc-600 hover:text-petrol hover:bg-zinc-100 cursor-pointer" title="PDF herunterladen" aria-label="PDF herunterladen" onClick={async () => !(await oeffneDatei(r.datei!.hash, r.datei!.name, true)) && setFehler(`PDF „${r.datei!.name}“ ist nicht verfügbar.`)}>
                                <Download className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button type="button" className="p-1.5 rounded-md text-zinc-600 hover:text-petrol hover:bg-zinc-100 cursor-pointer" aria-label="Bearbeiten" title="Bearbeiten" onClick={() => bearbeiten(r)}>
                            <Pencil className="w-4 h-4" />
                          </button>
                          {loeschId === r.id ? (
                            <span className="inline-flex items-center gap-1 text-xs">
                              <button type="button" className="px-2 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer" onClick={() => { onLoeschen(r.id); setLoeschId(null); }}>
                                Löschen
                              </button>
                              <button type="button" className="px-2 py-1 rounded-md bg-zinc-200 text-zinc-800 cursor-pointer" onClick={() => setLoeschId(null)}>
                                Nein
                              </button>
                            </span>
                          ) : (
                            <button type="button" className="p-1.5 rounded-md text-zinc-600 hover:text-red-700 hover:bg-zinc-100 cursor-pointer" aria-label="Löschen" title="Löschen" onClick={() => setLoeschId(r.id)}>
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Karte>

      {rechnungen.length > 0 && (
        <Karte>
          <SaeulenDiagramm
            titel="Abgelegte Rechnungen je Monat"
            untertitel="Nach Rechnungsdatum, letzte zwölf Monate. Hervorgehoben: noch nicht an das Finanzteam übergeben."
            spalten={rechnungenJeMonat(rechnungen, heuteISO)}
            serien={BELEG_SERIEN}
            einheit={['Rechnung', 'Rechnungen']}
            hoehe={170}
            fussnote={(() => {
              const n = rechnungenAusserhalb(rechnungen, heuteISO);
              return n ? `${n} Rechnung${n === 1 ? '' : 'en'} mit älterem oder fehlendem Rechnungsdatum nicht im Diagramm (aber in der Liste).` : undefined;
            })()}
          />
        </Karte>
      )}

      <AnimatePresence>
        {entwurf && (
          <OverlayBackdrop className="fixed inset-0 z-50 bg-[#041422]/60 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && naechster()}>
            <ModalForm
              className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto"
              onSubmit={(e) => {
                e.preventDefault();
                speichern();
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Rechnung erfassen"
            >
              <BelegFormular entwurf={entwurf} setEntwurf={setEntwurf} quellen={quellen} restAnzahl={warteschlange.length} onAbbrechen={naechster} />
            </ModalForm>
          </OverlayBackdrop>
        )}
      </AnimatePresence>
    </div>
  );
}

function BelegFormular({
  entwurf,
  setEntwurf,
  quellen,
  restAnzahl,
  onAbbrechen,
}: {
  entwurf: Entwurf;
  setEntwurf: (e: Entwurf) => void;
  quellen: AufgabenQuellen;
  restAnzahl: number;
  onAbbrechen: () => void;
}) {
  const [typ, setTyp] = useState<BezugTyp>('usecase');
  const [objekt, setObjekt] = useState('');
  const e = entwurf.e;
  const set = (patch: Partial<BelegEingabe>) => setEntwurf({ ...entwurf, e: { ...e, ...patch } });
  const optionen = bezugOptionen(typ, quellen).filter((o) => !e.bezuege.some((b) => b.typ === typ && b.id === o.id));
  const hinzufuegen = () => {
    const id = Number(objekt);
    if (!id) return;
    set({ bezuege: [...e.bezuege, { typ, id } as TaskBezug] });
    setObjekt('');
  };
  const feld = 'text-xs font-medium text-zinc-700 flex flex-col gap-1';

  return (
    <>
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-zinc-100">
        <div>
          <h2 className="font-display text-lg font-semibold text-zs-blau-schwarz">{entwurf.id === null ? 'Rechnung ablegen' : 'Rechnung bearbeiten'}</h2>
          {entwurf.datei ? (
            <p className="text-xs text-zinc-600 mt-0.5 inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" /> {entwurf.datei.name} · {(entwurf.datei.groesse / 1024).toFixed(0)} KB
            </p>
          ) : (
            <p className="text-xs text-zinc-600 mt-0.5">ohne PDF (Papierbeleg)</p>
          )}
          {restAnzahl > 0 && <p className="text-xs text-petrol-dark mt-0.5">danach noch {restAnzahl} weitere Datei(en)</p>}
        </div>
        <button type="button" onClick={onAbbrechen} className="p-1 text-zinc-500 hover:text-zinc-800 cursor-pointer" aria-label="Schließen">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="p-5 space-y-3">
        {entwurf.dublette && (
          <p role="alert" className="text-xs bg-amber-50 text-amber-900 border border-amber-200 rounded-lg px-3 py-2 inline-flex gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" /> Diese PDF ist bereits abgelegt ({entwurf.dublette.rechnungssteller}, {datumDE(entwurf.dublette.rechnungsdatum)}). Speichern legt sie ein zweites Mal ab.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`${feld} sm:col-span-2`}>
            Rechnungssteller *
            <input required className={eingabe} value={e.rechnungssteller} onChange={(x) => set({ rechnungssteller: x.target.value })} autoFocus />
          </label>
          <label className={feld}>
            Rechnungsnummer
            <input className={eingabe} value={e.rechnungsnummer} onChange={(x) => set({ rechnungsnummer: x.target.value })} />
          </label>
          <label className={feld}>
            Rechnungsdatum *
            <input required type="date" className={eingabe} value={e.rechnungsdatum} onChange={(x) => set({ rechnungsdatum: x.target.value })} />
          </label>
          <label className={feld}>
            Betrag brutto (€)
            <input type="number" step="0.01" min="0" className={eingabe} value={e.betragBrutto || ''} onChange={(x) => set({ betragBrutto: Number(x.target.value) })} />
          </label>
          <label className={feld}>
            Leistung
            <input className={eingabe} placeholder="z. B. Druck Flyer Halbzeitbilanz" value={e.leistungsbeschreibung} onChange={(x) => set({ leistungsbeschreibung: x.target.value })} />
          </label>
        </div>

        <fieldset className="rounded-lg border border-zinc-200 p-3">
          <legend className="px-1 text-xs font-medium text-zinc-700">Zuordnung</legend>
          <div className="flex flex-wrap gap-1 mb-2 min-h-6">
            {e.bezuege.length === 0 && <span className="text-xs text-zinc-500">Noch nicht zugeordnet.</span>}
            {e.bezuege.map((b) => (
              <span key={`${b.typ}-${b.id}`} className="inline-flex items-center rounded-md bg-petrol/10 text-petrol-dark text-xs">
                <span className="pl-2 py-0.5">
                  <span className="font-semibold">{typLabel(b.typ)}:</span> {bezugLabel(b, quellen)}
                </span>
                <button type="button" className="px-1 py-0.5 hover:text-red-700 cursor-pointer" aria-label={`Zuordnung ${bezugLabel(b, quellen)} entfernen`} onClick={() => set({ bezuege: e.bezuege.filter((x) => x !== b) })}>
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <select className={eingabe} value={typ} onChange={(x) => { setTyp(x.target.value as BezugTyp); setObjekt(''); }} aria-label="Art der Zuordnung">
              {BELEG_BEZUG_TYPEN.map((t) => (
                <option key={t.typ} value={t.typ}>
                  {t.label}
                </option>
              ))}
            </select>
            <select className={`${eingabe} flex-1 min-w-[12rem]`} value={objekt} onChange={(x) => setObjekt(x.target.value)} aria-label="Zuordnen zu">
              <option value="">{optionen.length ? 'Auswählen …' : 'keine (weiteren) Einträge'}</option>
              {optionen.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <button type="button" className={btnSekundaer} onClick={hinzufuegen} disabled={!objekt}>
              <Plus className="w-4 h-4" /> Zuordnen
            </button>
          </div>
        </fieldset>

        <label className={feld}>
          Notiz für das Finanzteam
          <textarea className="px-2.5 py-2 text-sm rounded-lg border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-petrol/30" rows={2} value={e.notiz} onChange={(x) => set({ notiz: x.target.value })} />
        </label>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <button type="button" className={btnSekundaer} onClick={onAbbrechen}>
          {restAnzahl > 0 && entwurf.id === null ? 'Überspringen' : 'Abbrechen'}
        </button>
        <button type="submit" className={btnPrimaer}>
          {entwurf.id === null ? 'Ablegen' : 'Speichern'}
        </button>
      </div>
    </>
  );
}
