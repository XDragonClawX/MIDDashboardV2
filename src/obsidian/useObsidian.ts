// Zustand und Abläufe des Obsidian-Abgleichs (Buttons, Vorschau, Rückfragen, Automatik).
import { useEffect, useRef, useState } from 'react';
import { eintraegeVon, type DashboardStand } from './abbildung';
import {
  MANIFEST_PFAD, liesManifest, planeLaden, planeSpeichern, wendeLadenAn,
  type LadePlan, type NeueAufgabe, type ProtokollEintrag, type SpeicherPlan,
} from './abgleich';
import {
  gespeicherterOrdner, hatBerechtigung, merkeOrdner, vaultAusHandle, waehleOrdner, wirdUnterstuetzt, type VaultZugriff,
} from './vault';
import {
  dashboardEntscheidungen, istUnveraendert, ladeAnzahl, ladeProtokoll, liesZuletzt, ohneEntschiedene, speicherSchritt, speicherText,
  uebernahmeAnzahl, type Entscheidungen, type ObsidianStatus, type Pause, type Rueckfrage, type SpeicherFreigaben, type Zuletzt,
} from './bedienung';
import type { Wert } from './abbildung';

export type { Rueckfrage } from './bedienung';

const AUTO_KEY = 'midlight_obsidian_auto';
const ZULETZT_KEY = 'midlight_obsidian_zuletzt';
const AUTO_VERZOEGERUNG = 30_000;
const PRUEF_TAKT = 5 * 60_000;

export interface ObsidianArgs {
  stand: DashboardStand;
  uebernehmen: (s: DashboardStand, neu: NeueAufgabe[], protokoll: ProtokollEintrag[]) => void;
  protokolliere: (aktion: string, text: string) => void;
}

export interface Obsidian {
  status: ObsidianStatus;
  ordnerName: string | null;
  zuletzt: Zuletzt;
  /** Grund, warum die Automatik pausiert (oder null) */
  pause: Pause | null;
  wartend: number;
  auto: boolean;
  setAuto(v: boolean): void;
  speichern(): Promise<void>;
  laden(): Promise<void>;
  einrichten(): Promise<void>;
  aufheben(): Promise<void>;
  vorschau: LadePlan | null;
  /** Hinweis in der Vorschau, z. B. nach Neuberechnung */
  vorschauHinweis: string | null;
  bestaetigen(e: Entscheidungen): void;
  verwerfen(): void;
  rueckfrage: Rueckfrage | null;
  rueckfrageAntwort(a: 'laden' | 'speichern' | 'abbrechen'): void;
  meldung: { text: string; fehler: boolean } | null;
  meldungSchliessen(): void;
}

interface SpeicherOptionen extends SpeicherFreigaben {
  /** nach dem Laden: für das Dashboard entschiedene Konflikte (Schlüssel → Obsidian-Wert) zählen nicht als ungeladen */
  ignoriere?: Record<string, Wert>;
}

const VERAENDERT = 'Daten haben sich geändert – bitte Vorschau erneut prüfen';

/** Manueller Ablauf, der wegen laufender Arbeit wartet: wird danach nachgeholt, nie still verworfen */
type Nachholen = ['speichern' | 'laden', () => void];

const fehlerText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const liesLokal = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const schreibeLokal = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* Speicher voll oder gesperrt: nur diese Sitzung */
  }
};

export function useObsidian(args: ObsidianArgs): Obsidian {
  const unterstuetzt = wirdUnterstuetzt();
  const [handle, setHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [berechtigt, setBerechtigt] = useState(false);
  const [arbeitet, setArbeitet] = useState(false);
  const [wartend, setWartend] = useState(0);
  const [pause, setPause] = useState<Pause | null>(null);
  const [auto, setAutoState] = useState(() => liesLokal(AUTO_KEY) === '1');
  const [zuletzt, setZuletzt] = useState<Zuletzt>(() => liesZuletzt(liesLokal(ZULETZT_KEY)));
  const [vorschau, setVorschau] = useState<LadePlan | null>(null);
  const [vorschauHinweis, setVorschauHinweis] = useState<string | null>(null);
  const [rueckfrage, setRueckfrage] = useState<Rueckfrage | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; fehler: boolean } | null>(null);
  const [speichernNachLaden, setSpeichernNachLaden] = useState(0);

  // Refs: Abläufe sind asynchron und lesen immer den aktuellen Stand
  const argsRef = useRef(args);
  const handleRef = useRef(handle);
  const busyRef = useRef(false);
  const dialogRef = useRef(false);
  const gesichertRef = useRef(args.stand);
  const rueckfrageOpt = useRef<SpeicherOptionen>({});
  /** Stand, gegen den die offene Vorschau berechnet wurde */
  const planStandRef = useRef<DashboardStand | null>(null);
  const nachLadenRef = useRef<Record<string, Wert>>({});
  const nachholenRef = useRef(new Map<Nachholen[0], () => void>());
  /** „übernehmen“ ist angenommen: weitere Klicks (auch im ausblendenden Dialog) zählen erst bei der nächsten Vorschau */
  const bestaetigtRef = useRef(false);
  /** Rückfrage offen und noch nicht beantwortet (Doppelklick im ausblendenden Dialog zählt einmal) */
  const rueckfrageOffenRef = useRef(false);
  useEffect(() => {
    argsRef.current = args;
  });
  handleRef.current = handle;
  dialogRef.current = vorschau !== null || rueckfrage !== null;

  const melde = (text: string, fehler = false) => setMeldung({ text, fehler });
  const merkeZuletzt = (patch: Zuletzt) =>
    setZuletzt((z) => {
      const neu = { ...z, ...patch };
      schreibeLokal(ZULETZT_KEY, JSON.stringify(neu));
      return neu;
    });

  // Erfolgsmeldungen blenden sich aus, Fehler bleiben bis zum Schließen
  useEffect(() => {
    if (!meldung || meldung.fehler) return;
    const t = setTimeout(() => setMeldung(null), 8000);
    return () => clearTimeout(t);
  }, [meldung]);

  /** Läuft schon etwas: true; ein manueller Ablauf (nachholen) wird vorgemerkt. */
  const belegt = (nachholen?: Nachholen) => {
    if (!busyRef.current) return false;
    if (nachholen) nachholenRef.current.set(nachholen[0], nachholen[1]);
    return true;
  };

  async function arbeite<T>(fn: () => Promise<T>, nachholen?: Nachholen): Promise<T | undefined> {
    if (belegt(nachholen)) return undefined;
    busyRef.current = true;
    setArbeitet(true);
    try {
      return await fn();
    } finally {
      busyRef.current = false;
      setArbeitet(false);
      // Vorgemerktes nachholen; was wieder auf Belegtes trifft, merkt sich erneut vor
      const warten = [...nachholenRef.current.values()];
      nachholenRef.current.clear();
      for (const f of warten) f();
    }
  }

  async function einrichtenIntern(): Promise<FileSystemDirectoryHandle | null> {
    let h: FileSystemDirectoryHandle;
    try {
      h = await waehleOrdner();
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') melde(`Ordnerauswahl fehlgeschlagen: ${fehlerText(e)}`, true);
      return null;
    }
    await merkeOrdner(h);
    handleRef.current = h;
    setHandle(h);
    setBerechtigt(await hatBerechtigung(h, true));
    return h;
  }

  /** Vault mit Schreibrecht; nur Buttons (fragen = true) dürfen nachfragen oder einrichten. */
  async function zugriff(fragen: boolean): Promise<VaultZugriff | null> {
    let h = handleRef.current;
    if (!h) {
      if (!fragen) return null;
      h = await einrichtenIntern();
      if (!h) return null;
    }
    const ok = await hatBerechtigung(h, fragen);
    setBerechtigt(ok);
    if (!ok) {
      if (fragen) melde('Keine Freigabe für den Vault-Ordner – bitte im Browser erlauben.', true);
      return null;
    }
    return vaultAusHandle(h);
  }

  async function liesVault(v: VaultZugriff) {
    const dateien = await v.lesen();
    return { dateien, ...liesManifest(dateien.find((d) => d.pfad === MANIFEST_PFAD)?.inhalt ?? null) };
  }

  async function fuehreAus(v: VaultZugriff, plan: SpeicherPlan, stand: DashboardStand, automatisch: boolean) {
    // Reihenfolge: schreiben, verschieben, Manifest zuletzt (siehe SpeicherPlan); Fehler bricht ab
    for (const d of plan.schreiben) if (d.pfad !== MANIFEST_PFAD) await v.schreiben(d.pfad, d.inhalt);
    for (const m of plan.verschieben) await v.verschieben(m.von, m.nach);
    for (const d of plan.schreiben) if (d.pfad === MANIFEST_PFAD) await v.schreiben(d.pfad, d.inhalt);
    const text = speicherText(plan.zaehler);
    argsRef.current.protokolliere('EXPORT', text);
    gesichertRef.current = stand;
    merkeZuletzt({ gespeichert: new Date().toISOString() });
    setWartend(0);
    setPause(null);
    if (!automatisch) {
      const h = plan.hinweise;
      melde(h.length ? `${text} – Hinweise: ${h.slice(0, 3).join('; ')}${h.length > 3 ? ` (+${h.length - 3})` : ''}` : text);
    }
  }

  async function speichernIntern(opt: SpeicherOptionen = {}): Promise<void> {
    const { automatisch = false, ignoriere } = opt;
    const nachholen: Nachholen | undefined = automatisch ? undefined : ['speichern', () => void speichernRef.current(opt)];
    if (belegt(nachholen) || (automatisch && dialogRef.current)) return;
    const v = await zugriff(!automatisch);
    if (!v) return;
    await arbeite(async () => {
      const stand = argsRef.current.stand;
      try {
        if (eintraegeVon(stand).length === 0) {
          if (!automatisch) melde('Speichern abgelehnt: Das Dashboard enthält keine Einträge.', true);
          return;
        }
        const { dateien, manifest, zustand } = await liesVault(v);
        const plan = planeSpeichern(stand, dateien, manifest, new Date().toISOString());
        // nach dem Laden: für das Dashboard entschiedene Konflikte zählen nicht
        const ungeladen = ignoriere ? ladeAnzahl(ohneEntschiedene(planeLaden(stand, dateien, manifest), ignoriere)) : plan.ungeladen;
        const schritt = speicherSchritt(
          { zustand, ungeladen, archiviert: plan.zaehler.archiviert, unveraendert: istUnveraendert(plan, manifest) }, opt);
        switch (schritt.art) {
          case 'pause':
            return setPause(schritt.grund);
          case 'warten':
            return setWartend(schritt.anzahl);
          case 'rueckfrage': {
            const f = schritt.frage;
            if (f.art === 'ungeladen') setWartend(f.anzahl);
            // Nach der Antwort gilt genau diese Rückfrage als erledigt, die übrigen Prüfungen bleiben
            rueckfrageOpt.current = f.art === 'abgleichsdatei' ? { ...opt, abgleichsdateiOk: true }
              : f.art === 'ungeladen' ? { ...opt, pruefeUngeladen: false } : { ...opt, archivOk: f.anzahl };
            rueckfrageOffenRef.current = true;
            return setRueckfrage(f);
          }
          case 'aktuell':
            gesichertRef.current = stand;
            setPause(null);
            if (automatisch) return;
            merkeZuletzt({ gespeichert: new Date().toISOString() });
            setWartend(0);
            return melde('Obsidian ist bereits auf dem aktuellen Stand.');
          case 'ausfuehren':
            return await fuehreAus(v, plan, stand, automatisch);
        }
      } catch (e) {
        melde(`Speichern abgebrochen: ${fehlerText(e)}`, true);
      }
    }, nachholen);
  }

  /** erneut = Vorschau ist offen, Stand hat sich seither geändert: neu planen, Dialog bleibt offen */
  async function laden(erneut = false): Promise<void> {
    const nachholen: Nachholen = ['laden', () => void ladenRef.current(erneut)];
    try {
      if (belegt(nachholen)) return;
      const v = await zugriff(true);
      if (!v) return;
      await arbeite(async () => {
        try {
          const { dateien, manifest, zustand } = await liesVault(v);
          const stand = argsRef.current.stand;
          const plan = planeLaden(stand, dateien, manifest, zustand);
          setWartend(ladeAnzahl(plan));
          if (ladeAnzahl(plan) === 0 && plan.hinweise.length === 0) {
            setVorschau(null);
            setVorschauHinweis(null);
            return melde(erneut ? 'Daten haben sich geändert – keine Änderungen in Obsidian mehr' : 'Keine Änderungen in Obsidian');
          }
          planStandRef.current = stand;
          bestaetigtRef.current = false;
          setVorschauHinweis(erneut ? VERAENDERT : null);
          setVorschau(plan);
        } catch (e) {
          melde(`Laden abgebrochen: ${fehlerText(e)}`, true);
        }
      }, nachholen);
    } finally {
      // Neuplanung vorbei (oder vorgemerkt): die offene Vorschau ist wieder bedienbar
      if (erneut) bestaetigtRef.current = false;
    }
  }

  // Nur lesen: Badge aktualisieren (Start, alle 5 min)
  async function pruefen(): Promise<void> {
    if (busyRef.current || dialogRef.current) return;
    const v = await zugriff(false);
    if (!v) return;
    await arbeite(async () => {
      try {
        const { dateien, manifest, zustand } = await liesVault(v);
        setWartend(ladeAnzahl(planeLaden(argsRef.current.stand, dateien, manifest, zustand)));
      } catch {
        /* Hintergrund: still */
      }
    });
  }
  const pruefenRef = useRef(pruefen);
  const speichernRef = useRef(speichernIntern);
  const ladenRef = useRef(laden);
  useEffect(() => {
    pruefenRef.current = pruefen;
    speichernRef.current = speichernIntern;
    ladenRef.current = laden;
  });

  // Start: gemerkten Ordner holen, ohne Nachfrage prüfen
  useEffect(() => {
    if (!unterstuetzt) return;
    let aktiv = true;
    void (async () => {
      const h = await gespeicherterOrdner();
      if (!aktiv || !h) return;
      handleRef.current = h;
      setHandle(h);
      const ok = await hatBerechtigung(h, false);
      if (!aktiv) return;
      setBerechtigt(ok);
      if (ok) await pruefenRef.current();
    })();
    const takt = setInterval(() => void pruefenRef.current(), PRUEF_TAKT);
    return () => {
      aktiv = false;
      clearInterval(takt);
    };
  }, [unterstuetzt]);

  // Automatik: 30 s nach der letzten Änderung des Stands (Protokoll gehört nicht dazu)
  const { stand } = args;
  useEffect(() => {
    if (!auto || !handle || stand === gesichertRef.current) return;
    const t = setTimeout(() => void speichernRef.current({ automatisch: true }), AUTO_VERZOEGERUNG);
    return () => clearTimeout(t);
  }, [stand, auto, handle]);

  // Nach dem Übernehmen: speichern, sobald React den neuen Stand übergeben hat
  useEffect(() => {
    if (!speichernNachLaden) return;
    setSpeichernNachLaden(0);
    // Für das Dashboard entschiedene Konflikte zählen nicht; alles andere fragt nach
    void speichernRef.current({ ignoriere: nachLadenRef.current });
  }, [speichernNachLaden, stand]);

  const status: ObsidianStatus = !unterstuetzt
    ? 'nicht-unterstuetzt'
    : arbeitet
      ? 'arbeitet'
      : !handle
        ? 'nicht-eingerichtet'
        : !berechtigt
          ? 'freigabe-noetig'
          : 'bereit';

  return {
    status,
    ordnerName: handle?.name ?? null,
    zuletzt,
    pause,
    wartend,
    auto,
    setAuto(v) {
      setAutoState(v);
      schreibeLokal(AUTO_KEY, v ? '1' : '0');
      setPause(null);
    },
    speichern: () => speichernIntern(),
    laden: () => laden(),
    async einrichten() {
      if (busyRef.current) return;
      const h = await einrichtenIntern();
      if (h) await pruefen();
    },
    async aufheben() {
      await merkeOrdner(null);
      handleRef.current = null;
      setHandle(null);
      setBerechtigt(false);
      setWartend(0);
      setPause(null);
    },
    vorschau,
    vorschauHinweis,
    bestaetigen(e) {
      const plan = vorschau;
      if (!plan || busyRef.current || bestaetigtRef.current) return;
      bestaetigtRef.current = true;
      // Stand seit der Vorschau geändert: nicht blind anwenden, neu planen und erneut zeigen
      if (argsRef.current.stand !== planStandRef.current) return void laden(true);
      setVorschau(null);
      setVorschauHinweis(null);
      if (ladeAnzahl(plan) === 0) return;
      const r = wendeLadenAn(argsRef.current.stand, plan, e);
      argsRef.current.uebernehmen(r.stand, r.neueAufgaben, r.protokoll);
      if (uebernahmeAnzahl(plan, e) > 0) argsRef.current.protokolliere('IMPORT', ladeProtokoll(plan, e));
      merkeZuletzt({ geladen: new Date().toISOString() });
      setWartend(0);
      nachLadenRef.current = dashboardEntscheidungen(plan, e);
      setSpeichernNachLaden((n) => n + 1);
    },
    verwerfen() {
      setVorschau(null);
      setVorschauHinweis(null);
    },
    rueckfrage,
    rueckfrageAntwort(a) {
      if (!rueckfrageOffenRef.current) return;
      rueckfrageOffenRef.current = false;
      const opt = rueckfrageOpt.current;
      setRueckfrage(null);
      if (a === 'laden') void laden();
      else if (a === 'speichern') void speichernIntern(opt);
    },
    meldung,
    meldungSchliessen: () => setMeldung(null),
  };
}
