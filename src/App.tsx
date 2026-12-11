import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PersonalEintrag,
  Rechnungsbeleg,
  BelegDatei,
  Mittelabruf,
  Vergabe,
  Partner,
  PartnerMatch,
  Buchung,
  AuditLog,
  Task,
  UseCase,
  Zahlungsanforderung,
  OekoprofitCheckup,
  SystemSettings,
  MitarbeiterStamm,
  AchievementUnlock,
} from './types';
import {
  SEED_VERGABEN as INITIAL_VERGABEN,
  SEED_PARTNER as INITIAL_PARTNERS,
  SEED_TASKS as INITIAL_TASKS,
  SEED_USECASES as INITIAL_USECASES,
  SEED_OEKOPROFIT_CHECKUPS as INITIAL_OEKOPROFIT,
  SEED_MITARBEITER_STAMM as INITIAL_MITARBEITER_STAMM,
  DEFAULT_SETTINGS,
} from './data';
import { buildGremienberichtHtml } from './gremienbericht';
import {
  loadLocalStorage as loadFromStorage,
  saveLocalStorage as saveToStorage,
  roundEuro,
  PROFI_STARK_FKZ,
  STORAGE_KEYS,
  GOBD_GENESIS_HASH,
  computeAuditEntryHash,
  ensureAuditLogChain,
  verifyAuditChain,
  evaluateProjectAchievements,
  getBackupMonths,
  BACKUP_RECORDED_EVENT,
  TIER_LABEL,
} from './utils';
import {
  computeComplianceStreaks,
  mergeAchievementUnlocks,
  applyPersistedUnlocks,
  sanitizeUnlocks,
  unlockKey,
} from './gamification';
import AchievementToastStack, { AchievementToastItem } from './components/AchievementToast';
import { useRueckgaengig, wiederEinfuegen } from './components/ui/Rueckgaengig';

// Lucide icons
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  Menu,
  ChevronRight,
  Plus,
  Presentation,
  Gamepad2,
  SlidersHorizontal,
} from 'lucide-react';

// Subpages import
import LightCockpit from './components/pages/LightCockpit';
import BelegablagePage from './components/pages/BelegablagePage';
import { baueBeleg, belegeHandlungsbedarf, LIEGEFRIST_TAGE, type BelegEingabe } from './belege';
import { LIGHT_NAV } from './lightNav';
import FristenPage from './components/pages/FristenPage';
import { collectFristen, fristLage, heuteLokalISO } from './fristen';
import WirkungPage from './components/pages/WirkungPage';
import SteuerungPage from './components/pages/SteuerungPage';
import NetzwerkPage from './components/pages/NetzwerkPage';
import { ergaenzeUids, neueUid } from './uid';
import { PM_STORAGE_KEY, PmDaten, sanitizePm } from './pmDaten';
import { WIRKUNG_STORAGE_KEY, WirkungDaten, sanitizeWirkung, computeWirkung } from './wirkung';
import VergabePage from './components/pages/VergabePage';
import UseCasePage from './components/pages/UseCasePage';
import PartnerPage from './components/pages/PartnerPage';
import AufgabenPage from './components/pages/AufgabenPage';
import { stempleAlle, spielstand, aufgabenAbzeichen } from './aufgabenSpiel';
import { ergaenzeFolgeaufgaben, RHYTHMUS_LABEL } from './wiederholung';
import { migriereUcTodos, todosAusTasks, todoDiff, normalisiereTask, mitBezuegen, bezuegeVon, istEingang } from './aufgaben';
import ReportingPage from './components/pages/ReportingPage';
import AuditLogPage from './components/pages/AuditLogPage';
import SettingsPage from './components/pages/SettingsPage';
import ObsidianLeiste from './components/obsidian/ObsidianLeiste';
import { useObsidian } from './obsidian/useObsidian';
import type { DashboardStand } from './obsidian/abbildung';
import { ENTITY_TYP, type NeueAufgabe, type ProtokollEintrag } from './obsidian/abgleich';
import { AnimatePresence, motion } from 'motion/react';
import { transitionBase } from './motion';
import { ModalPanel, OverlayBackdrop } from './components/ui/Overlay';

declare global {
  interface Window {
    __MIDPCT_INITIAL_STATE__?: Record<string, any>;
  }
}

const INITIAL_MATCHES: PartnerMatch[] = [];

function getOfflineInjectedState(): Record<string, any> | null {
  if (typeof window !== 'undefined' && window.__MIDPCT_INITIAL_STATE__) {
    return window.__MIDPCT_INITIAL_STATE__;
  }
  return null;
}

function sanitizeAndDeduplicate<T extends { id: number }>(items: T[], fallbackSeed: T[] = []): T[] {
  const list = Array.isArray(items) && items.length > 0 ? items : fallbackSeed;
  const seenIds = new Set<number>();
  const verifiedList: T[] = [];

  list.forEach((item) => {
    if (item && typeof item.id === 'number' && !isNaN(item.id) && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      verifiedList.push(item);
    } else if (item) {
      verifiedList.push({ ...item, id: -1 });
    }
  });

  let nextId = verifiedList.length > 0 ? Math.max(...verifiedList.map((x) => x.id)) + 1 : 1;
  if (nextId < 1 || isNaN(nextId)) nextId = 1;

  return verifiedList.map((item) => {
    if (item.id === -1) {
      const newId = nextId++;
      return { ...item, id: newId };
    }
    return item;
  });
}

/** Abzeichen aus dem Finanzcontrolling: in der Light-Version ausgeblendet. */
const FINANZ_ABZEICHEN = new Set(['beleg-tempo', 'za-kette', 'cent-precision', 'eigenanteil-luecke', 'kassenschluss-trophy', 'vollstaendige-akte']);

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const injected = getOfflineInjectedState();

  const [settings, setSettings] = useState<SystemSettings>(() => {
    const raw = injected?.settings || loadFromStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS, ...raw };
  });

  const [mitarbeiterStamm, setMitarbeiterStamm] = useState<MitarbeiterStamm[]>(() => {
    const loaded = injected?.mitarbeiterStamm || loadFromStorage<MitarbeiterStamm[]>(STORAGE_KEYS.mitarbeiterStamm, INITIAL_MITARBEITER_STAMM);
    const existingNames = new Set((loaded || []).map((m: MitarbeiterStamm) => String(m.name || '').toLowerCase().trim()));
    const missing = INITIAL_MITARBEITER_STAMM.filter((s) => !existingNames.has(s.name.toLowerCase().trim()));
    return sanitizeAndDeduplicate([...(loaded || []), ...missing], INITIAL_MITARBEITER_STAMM);
  });

  // Light-Version: Gehälter, Mittelabrufe und ZAs gehören nicht zu den Aufgaben der Projektleitung.
  // Die Zustände bleiben leer, damit gemeinsame Bausteine unverändert funktionieren.
  const [personal, setPersonal] = useState<PersonalEintrag[]>([]);

  // Rechnungsablage: startet leer (keine Seed-Belege), Datensätze ohne Förderlogik
  const [rechnungen, setRechnungen] = useState<Rechnungsbeleg[]>(() => {
    const geladen = injected?.rechnungen || loadFromStorage<Rechnungsbeleg[]>('midlight_rechnungen', []);
    return Array.isArray(geladen) ? ergaenzeUids(sanitizeAndDeduplicate(geladen, [])) : [];
  });

  const [mittelabrufe, setMittelabrufe] = useState<Mittelabruf[]>([]);

  const [zas, setZas] = useState<Zahlungsanforderung[]>([]);

  const [vergaben, setVergaben] = useState<Vergabe[]>(() =>
    ergaenzeUids(sanitizeAndDeduplicate(injected?.vergaben || loadFromStorage('midlight_vergaben', INITIAL_VERGABEN), INITIAL_VERGABEN))
  );

  const [oekoprofitCheckups, setOekoprofitCheckups] = useState<OekoprofitCheckup[]>(() =>
    ergaenzeUids(
      sanitizeAndDeduplicate(
        injected?.oekoprofitCheckups || loadFromStorage('midlight_oekoprofit_checkups', INITIAL_OEKOPROFIT),
        INITIAL_OEKOPROFIT
      )
    )
  );

  const [partners, setPartners] = useState<Partner[]>(() => {
    const loaded = injected?.partners || loadFromStorage<Partner[]>('midlight_partners', INITIAL_PARTNERS);
    const existingNames = new Set((loaded || []).map((p: Partner) => String(p?.name || '').toLowerCase().trim()));
    // gelöschte Seed-Partner nicht wieder einspielen
    const geloescht = new Set(
      (injected?.deletedPartners || loadFromStorage<string[]>('midlight_deleted_partners', [])).map((n: string) => String(n).toLowerCase().trim())
    );
    const missingPartners = INITIAL_PARTNERS.filter((p) => {
      const name = String(p?.name || '').toLowerCase().trim();
      return !existingNames.has(name) && !geloescht.has(name);
    });
    return ergaenzeUids(sanitizeAndDeduplicate([...(loaded || []), ...missingPartners], INITIAL_PARTNERS));
  });

  const [matches, setMatches] = useState<PartnerMatch[]>(() =>
    injected?.matches || loadFromStorage('midlight_matches', INITIAL_MATCHES)
  );

  const [buchungen, setBuchungen] = useState<Buchung[]>(() =>
    [] /* Light: keine Buchungsplanung */
  );

  const [tasks, setTasks] = useState<Task[]>(() =>
    ergaenzeUids(sanitizeAndDeduplicate(injected?.tasks || loadFromStorage('midlight_tasks', INITIAL_TASKS), INITIAL_TASKS))
  );
  /** Änderungen aus der Bedienung: setzt dabei die neutralen Zeitstempel erledigtAm / zugeordnetAm. */
  // Wiederkehrende Aufgaben: beim Erledigen entsteht die Folgeaufgabe. Das Protokoll schreibt ein Effekt,
  // damit der Updater rein bleibt (StrictMode ruft ihn im Entwicklungsmodus doppelt auf).
  const folgeLogRef = useRef<Task[]>([]);
  const setTasksGestempelt = (fn: (prev: Task[]) => Task[]) =>
    setTasks((prev) => {
      const heute = heuteLokalISO();
      const { tasks: mitFolgen, neu } = ergaenzeFolgeaufgaben(prev, stempleAlle(prev, fn(prev), heute), heute);
      if (neu.length) folgeLogRef.current = neu;
      return ergaenzeUids(mitFolgen); // Folgeaufgaben bekommen hier ihre Kennung
    });
  useEffect(() => {
    const neu = folgeLogRef.current;
    if (!neu.length) return;
    folgeLogRef.current = [];
    neu.forEach((t) =>
      writeLog('TASKS', 'CREATE', `Wiederkehrende Aufgabe "${t.title}" (${RHYTHMUS_LABEL[t.wiederholung!]}) neu angelegt. Fällig: ${t.dueDate}`)
    );
  }, [tasks]);

  const [mitarbeiterList, setMitarbeiterList] = useState<string[]>(() =>
    injected?.mitarbeiterList ||
    loadFromStorage('midlight_mitarbeiter_list', ['von Styp-Rekowski', 'Lena Guth', 'Lea Fischöder'])
  );

  const [ucNotes, setUcNotes] = useState<{ [key: number]: any[] }>(() =>
    injected?.ucNotes || loadFromStorage('midlight_uc_notes', {})
  );

  const [ucInvoices, setUcInvoices] = useState<{ [key: number]: number[] }>(() =>
    injected?.ucInvoices || loadFromStorage('midlight_uc_invoices', {})
  );

  // Manuell erfasste Wirkungs-Kennzahlen je Use Case (CO₂, Ressourcen, Arbeitsplätze, Investitionen)
  const [wirkung, setWirkung] = useState<WirkungDaten>(() =>
    sanitizeWirkung(injected?.wirkung || loadFromStorage(WIRKUNG_STORAGE_KEY, {}))
  );
  // Arbeitsdaten der Projektleitung (Ampel-Schwelle, Soll-VZÄ, Sachbericht, Kontakte, Meilensteine)
  const [pmDaten, setPmDaten] = useState<PmDaten>(() => sanitizePm(injected?.pm || loadFromStorage(PM_STORAGE_KEY, null)));
  const updatePm = (patch: Partial<PmDaten>) => setPmDaten((prev) => ({ ...prev, ...patch }));
  // Meilensteine aus Altdaten einmalig mit fester Kennung versehen
  useEffect(() => {
    const mit = ergaenzeUids(pmDaten.meilensteine);
    if (mit !== pmDaten.meilensteine) updatePm({ meilensteine: mit });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [logs, setLogs] = useState<AuditLog[]>(() => {
    const rawLogs = injected?.logs ||
      loadFromStorage<AuditLog[]>('midlight_audit_logs', [
        {
          id: 1,
          timestamp: new Date().toISOString(),
          module: 'SYSTEM',
          action: 'INIT',
          details: 'ERP-System mit verifizierten BAFA-Seeddaten (FKZ 46SK0267X) initialisiert.',
          user: 'System-Core',
        },
      ]);
    return ensureAuditLogChain(rawLogs);
  });

  const [usecases, setUsecases] = useState<UseCase[]>(() => {
    const loaded = injected?.usecases || loadFromStorage<UseCase[]>('midlight_usecases', INITIAL_USECASES);
    const existingTitles = new Set(
      (loaded || []).map((uc: UseCase) => String(uc?.titel || '').toLowerCase().trim())
    );
    const existingCompanies = new Set(
      (loaded || []).map((uc: UseCase) => String(uc?.unternehmen || '').toLowerCase().trim())
    );
    // gelöschte Seed-Use-Cases nicht wieder einspielen
    const geloescht = new Set(
      (injected?.deletedUcs || loadFromStorage<string[]>('midlight_deleted_usecases', [])).map((t: string) => String(t).toLowerCase().trim())
    );
    const missingSeeds = INITIAL_USECASES.filter(
      (seed) =>
        !geloescht.has(String(seed.titel || '').toLowerCase().trim()) &&
        !existingTitles.has(String(seed.titel || '').toLowerCase().trim()) &&
        !existingCompanies.has(String(seed.unternehmen || '').toLowerCase().trim())
    );
    const updatedLoaded = (loaded || []).map((uc: UseCase) => {
      const matchedSeed = INITIAL_USECASES.find(
        (s) =>
          String(s.titel || '').toLowerCase().trim() === String(uc.titel || '').toLowerCase().trim() ||
          (s.batch === 'Batch 2' &&
            String(s.unternehmen || '').toLowerCase().trim() === String(uc.unternehmen || '').toLowerCase().trim())
      );
      if (matchedSeed) {
        return {
          ...matchedSeed,
          ...uc,
          startupPartner: uc.startupPartner || matchedSeed.startupPartner || uc.loesung || matchedSeed.loesung,
          todos: uc.todosMigriert ? [] : uc.todos && uc.todos.length > 0 ? uc.todos : matchedSeed.todos,
          projektbeschreibung: uc.projektbeschreibung || matchedSeed.projektbeschreibung,
        };
      }
      return uc;
    });
    return ergaenzeUids(sanitizeAndDeduplicate([...updatedLoaded, ...missingSeeds], INITIAL_USECASES));
  });

  const [deletedUcs, setDeletedUcs] = useState<string[]>(() =>
    injected?.deletedUcs || loadFromStorage('midlight_deleted_usecases', [])
  );

  const [deletedPartners, setDeletedPartners] = useState<string[]>(() =>
    injected?.deletedPartners || loadFromStorage('midlight_deleted_partners', [])
  );

  // Use-Case-To-dos leben seit dem Umbau in der zentralen Aufgabenliste:
  // noch nicht überführte To-dos (Altdaten, Seeds, Snapshots) einmalig übernehmen.
  useEffect(() => {
    if (!usecases.some((u) => !u.todosMigriert || (u.todos && u.todos.length > 0))) return;
    const r = migriereUcTodos(usecases, tasks, new Date().toISOString().slice(0, 10));
    setUsecases(r.usecases);
    if (r.anzahl > 0) setTasks(ergaenzeUids(r.tasks));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usecases]);

  /** Use Cases mit ihren Aufgaben als To-do-Liste, für alle bestehenden Ansichten. */
  const usecasesView = useMemo(() => usecases.map((u) => ({ ...u, todos: todosAusTasks(tasks, u.id) })), [usecases, tasks]);
  const eingangAnzahl = useMemo(() => tasks.filter(istEingang).length, [tasks]);

  // Navigation & filter states
  const [activePage, setActivePage] = useState<string>('cockpit');

  // Beim Seitenwechsel nach oben scrollen, damit die neue Seite von vorn beginnt
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activePage]);
  const [activeYear] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  /** Aktueller Stand für den einmal registrierten Tasten-Listener (Esc schließt nur die oberste Ebene). */
  const searchOpenRef = useRef(searchOpen);
  searchOpenRef.current = searchOpen;
  const [searchQuery, setSearchQuery] = useState('');

  // Server Hybrid Persistence status
  const [serverSyncStatus, setServerSyncStatus] = useState<'synced' | 'saving' | 'offline'>('offline');
  const [lastServerSync, setLastServerSync] = useState<string | null>(null);
  /** Bis zu diesem Zeitpunkt (ms) wird nach dem Einspielen eines Stands nicht zurückgeschrieben. */
  const skipPushBisRef = useRef(0);
  const isMountedRef = useRef(false);

  // Drill-down filtering states
  const [aufgabenStatusFilter, setAufgabenStatusFilter] = useState<string>('all');
  const [selectedUseCaseId, setSelectedUseCaseId] = useState<number | null>(null);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  // Alle Fristen modulübergreifend (Fristen-Seite, Badge in der Navigation)
  const fristen = useMemo(
    () =>
      collectFristen({
        zas: [],
        kassenschlussJahre: [],
        vergaben,
        oekoprofitCheckups,
        tasks,
        usecases,
        kontakte: pmDaten.kontakte,
        partnerNamen: Object.fromEntries(partners.map((p) => [p.id, p.name])),
      }),
    [vergaben, oekoprofitCheckups, tasks, usecases, pmDaten.kontakte, partners]
  );
  const seitenTitel = LIGHT_NAV.flatMap((g) => g.items).find((i) => i.key === activePage)?.label ?? 'Projektcockpit';
  const belegeBedarf = useMemo(() => belegeHandlungsbedarf(rechnungen, heuteLokalISO()), [rechnungen]);
  const fristenDringend = useMemo(() => {
    const heute = heuteLokalISO();
    return fristen.filter((f) => ['ueberfaellig', 'heute', 'woche'].includes(fristLage(f, heute))).length;
  }, [fristen]);

  // Header-Menüs mit Escape schließen
  useEffect(() => {
    if (!viewMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMenuOpen]);

  const auditVerify = useMemo(() => verifyAuditChain(logs), [logs]);
  const gamificationEnabled = settings.gamificationMode !== false;

  // ── Gamification Stufe 1: Serien, Stufen & dauerhafte Freischaltungen ──
  // null = Trophäenschrank wurde noch nie initialisiert (Bestand wird beim ersten Lauf still übernommen)
  const [achievementUnlocks, setAchievementUnlocks] = useState<AchievementUnlock[] | null>(() =>
    sanitizeUnlocks(loadFromStorage<unknown>('midlight_achievement_unlocks', null))
  );
  // Synchron aktueller Stand, damit doppelte Effekt-Läufe (StrictMode) nichts doppelt protokollieren
  const unlocksRef = useRef<AchievementUnlock[] | null>(achievementUnlocks);
  const [achievementToasts, setAchievementToasts] = useState<AchievementToastItem[]>([]);
  const [backupTick, setBackupTick] = useState(0);

  useEffect(() => {
    const onBackup = () => setBackupTick((t) => t + 1);
    window.addEventListener(BACKUP_RECORDED_EVENT, onBackup);
    return () => window.removeEventListener(BACKUP_RECORDED_EVENT, onBackup);
  }, []);

  useEffect(() => {
    if (achievementUnlocks !== null) saveToStorage('midlight_achievement_unlocks', achievementUnlocks);
  }, [achievementUnlocks]);

  const complianceStreaks = useMemo(
    () =>
      computeComplianceStreaks({
        rechnungen,
        zas,
        backupMonths: getBackupMonths(),
        nowIso: new Date().toISOString(),
      }),
    // backupTick: neu berechnen, sobald eine Sicherung erstellt wurde
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rechnungen, zas, backupTick]
  );

  const aufgabenSpielstand = useMemo(
    () => spielstand(tasks, heuteLokalISO(), pmDaten.aufgabenTagesziel),
    [tasks, pmDaten.aufgabenTagesziel]
  );

  const projectAchievements = useMemo(
    () => [
      ...evaluateProjectAchievements({
        personal,
        rechnungen,
        zas,
        vergaben,
        usecases,
        oekoprofitCheckups,
        settings,
        streaks: complianceStreaks,
        auditChain: { valid: auditVerify.valid, checkedCount: auditVerify.checkedCount },
      }),
      ...aufgabenAbzeichen(aufgabenSpielstand),
    ].filter((a) => !FINANZ_ABZEICHEN.has(a.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [personal, rechnungen, zas, vergaben, usecases, oekoprofitCheckups, settings, complianceStreaks, auditVerify, backupTick, aufgabenSpielstand]
  );

  const displayAchievements = useMemo(
    () => applyPersistedUnlocks(projectAchievements, achievementUnlocks ?? []),
    [projectAchievements, achievementUnlocks]
  );

  const dismissAchievementToast = React.useCallback((key: string) => {
    setAchievementToasts((prev) => prev.filter((t) => t.key !== key));
  }, []);

  const navigateDirectFromMenu = (page: string) => {
    setAufgabenStatusFilter('all');
    setSelectedUseCaseId(null);
    setActivePage(page);
    setSidebarOpen(false);
  };

  const aufgabenQuellen = useMemo(
    () => ({ usecases: usecasesView, vergaben, zas: [], rechnungen, partners, oekoprofitCheckups, mitarbeiterStamm: [], meilensteine: pmDaten.meilensteine }),
    [usecasesView, vergaben, rechnungen, partners, oekoprofitCheckups, pmDaten.meilensteine]
  );

  /** Gremienbericht: zweiseitiges A4-Dokument in neuem Fenster, Druckdialog für PDF. */
  const openGremienbericht = () => {
    const html = buildGremienberichtHtml({
      heuteISO: heuteLokalISO(),
      fkz: PROFI_STARK_FKZ,
      vergaben,
      usecases,
      tasks,
      meilensteine: pmDaten.meilensteine,
      rechnungen,
      fristen,
      gobdIntakt: auditVerify.valid,
      wirkung: computeWirkung({ usecases, partners, vergaben, oekoprofitCheckups, wirkung }),
      datenschutz: !!settings.privacyMode,
    });
    const win = window.open('', '_blank');
    if (!win) {
      alert('Pop-up blockiert: Bitte Pop-ups für dieses Dashboard erlauben.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  };

  const handleCockpitDrilldown = (page: string, filters: { aufgabenStatus?: string; useCaseId?: number | null }) => {
    setAufgabenStatusFilter(filters.aufgabenStatus ?? 'all');
    setSelectedUseCaseId(filters.useCaseId ?? null);
    setActivePage(page);
  };

  // Auto-Persist to localStorage
  useEffect(() => { saveToStorage(STORAGE_KEYS.settings, settings); }, [settings]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.mitarbeiterStamm, mitarbeiterStamm); }, [mitarbeiterStamm]);
  useEffect(() => { saveToStorage('midlight_mitarbeiter_list', mitarbeiterList); }, [mitarbeiterList]);
  useEffect(() => { saveToStorage('midlight_personal', personal); }, [personal]);
  useEffect(() => { saveToStorage('midlight_rechnungen', rechnungen); }, [rechnungen]);
  useEffect(() => { saveToStorage('midlight_mittelabrufe', mittelabrufe); }, [mittelabrufe]);
  useEffect(() => { saveToStorage('midlight_zas', zas); }, [zas]);
  useEffect(() => { saveToStorage('midlight_vergaben', vergaben); }, [vergaben]);
  useEffect(() => { saveToStorage('midlight_oekoprofit_checkups', oekoprofitCheckups); }, [oekoprofitCheckups]);
  useEffect(() => { saveToStorage('midlight_partners', partners); }, [partners]);
  useEffect(() => { saveToStorage('midlight_tasks', tasks); }, [tasks]);
  useEffect(() => { saveToStorage('midlight_matches', matches); }, [matches]);
  useEffect(() => { saveToStorage('midlight_buchungen', buchungen); }, [buchungen]);
  useEffect(() => { saveToStorage('midlight_uc_notes', ucNotes); }, [ucNotes]);
  useEffect(() => { saveToStorage('midlight_uc_invoices', ucInvoices); }, [ucInvoices]);
  useEffect(() => { saveToStorage(WIRKUNG_STORAGE_KEY, wirkung); }, [wirkung]);
  useEffect(() => { saveToStorage(PM_STORAGE_KEY, pmDaten); }, [pmDaten]);
  useEffect(() => { saveToStorage('midlight_audit_logs', logs); }, [logs]);
  useEffect(() => { saveToStorage('midlight_usecases', usecases); }, [usecases]);
  useEffect(() => { saveToStorage('midlight_deleted_usecases', deletedUcs); }, [deletedUcs]);
  useEffect(() => { saveToStorage('midlight_deleted_partners', deletedPartners); }, [deletedPartners]);

  /** GET /api/state liefert { state: <Datei> }; die Datei selbst ist { state, serverSavedAt }. */
  const entpackeServerStand = (data: any): { stand: any; gespeichertAm: string } | null => {
    const huelle = data?.state;
    if (!huelle || typeof huelle !== 'object') return null;
    const stand = huelle.state && typeof huelle.state === 'object' ? huelle.state : huelle;
    return { stand, gespeichertAm: huelle.serverSavedAt || data.updatedAt || '' };
  };

  const applyFullStateSnapshot = (snap: any, logSnapshot: boolean = false) => {
    if (!snap || typeof snap !== 'object') return;
    skipPushBisRef.current = Date.now() + 1500;
    if (snap.settings) setSettings({ ...DEFAULT_SETTINGS, ...snap.settings });
    if (snap.mitarbeiterStamm) setMitarbeiterStamm(snap.mitarbeiterStamm);
    if (snap.mitarbeiterList) setMitarbeiterList(snap.mitarbeiterList);
    if (Array.isArray(snap.rechnungen)) setRechnungen(ergaenzeUids(sanitizeAndDeduplicate(snap.rechnungen, [])));
    if (snap.vergaben) setVergaben(ergaenzeUids(snap.vergaben));
    if (snap.oekoprofitCheckups) setOekoprofitCheckups(ergaenzeUids(snap.oekoprofitCheckups));
    if (snap.partners) setPartners(ergaenzeUids(snap.partners));
    if (snap.matches) setMatches(snap.matches);
    if (snap.tasks) setTasks(ergaenzeUids(snap.tasks));
    if (snap.ucNotes) setUcNotes(snap.ucNotes);
    if (snap.ucInvoices) setUcInvoices(snap.ucInvoices);
    if (snap.wirkung) setWirkung(sanitizeWirkung(snap.wirkung));
    if (snap.pm) {
      const pm = sanitizePm(snap.pm);
      setPmDaten({ ...pm, meilensteine: ergaenzeUids(pm.meilensteine) });
    }
    if (snap.usecases) setUsecases(ergaenzeUids(snap.usecases));
    if (snap.deletedUcs) setDeletedUcs(snap.deletedUcs);
    if (snap.deletedPartners) setDeletedPartners(snap.deletedPartners);
    if (snap.logs && !logSnapshot) setLogs(ensureAuditLogChain(snap.logs));
    const snapUnlocks = sanitizeUnlocks(snap.achievementUnlocks);
    if (snapUnlocks) {
      unlocksRef.current = snapUnlocks;
      setAchievementUnlocks(snapUnlocks);
    }
    if (logSnapshot) {
      writeLog('SYSTEM', 'SNAPSHOT_LOAD', 'Datenbanksnapshot erfolgreich eingespielt.');
    }
  };

  // Build full snapshot object
  const buildStatePayload = () => ({
    personal,
    rechnungen,
    mittelabrufe,
    zas,
    vergaben,
    oekoprofitCheckups,
    partners,
    matches,
    buchungen,
    tasks,
    mitarbeiterList,
    mitarbeiterStamm,
    settings,
    ucNotes,
    ucInvoices,
    usecases,
    deletedUcs,
    deletedPartners,
    logs,
    achievementUnlocks: achievementUnlocks ?? [],
    wirkung,
    pm: pmDaten,
  });

  // Initial server hydration check (only when served via http(s) and no offline injection)
  useEffect(() => {
    if (typeof window === 'undefined' || window.location.protocol === 'file:' || injected) {
      setServerSyncStatus('offline');
      isMountedRef.current = true;
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) {
          if (!cancelled) setServerSyncStatus('offline');
          isMountedRef.current = true;
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        const server = entpackeServerStand(data);
        if (server) {
          const localLastModified = localStorage.getItem('midlight_last_local_modified') || '';
          const serverUpdatedAt = server.gespeichertAm;
          if (!localLastModified || (serverUpdatedAt && serverUpdatedAt > localLastModified)) {
            applyFullStateSnapshot(server.stand, false);
          } else if (!serverUpdatedAt || localLastModified > serverUpdatedAt) {
            // Lokaler Stand ist neuer (z. B. Tab vor dem verzögerten Speichern geschlossen): nachreichen
            await fetch('/api/state', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ state: buildStatePayload() }),
            }).catch(() => undefined);
          }
          setLastServerSync(serverUpdatedAt || new Date().toISOString());
          setServerSyncStatus('synced');
        } else {
          // Server has no file yet: seed it immediately with current client state
          const pushRes = await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: buildStatePayload() }),
          });
          if (pushRes.ok) {
            const pData = await pushRes.json();
            setLastServerSync(pData.savedAt || new Date().toISOString());
            setServerSyncStatus('synced');
          } else {
            setServerSyncStatus('offline');
          }
        }
      } catch {
        if (!cancelled) setServerSyncStatus('offline');
      } finally {
        isMountedRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-push to /api/state whenever data changes
  useEffect(() => {
    if (!isMountedRef.current) return;
    localStorage.setItem('midlight_last_local_modified', new Date().toISOString());

    // Gerade eingespielten Stand nicht sofort zurückschreiben (Zeitfenster statt Merker:
    // ein Merker blieb stehen, wenn kein Render folgte, und verschluckte die nächste echte Änderung).
    if (Date.now() < skipPushBisRef.current) return;
    if (typeof window === 'undefined' || window.location.protocol === 'file:') {
      return;
    }

    setServerSyncStatus('saving');
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: buildStatePayload() }),
        });
        if (res.ok) {
          const data = await res.json();
          setLastServerSync(data.savedAt || new Date().toISOString());
          setServerSyncStatus('synced');
        } else {
          setServerSyncStatus('offline');
        }
      } catch {
        setServerSyncStatus('offline');
      }
    }, 800);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    personal,
    rechnungen,
    mittelabrufe,
    zas,
    vergaben,
    oekoprofitCheckups,
    partners,
    matches,
    buchungen,
    tasks,
    mitarbeiterList,
    mitarbeiterStamm,
    settings,
    ucNotes,
    ucInvoices,
    usecases,
    deletedUcs,
    deletedPartners,
    logs,
    achievementUnlocks,
    wirkung,
    pmDaten,
  ]);

  const handleSyncWithServer = async (direction: 'push' | 'pull'): Promise<{ ok: boolean; message: string }> => {
    if (typeof window === 'undefined' || window.location.protocol === 'file:') {
      return { ok: false, message: 'Im Offline-HTML-Modus (file://) steht kein lokaler Express-Server zur Verfügung.' };
    }
    try {
      if (direction === 'push') {
        setServerSyncStatus('saving');
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: buildStatePayload() }),
        });
        if (!res.ok) throw new Error('Serverfehler beim Speichern');
        const data = await res.json();
        setLastServerSync(data.savedAt || new Date().toISOString());
        setServerSyncStatus('synced');
        return { ok: true, message: `Server-Persistenz erfolgreich aktualisiert (data/midlight_db.json).` };
      } else {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error('Server nicht erreichbar');
        const data = await res.json();
        const server = entpackeServerStand(data);
        if (!server) {
          return { ok: false, message: 'Auf dem Server existiert noch kein gespeicherter Stand.' };
        }
        applyFullStateSnapshot(server.stand, false);
        setLastServerSync(server.gespeichertAm || new Date().toISOString());
        setServerSyncStatus('synced');
        return { ok: true, message: 'Datenstand erfolgreich aus Server-Datenbank (data/midlight_db.json) geladen.' };
      }
    } catch (err: any) {
      setServerSyncStatus('offline');
      return { ok: false, message: err?.message || 'Verbindung zum Server fehlgeschlagen.' };
    }
  };

  // Listener for Ctrl+K and Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      // Esc bei offener Suche schließt nur die Suche. preventDefault ist ein zusätzliches Signal an
      // darunterliegende Ebenen; verlassen müssen sie sich darauf nicht, denn Use-Case-Formular und
      // Detailseite prüfen selbst, ob ein anderer modaler Dialog (die Suche) über ihnen offen ist.
      // So hängt das Verhalten nicht von der Reihenfolge ab, in der die Listener registriert wurden.
      if (e.key === 'Escape' && searchOpenRef.current && !e.defaultPrevented) {
        e.preventDefault();
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // GoBD Hash-Chained Central Log Writer
  const meldeLoeschung = useRueckgaengig();

  const writeLog = (
    module: string,
    action: string,
    details: string,
    meta?: {
      entityType?: string;
      entityId?: number;
      beforeJson?: string;
      afterJson?: string;
      pdfHash?: string;
    }
  ) => {
    setLogs((prev) => {
      const chainedPrev = prev.length > 0 && prev[0].hash ? prev : ensureAuditLogChain(prev);
      const newId = chainedPrev.length > 0 ? Math.max(...chainedPrev.map((l) => l.id)) + 1 : 1;
      const previousHash = chainedPrev.length > 0 ? chainedPrev[0].hash || GOBD_GENESIS_HASH : GOBD_GENESIS_HASH;
      const baseEntry: Omit<AuditLog, 'hash'> = {
        id: newId,
        timestamp: new Date().toISOString(),
        module,
        action,
        details,
        user: 'WIN.DN-Controller',
        entityType: meta?.entityType,
        entityId: meta?.entityId,
        beforeJson: meta?.beforeJson,
        afterJson: meta?.afterJson,
        pdfHash: meta?.pdfHash,
        previousHash,
      };
      const hash = computeAuditEntryHash(baseEntry, previousHash);
      return [{ ...baseEntry, hash }, ...chainedPrev];
    });
  };

  // ── Obsidian-Abgleich: Stand ohne Protokoll, damit Logeinträge die Automatik nicht auslösen ──
  const obsidianStand = useMemo<DashboardStand>(
    () => ({
      usecases, tasks, vergaben, partners, meilensteine: pmDaten.meilensteine, oekoprofit: oekoprofitCheckups,
      rechnungen, kontakte: pmDaten.kontakte, ucNotes, wirkung,
    }),
    [usecases, tasks, vergaben, partners, pmDaten.meilensteine, oekoprofitCheckups, rechnungen, pmDaten.kontakte, ucNotes, wirkung]
  );
  const obsidianUebernehmen = (s: DashboardStand, neu: NeueAufgabe[], protokoll: ProtokollEintrag[]) => {
    if (s.usecases !== usecases) setUsecases(s.usecases);
    if (s.vergaben !== vergaben) setVergaben(s.vergaben);
    if (s.partners !== partners) setPartners(s.partners);
    if (s.meilensteine !== pmDaten.meilensteine) updatePm({ meilensteine: s.meilensteine });
    if (s.oekoprofit !== oekoprofitCheckups) setOekoprofitCheckups(s.oekoprofit);
    // Neue Aufgaben: fortlaufende IDs, uid und quelle aus dem Plan
    const heute = heuteLokalISO();
    let naechste = s.tasks.reduce((m, t) => Math.max(m, t.id), 0) + 1;
    const angelegt = neu.map((n) => normalisiereTask({ ...n.task, id: naechste++, createdAt: heute } as Task));
    // gestempelt: erledigtAm und Folgeaufgaben wie bei Bedienung
    if (s.tasks !== tasks || angelegt.length) setTasksGestempelt(() => [...s.tasks, ...angelegt]);
    angelegt.forEach((t, i) =>
      writeLog('TASKS', 'CREATE', `Aufgabe "${t.title}" aus Obsidian angelegt (${neu[i].pfad}). Fällig: ${t.dueDate || 'Keine Frist'}`, {
        entityType: ENTITY_TYP.aufgabe, entityId: t.id, afterJson: JSON.stringify(t),
      })
    );
    protokoll.forEach((p) =>
      writeLog('OBSIDIAN', p.aktion, p.details, { entityType: p.entityType, entityId: p.entityId, beforeJson: p.beforeJson, afterJson: p.afterJson })
    );
  };
  const obsidian = useObsidian({
    stand: obsidianStand,
    uebernehmen: obsidianUebernehmen,
    protokolliere: (aktion, text) => writeLog('OBSIDIAN', aktion, text),
  });

  // Neu erreichte Abzeichen dauerhaft speichern, im GoBD-Audit-Log festhalten und anzeigen.
  // Nur in der Projekt-Steuerung aktiv – die neutrale Prüfungsansicht bleibt frei von Spielelementen.
  useEffect(() => {
    if (!gamificationEnabled) return;
    const previous = unlocksRef.current;
    const isFirstRun = previous === null;
    const { unlocks, newlyUnlocked } = mergeAchievementUnlocks(
      previous ?? [],
      projectAchievements,
      new Date().toISOString(),
      isFirstRun
    );
    if (!isFirstRun && newlyUnlocked.length === 0) return;

    unlocksRef.current = unlocks;
    setAchievementUnlocks(unlocks);

    if (isFirstRun) {
      if (unlocks.length > 0) {
        writeLog(
          'GAMIFICATION',
          'TROPHY_INIT',
          `Trophäenschrank initialisiert: ${newlyUnlocked.length} bereits erreichte Abzeichen aus dem Datenbestand übernommen.`,
          { entityType: 'Achievement', afterJson: JSON.stringify(unlocks) }
        );
      }
      return;
    }

    const byId = new Map(projectAchievements.map((a) => [a.id, a]));
    newlyUnlocked.forEach((u) => {
      const achievement = byId.get(u.achievementId);
      const title = achievement?.title ?? u.achievementId;
      writeLog(
        'GAMIFICATION',
        'ACHIEVEMENT_UNLOCK',
        `Abzeichen „${title}"${u.tier ? ` (${TIER_LABEL[u.tier]})` : ''} freigeschaltet.`,
        { entityType: 'Achievement', afterJson: JSON.stringify(u) }
      );
    });
    setAchievementToasts((prev) => [
      ...prev,
      ...newlyUnlocked.map((u) => {
        const achievement = byId.get(u.achievementId);
        return {
          key: `${unlockKey(u.achievementId, u.tier)}@${u.unlockedAt}`,
          title: achievement?.title ?? u.achievementId,
          description: achievement?.description ?? '',
          tier: u.tier,
          hidden: achievement?.hidden,
        };
      }),
    ]);
    // writeLog ist eine stabile Hilfsfunktion; unlocksRef liefert den aktuellen Stand
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectAchievements, gamificationEnabled]);

  // ── APP GLOBAL HANDLERS ──

  const handleUpdateSettings = (patch: Partial<SystemSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeLog('SYSTEM', 'SETTINGS', `Systemeinstellungen angepasst (${Object.keys(patch).join(', ')}).`, {
        entityType: 'SystemSettings',
        beforeJson: JSON.stringify(prev),
        afterJson: JSON.stringify(next),
      });
      return next;
    });
  };


  // ── Rechnungsablage (Light): ablegen, zuordnen, übergeben – ohne Förderlogik ──
  const handleBelegAblegen = (e: BelegEingabe, datei?: BelegDatei) => {
    const heute = heuteLokalISO();
    setRechnungen((prev) => {
      const id = prev.length ? Math.max(...prev.map((r) => r.id)) + 1 : 1;
      return [...prev, baueBeleg(e, { id, uid: neueUid(), datei, pdfHash: datei?.hash, createdAt: new Date().toISOString() }, heute)];
    });
    writeLog('BELEGE', 'CREATE', `Rechnung ${e.rechnungsnummer || '(ohne Nr.)'} von ${e.rechnungssteller} abgelegt${datei ? ` (PDF ${datei.name})` : ''}.`, {
      entityType: 'Rechnungsbeleg',
      pdfHash: datei?.hash,
    });
  };
  const handleBelegAendern = (id: number, e: BelegEingabe) => {
    const alt = rechnungen.find((r) => r.id === id);
    if (!alt) return;
    const neu = baueBeleg(e, alt, heuteLokalISO());
    setRechnungen((prev) => prev.map((r) => (r.id === id ? neu : r)));
    writeLog('BELEGE', 'UPDATE', `Rechnung ${neu.rechnungsnummer || '(ohne Nr.)'} von ${neu.rechnungssteller} geändert.`, {
      entityType: 'Rechnungsbeleg',
      entityId: id,
      beforeJson: JSON.stringify(alt),
      afterJson: JSON.stringify(neu),
      pdfHash: neu.datei?.hash,
    });
  };
  const handleBelegUebergabe = (ids: number[], datum: string | null) => {
    setRechnungen((prev) =>
      prev.map((r) => (ids.includes(r.id) ? { ...r, uebergebenAm: datum ?? undefined, status: datum ? 'EINGEREICHT' : 'ENTWURF' } : r))
    );
    writeLog('BELEGE', datum ? 'HANDOVER' : 'HANDOVER_UNDO', datum ? `${ids.length} Rechnung(en) an das Finanzteam übergeben.` : `Übergabe von ${ids.length} Rechnung(en) zurückgenommen.`);
  };
  const handleBelegLoeschen = (id: number) => {
    const alt = rechnungen.find((r) => r.id === id);
    if (!alt) return;
    const index = rechnungen.findIndex((r) => r.id === id);
    setRechnungen((prev) => prev.filter((r) => r.id !== id));
    meldeLoeschung(`Rechnung ${alt.rechnungsnummer || '(ohne Nr.)'} gelöscht`, () => {
      setRechnungen((prev) => wiederEinfuegen(prev, alt, index));
      writeLog('BELEGE', 'RESTORE', `Rechnung ${alt.rechnungsnummer || '(ohne Nr.)'} von ${alt.rechnungssteller} wiederhergestellt.`);
    });
    writeLog('BELEGE', 'DELETE', `Rechnung ${alt.rechnungsnummer || '(ohne Nr.)'} von ${alt.rechnungssteller} gelöscht.`, {
      entityType: 'Rechnungsbeleg',
      entityId: id,
      beforeJson: JSON.stringify(alt),
    });
  };

  // Vergaben Procurements Page Handlers
  const handleAddVergabe = (vergabe: Omit<Vergabe, 'id'>) => {
    setVergaben((prev) => {
      const nextId = prev.length > 0 ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const item = { ...vergabe, id: nextId, uid: neueUid() };
      writeLog('PROCUREMENT', 'CREATE', `Ausschreibung/Vergabe "${item.titel}" im Status "${item.status}" angelegt.`, {
        entityType: 'Vergabe',
        entityId: nextId,
        afterJson: JSON.stringify(item),
      });
      return [...prev, item];
    });
  };

  const handleUpdateVergabe = (id: number, updated: Partial<Vergabe>) => {
    setVergaben((prev) =>
      prev.map((v) => {
        if (v.id === id) {
          const item = { ...v, ...updated };
          writeLog('PROCUREMENT', 'UPDATE', `Ausschreibungsdetails für "${v.titel}" angepasst.`, {
            entityType: 'Vergabe',
            entityId: id,
            beforeJson: JSON.stringify(v),
            afterJson: JSON.stringify(item),
          });
          return item;
        }
        return v;
      })
    );
  };

  const handleDeleteVergabe = (id: number) => {
    const matched = vergaben.find((v) => v.id === id);
    const index = vergaben.findIndex((v) => v.id === id);
    setVergaben((prev) => prev.filter((v) => v.id !== id));
    if (matched) {
      meldeLoeschung(`Vergabe „${matched.titel}“ gelöscht`, () => {
        setVergaben((prev) => wiederEinfuegen(prev, matched, index));
        writeLog('PROCUREMENT', 'RESTORE', `Ausschreibung "${matched.titel}" wiederhergestellt.`);
      });
    }
    if (matched) {
      writeLog('PROCUREMENT', 'DELETE', `Ausschreibung "${matched.titel}" gelöscht.`, {
        entityType: 'Vergabe',
        entityId: id,
        beforeJson: JSON.stringify(matched),
      });
    }
  };

  // Ökoprofit-Checkup Handlers (0835)
  const handleAddOekoprofit = (item: Omit<OekoprofitCheckup, 'id'>) => {
    setOekoprofitCheckups((prev) => {
      const nextId = prev.length > 0 ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const entry = { ...item, id: nextId, uid: neueUid() };
      writeLog('PROCUREMENT', 'CREATE', `Ökoprofit-Checkup für Startup "${entry.startupName}" (5.000 € brutto, Pos. 0835) angelegt.`);
      return [...prev, entry];
    });
  };

  const handleUpdateOekoprofit = (id: number, updated: Partial<OekoprofitCheckup>) => {
    setOekoprofitCheckups((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const item = { ...c, ...updated };
          writeLog('PROCUREMENT', 'UPDATE', `Ökoprofit-Checkup "${item.startupName}" aktualisiert (${item.status}).`);
          return item;
        }
        return c;
      })
    );
  };

  const handleDeleteOekoprofit = (id: number) => {
    const matched = oekoprofitCheckups.find((c) => c.id === id);
    const index = oekoprofitCheckups.findIndex((c) => c.id === id);
    setOekoprofitCheckups((prev) => prev.filter((c) => c.id !== id));
    if (matched) {
      meldeLoeschung(`Ökoprofit-Checkup „${matched.startupName}“ entfernt`, () => {
        setOekoprofitCheckups((prev) => wiederEinfuegen(prev, matched, index));
        writeLog('PROCUREMENT', 'RESTORE', `Ökoprofit-Checkup "${matched.startupName}" wiederhergestellt.`);
      });
      writeLog('PROCUREMENT', 'DELETE', `Ökoprofit-Checkup "${matched.startupName}" entfernt.`);
    }
  };

  // Ökoprofit-Checkup -> Pos. 0835 Sachbeleg Automatisierung
  const handleCreateOekoprofitInvoice = (
    checkup: OekoprofitCheckup,
    trancheIndex: 1 | 2 | 3
  ): { ok: boolean; rechnungId?: number; error?: string } => {
    const basis = checkup.verguetungBrutto || 5000;
    const factor = trancheIndex === 3 ? 0.5 : 0.25;
    const trancheLabel =
      trancheIndex === 1 ? '1. Abschlag (25 %)' : trancheIndex === 2 ? '2. Abschlag (25 %)' : 'Schlusszahlung (50 %)';
    const brutto = roundEuro(basis * factor);
    const netto = roundEuro(brutto / 1.19);
    const todayISO = new Date().toISOString().slice(0, 10);
    const yearNum = Math.max(2025, Math.min(2029, new Date().getFullYear()));
    const monthNum = new Date().getMonth() + 1;
    const quartal = Math.ceil(monthNum / 3);

    const newBelegDraft: Omit<Rechnungsbeleg, 'id'> = {
      rechnungsnummer: `OEKO-${checkup.id}-T${trancheIndex}`,
      rechnungssteller: checkup.berater || 'Ökoprofit-Beratungspartner',
      leistungsbeschreibung: `Ökoprofit-Checkup "${checkup.startupName}" – ${trancheLabel}`,
      rechnungsdatum: todayISO,
      zahlungsdatum: null,
      kostenkategorie: 'Ökoprofit-Checkup',
      profiPosition: '0835',
      foerderjahr: yearNum,
      quartal,
      arbeitspaket: 'AP2 – Technologietransfer',
      betragNetto: netto,
      betragBrutto: brutto,
      mwstSatz: 19,
      foerderfaehigerBetrag: settings.vorsteuerabzugsberechtigt ? netto : brutto,
      foerderfaehig: true,
      status: 'ENTWURF',
      bezuege: [{ typ: 'oekoprofit', id: checkup.id }],
    };

    const nextId = rechnungen.length > 0 ? Math.max(...rechnungen.map((x) => x.id)) + 1 : 1;
    const item: Rechnungsbeleg = { ...newBelegDraft, id: nextId, uid: neueUid() };
    setRechnungen((prev) => [...prev, item]);

    const patch: Partial<OekoprofitCheckup> =
      trancheIndex === 1
        ? { tranche1Invoiced: true }
        : trancheIndex === 2
        ? { tranche2Invoiced: true }
        : { tranche3Invoiced: true };
    setOekoprofitCheckups((prev) => prev.map((c) => (c.id === checkup.id ? { ...c, ...patch } : c)));

    writeLog(
      'EXPENSES',
      'CREATE',
      `Ökoprofit-Teilrechnung ${item.rechnungsnummer} (${trancheLabel}: ${brutto} € brutto / ${netto} € netto) aus Checkup "${checkup.startupName}" in Sachbelege (0835) übergeben.`,
      {
        entityType: 'Rechnungsbeleg',
        entityId: nextId,
        afterJson: JSON.stringify(item),
      }
    );
    return { ok: true, rechnungId: nextId };
  };

  // End-to-End Booster-Pipeline (Partner Match -> Use-Case + 37.000-€-Vergabe 0835)
  const handleCreateBoosterPipeline = (
    industryPartner: Partner,
    providerPartner: Partner
  ): { ok: boolean; useCaseId: number; vergabeId: number } => {
    const newUcId = usecases.length > 0 ? Math.max(...usecases.map((u) => u.id)) + 1 : 1;
    const newVergabeId = vergaben.length > 0 ? Math.max(...vergaben.map((v) => v.id)) + 1 : 1;
    const deadlineDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const newUseCase: UseCase = {
      id: newUcId,
      uid: neueUid(),
      titel: `Transformations-Booster: ${industryPartner.name} × ${providerPartner.name}`,
      unternehmen: industryPartner.name,
      startupPartner: providerPartner.name,
      ansprechpartner: industryPartner.email || providerPartner.email || 'WIN.DN Projektteam',
      branche: industryPartner.branche || providerPartner.branche || 'Übergreifend',
      reifegrad: 'Pilotbetrieb',
      batch: 'Batch 3',
      thema: providerPartner.tech || 'Industrielle Transformation',
      risiken: 'Technische Integration & BAFA-Freigabe vor Beauftragung sicherstellen.',
      politischeRelevanz: 4,
      deadline: deadlineDate,
      erfolgswahrscheinlichkeit: 75,
      status: 'in Vorbereitung',
      notizen: `Automatisch aus Partner-Matchmaking initialisiert (${industryPartner.name} + ${providerPartner.name}).`,
      sharepointUrl: '',
      websiteUrl: providerPartner.web || '',
      loesung: providerPartner.tech || providerPartner.name,
      problemstellung: `Transformationsbedarf am Industriestandort ${industryPartner.name} (${industryPartner.branche}).`,
      loesungsansatz: `Pilotierung der Lösung von ${providerPartner.name} im Rahmen eines 37.000-€-Transformations-Boosters.`,
      statusNextSteps: '1. BAFA-Freigabe der Vergabe einholen, 2. Leistungsbeschreibung finalisieren, 3. Kick-off.',
      standortMehrwert: `Stärkung der regionalen Wertschöpfung im Wirtschaftsraum Düren durch Kooperation von ${industryPartner.name} und ${providerPartner.name}.`,
      todos: [
        { id: `tb-${newUcId}-1`, text: 'Leistungsbeschreibung & Vergleichsangebot einholen', completed: false, dueDate: deadlineDate },
        { id: `tb-${newUcId}-2`, text: 'Schriftliche BAFA-Freigabe (Pos. 0835) dokumentieren', completed: false, dueDate: deadlineDate },
        { id: `tb-${newUcId}-3`, text: 'Auftragsvergabe / Direktauftrag (37.000 €) unterzeichnen', completed: false, dueDate: deadlineDate },
        { id: `tb-${newUcId}-4`, text: 'Kick-off & Meilensteinplan zwischen Industrie und Startup abstimmen', completed: false, dueDate: deadlineDate },
        { id: `tb-${newUcId}-5`, text: 'Pilotbetrieb & Technologietransfer dokumentieren', completed: false, dueDate: deadlineDate },
        { id: `tb-${newUcId}-6`, text: 'Schlussrechnung & Verwendungsnachweis (Pos. 0835) in ZA aufnehmen', completed: false, dueDate: deadlineDate },
      ],
    };

    const newVergabe: Vergabe = {
      id: newVergabeId,
      uid: neueUid(),
      titel: `Transformations-Booster: ${industryPartner.name} / ${providerPartner.name}`,
      auftragnehmer: providerPartner.name,
      vergabeart: 'Freihändige Vergabe / Direktauftrag',
      auftragswert: 37000,
      ausschreibungsDatum: new Date().toISOString().slice(0, 10),
      abgabeFrist: null,
      zuschlagsDatum: null,
      vertragsende: deadlineDate,
      arbeitspaket: 'AP5 – Use-Cases',
      bafaFreigabe: false,
      useCaseId: newUcId,
      status: 'Vorbereitung',
      notizen: `Verknüpft mit Use-Case #${newUcId}. Compliance-Gate: Sachbelege erst nach BAFA-Freigabe einreichbar.`,
    };

    setUsecases((prev) => [...prev, newUseCase]);
    setVergaben((prev) => [...prev, newVergabe]);

    writeLog(
      'USECASES',
      'CREATE',
      `Booster-Pipeline initialisiert: Use-Case #${newUcId} ("${newUseCase.titel}") + Pos. 0835 Vergabe #${newVergabeId} über 37.000,00 € (BAFA-Freigabe offen).`,
      {
        entityType: 'UseCase+Vergabe',
        entityId: newUcId,
        afterJson: JSON.stringify({ useCaseId: newUcId, vergabeId: newVergabeId, auftragswert: 37000 }),
      }
    );

    return { ok: true, useCaseId: newUcId, vergabeId: newVergabeId };
  };

  // Use Case Page Handlers
  const handleAddUseCase = (uc: any) => {
    setUsecases((prev) => {
      const { id: _dummyId, ...ucData } = uc;
      const nextId = prev.length > 0 ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const item = { ...ucData, id: nextId, uid: neueUid() };

      setTimeout(() => {
        setUcNotes((notesPrev) => ({ ...notesPrev, [nextId]: [] }));
        setUcInvoices((invPrev) => ({ ...invPrev, [nextId]: [] }));
      }, 0);

      writeLog('USECASES', 'CREATE', `Neuer Pilot-Use Case "${item.titel}" registriert.`, {
        entityType: 'UseCase',
        entityId: nextId,
      });
      return [...prev, item];
    });
  };

  const handleUpdateUseCase = (id: number, ucPatch: Partial<any>) => {
    const { todos: neueTodos, ...uc } = ucPatch || {};
    if (Array.isArray(neueTodos)) {
      const d = todoDiff(todosAusTasks(tasks, id), neueTodos);
      const heute = new Date().toISOString().slice(0, 10);
      // Entfernte To-Dos rückgängig machen können: die Aufgabe wieder einsetzen bzw. den Use-Case-Bezug zurückgeben
      const entfernteAufgaben = d.entfernt
        .map((tid) => ({ t: tasks.find((x) => x.id === tid), i: tasks.findIndex((x) => x.id === tid) }))
        .filter((x): x is { t: Task; i: number } => !!x.t);
      if (entfernteAufgaben.length) {
        const n = entfernteAufgaben.length;
        meldeLoeschung(n === 1 ? `To-Do „${entfernteAufgaben[0].t.title}“ gelöscht` : `${n} To-Dos gelöscht`, () => {
          setTasksGestempelt((prev) =>
            entfernteAufgaben.reduce((liste, { t, i }) => {
              const da = liste.find((x) => x.id === t.id);
              if (!da) return wiederEinfuegen(liste, t, i);
              const b = bezuegeVon(da);
              return b.some((x) => x.typ === 'usecase' && x.id === id)
                ? liste
                : liste.map((x) => (x.id === t.id ? mitBezuegen(x, [...b, { typ: 'usecase', id }]) : x));
            }, prev)
          );
          writeLog('TASKS', 'RESTORE', `${n} To-Do(s) im Use Case wiederhergestellt.`);
        });
      }
      setTasksGestempelt((prev) => {
        // Entfernen im Use Case löst nur diesen Bezug; gelöscht wird nur, was sonst nirgends hängt.
        let next = prev
          .flatMap((t) => {
            if (!d.entfernt.includes(t.id)) return [t];
            const rest = bezuegeVon(t).filter((b) => !(b.typ === 'usecase' && b.id === id));
            return rest.length || (t.kategorien || []).length ? [mitBezuegen(t, rest)] : [];
          })
          .map((t) => {
            const g = d.geaendert.find((x) => x.id === t.id);
            return g ? { ...t, ...g.patch, updatedAt: heute } : t;
          });
        let nextId = next.length ? Math.max(...next.map((t) => t.id)) + 1 : 1;
        d.neu.forEach((td) => {
          next = [
            ...next,
            mitBezuegen(
              { id: nextId++, title: td.text, description: '', dueDate: td.dueDate || null, status: td.completed ? 'erledigt' : 'offen', priority: 'mittel', kategorien: [], createdAt: heute } as Task,
              [{ typ: 'usecase', id }]
            ),
          ];
        });
        return next;
      });
      const ucTitel = usecases.find((u) => u.id === id)?.titel;
      if (d.neu.length) writeLog('TASKS', 'CREATE', `${d.neu.length} Aufgabe(n) zu Use Case "${ucTitel}" angelegt.`);
      if (d.entfernt.length) writeLog('TASKS', 'DELETE', `${d.entfernt.length} Aufgabe(n) von Use Case "${ucTitel}" gelöscht.`);
      if (d.geaendert.length) writeLog('TASKS', 'UPDATE', `${d.geaendert.length} Aufgabe(n) von Use Case "${ucTitel}" aktualisiert.`);
      if (Object.keys(uc).length === 0) return;
    }
    setUsecases((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const item = { ...u, ...uc };
          writeLog('USECASES', 'UPDATE', `Pilot-Details "${u.titel}" angepasst.`);
          return item;
        }
        return u;
      })
    );
  };

  const handleDeleteUseCase = (id: number) => {
    const matched = usecases.find((u) => u.id === id);
    if (matched) {
      const index = usecases.findIndex((u) => u.id === id);
      const titleLowerAlt = matched.titel.toLowerCase();
      const warSchonGeloescht = deletedUcs.includes(titleLowerAlt);
      const betroffeneAufgaben = tasks.filter((t) => bezuegeVon(t).some((x) => x.typ === 'usecase' && x.id === id)).map((t) => t.id);
      meldeLoeschung(`Use Case „${matched.titel}“ gelöscht`, () => {
        if (!warSchonGeloescht) setDeletedUcs((prev) => prev.filter((t) => t !== titleLowerAlt));
        setUsecases((prev) => wiederEinfuegen(prev, matched, index));
        setTasks((prev) =>
          prev.map((t) => {
            if (!betroffeneAufgaben.includes(t.id)) return t;
            const b = bezuegeVon(t);
            return b.some((x) => x.typ === 'usecase' && x.id === id) ? t : mitBezuegen(t, [...b, { typ: 'usecase', id }]);
          })
        );
        writeLog('USECASES', 'RESTORE', `Pilotusecase "${matched.titel}" wiederhergestellt.`);
      });
      setDeletedUcs((prev) => {
        const titleLower = matched.titel.toLowerCase();
        if (!prev.includes(titleLower)) {
          return [...prev, titleLower];
        }
        return prev;
      });
      setUsecases((prev) => prev.filter((u) => u.id !== id));
      setTasks((prev) =>
        prev.map((t) => {
          const b = bezuegeVon(t);
          return b.some((x) => x.typ === 'usecase' && x.id === id) ? mitBezuegen(t, b.filter((x) => !(x.typ === 'usecase' && x.id === id))) : t;
        })
      );
      writeLog('USECASES', 'DELETE', `Pilotusecase "${matched.titel}" gelöscht.`);
    }
  };

  const handleResetBatch2 = () => {
    const batch2Seeds = INITIAL_USECASES.filter((u) => u.batch === 'Batch 2');
    setUsecases((prev) => {
      const nonBatch2 = prev.filter((u) => u.batch !== 'Batch 2');
      return sanitizeAndDeduplicate([...nonBatch2, ...batch2Seeds], INITIAL_USECASES);
    });
    writeLog('USECASES', 'RESET', 'Batch 2 Vorbereitungs-Unternehmen auf Standard-Vorbereitungsliste synchronisiert.');
  };

  const handleAddUcNote = (ucId: number, note: { text: string; type: string }) => {
    const notesList = ucNotes[ucId] || [];
    const nextId = notesList.length > 0 ? Math.max(...notesList.map((n) => n.id)) + 1 : 101;
    const newNote = {
      id: nextId,
      text: note.text,
      type: note.type,
      date: new Date().toISOString().slice(0, 10),
    };

    setUcNotes((prev) => ({
      ...prev,
      [ucId]: [...notesList, newNote],
    }));

    const matchedUc = usecases.find((u) => u.id === ucId);
    writeLog('USECASES', 'ADD_NOTE', `Timeline Note im Use Case "${matchedUc?.titel}" hinzugefügt.`);
  };

  const handleDeleteUcNote = (ucId: number, noteId: number) => {
    const notiz = (ucNotes[ucId] || []).find((n) => n.id === noteId);
    const notizIndex = (ucNotes[ucId] || []).findIndex((n) => n.id === noteId);
    if (notiz) {
      meldeLoeschung('Notiz gelöscht', () => {
        setUcNotes((prev) => ({ ...prev, [ucId]: wiederEinfuegen(prev[ucId] || [], notiz, notizIndex) }));
      });
    }
    setUcNotes((prev) => ({
      ...prev,
      [ucId]: (prev[ucId] || []).filter((n) => n.id !== noteId),
    }));
    const matchedUc = usecases.find((u) => u.id === ucId);
    writeLog('USECASES', 'DELETE_NOTE', `Timeline Note im Use Case "${matchedUc?.titel}" entfernt.`);
  };

  const handleLinkInvoice = (ucId: number, invoiceId: number) => {
    const assignedIds = ucInvoices[ucId] || [];
    if (assignedIds.includes(invoiceId)) return;

    setUcInvoices((prev) => ({
      ...prev,
      [ucId]: [...assignedIds, invoiceId],
    }));

    const matchedUc = usecases.find((u) => u.id === ucId);
    const matchedInv = rechnungen.find((r) => r.id === invoiceId);
    writeLog('USECASES', 'LINK_BELEG', `Rechnung ${matchedInv?.rechnungsnummer} mit Use-Case "${matchedUc?.titel}" verknüpft.`);
  };

  const handleUnlinkInvoice = (ucId: number, invoiceId: number) => {
    setUcInvoices((prev) => ({
      ...prev,
      [ucId]: (prev[ucId] || []).filter((id) => id !== invoiceId),
    }));

    const matchedUc = usecases.find((u) => u.id === ucId);
    const matchedInv = rechnungen.find((r) => r.id === invoiceId);
    writeLog('USECASES', 'UNLINK_BELEG', `Verknüpfung von Rechnung ${matchedInv?.rechnungsnummer} zu Use-Case "${matchedUc?.titel}" aufgehoben.`);
  };

  // Tasks Handlers
  const handleAddTask = (task: Omit<Task, 'id' | 'createdAt'>) => {
    setTasksGestempelt((prev) => {
      const nextId = prev.length > 0 ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const item: Task = normalisiereTask({
        ...task,
        id: nextId,
        uid: neueUid(),
        createdAt: new Date().toISOString().slice(0, 10),
      } as Task);
      writeLog('TASKS', 'CREATE', `Neue Aufgabe "${item.title}" angelegt. Fällig: ${item.dueDate || 'Keine Frist'}`);
      return [...prev, item];
    });
  };

  const handleUpdateTask = (id: number, updated: Partial<Task>) => {
    setTasksGestempelt((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          // Wer Bezüge mitschickt, ersetzt sie; sonst gelten geänderte Einzelfelder als neuer erster Bezug.
          const basis = updated.bezuege ? { ...t, useCaseId: null, vergabeId: null, rechnungId: null } : { ...t, bezuege: t.bezuege?.filter(
                  (b) =>
                    !(b.typ === 'usecase' && 'useCaseId' in updated && updated.useCaseId !== t.useCaseId) &&
                    !(b.typ === 'vergabe' && 'vergabeId' in updated && updated.vergabeId !== t.vergabeId) &&
                    !(b.typ === 'rechnung' && 'rechnungId' in updated && updated.rechnungId !== t.rechnungId)
                ) };
          const item = normalisiereTask({ ...basis, ...updated, updatedAt: new Date().toISOString().slice(0, 10) } as Task);
          writeLog('TASKS', 'UPDATE', `Aufgabe "${item.title}" aktualisiert (Status: ${item.status}).`);
          return item;
        }
        return t;
      })
    );
  };

  /** Sammeländerung (Mehrfachauswahl, Kategorien umbenennen/entfernen) in einem Schritt. */
  const handleSetTasks = (fn: (prev: Task[]) => Task[], logText: string) => {
    setTasksGestempelt((prev) => fn(prev).map(normalisiereTask));
    writeLog('TASKS', 'UPDATE', logText);
  };

  const handleDeleteTask = (id: number) => {
    const matched = tasks.find((t) => t.id === id);
    const index = tasks.findIndex((t) => t.id === id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (matched) {
      meldeLoeschung(`Aufgabe „${matched.title}“ gelöscht`, () => {
        setTasks((prev) => wiederEinfuegen(prev, matched, index));
        writeLog('TASKS', 'RESTORE', `Aufgabe "${matched.title}" wiederhergestellt.`);
      });
      writeLog('TASKS', 'DELETE', `Aufgabe "${matched.title}" gelöscht.`);
    }
  };

  // Partner Database Handlers
  const handleAddPartner = (partner: Omit<Partner, 'id'>) => {
    setPartners((prev) => {
      const nextId = prev.length > 0 ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const item = { ...partner, id: nextId, uid: neueUid() };
      writeLog('PARTNER', 'CREATE', `Neuer Partner "${item.name}" (${item.typ}) eingetragen.`);
      return [...prev, item];
    });
  };

  const handleUpdatePartner = (id: number, updated: Partial<Partner>) => {
    setPartners((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const item = { ...p, ...updated };
          writeLog('PARTNER', 'UPDATE', `Partnerdetails für "${p.name}" angepasst.`);
          return item;
        }
        return p;
      })
    );
  };

  const handleDeletePartner = (id: number) => {
    const matched = partners.find((p) => p.id === id);
    const index = partners.findIndex((p) => p.id === id);
    setPartners((prev) => prev.filter((p) => p.id !== id));
    if (matched) {
      // gelöschte Seed-Partner sollen beim nächsten Laden nicht zurückkehren
      const name = String(matched.name || '').toLowerCase().trim();
      const warSchonGeloescht = deletedPartners.includes(name);
      meldeLoeschung(`Partner „${matched.name}“ gelöscht`, () => {
        if (!warSchonGeloescht) setDeletedPartners((prev) => prev.filter((n) => n !== name));
        setPartners((prev) => wiederEinfuegen(prev, matched, index));
        writeLog('PARTNER', 'RESTORE', `Partner "${matched.name}" wiederhergestellt.`);
      });
      setDeletedPartners((prev) => (prev.includes(name) ? prev : [...prev, name]));
      writeLog('PARTNER', 'DELETE', `Partner "${matched.name}" gelöscht.`);
    }
  };

  const handleToggleMatch = (industryId: number, providerId: number, type: PartnerMatch['type']) => {
    const existingIndex = matches.findIndex((x) => x.industryId === industryId && x.providerId === providerId);
    if (existingIndex > -1) {
      if (type === 'NONE') {
        setMatches((prev) => prev.filter((_, idx) => idx !== existingIndex));
      } else {
        setMatches((prev) => prev.map((m, idx) => (idx === existingIndex ? { ...m, type } : m)));
      }
    } else if (type !== 'NONE') {
      const newId = matches.length > 0 ? Math.max(...matches.map((x) => x.id || 0)) + 1 : 1;
      setMatches((prev) => [...prev, { id: newId, industryId, providerId, type }]);
    }

    const indPartner = partners.find((p) => p.id === industryId);
    const provPartner = partners.find((p) => p.id === providerId);
    writeLog('MATCHMAKING', 'TOGGLE', `Beziehung zwischen "${indPartner?.name}" und "${provPartner?.name}" auf "${type}" gesetzt.`);
  };


  // Systems settings snapshots save/loads
  const handleResetDatabase = () => {
    localStorage.removeItem('midlight_personal');
    localStorage.removeItem('midlight_rechnungen');
    localStorage.removeItem('midlight_mittelabrufe');
    localStorage.removeItem('midlight_zas');
    localStorage.removeItem('midlight_vergaben');
    localStorage.removeItem('midlight_oekoprofit_checkups');
    localStorage.removeItem('midlight_partners');
    localStorage.removeItem('midlight_matches');
    localStorage.removeItem('midlight_buchungen');
    localStorage.removeItem('midlight_uc_notes');
    localStorage.removeItem('midlight_uc_invoices');
    localStorage.removeItem(WIRKUNG_STORAGE_KEY);
    localStorage.removeItem(PM_STORAGE_KEY);
    localStorage.removeItem('midlight_usecases');
    localStorage.removeItem('midlight_deleted_usecases');
    localStorage.removeItem('midlight_deleted_partners');
    localStorage.removeItem('midlight_audit_logs');
    localStorage.removeItem(STORAGE_KEYS.settings);
    localStorage.removeItem(STORAGE_KEYS.mitarbeiterStamm);

    setSettings(DEFAULT_SETTINGS);
    setMitarbeiterStamm(INITIAL_MITARBEITER_STAMM);
    setWirkung({});
    setPmDaten(sanitizePm(null));
    setMitarbeiterList(['von Styp-Rekowski', 'Lena Guth', 'Lea Fischöder']);
    setPersonal([]);
    setRechnungen([]);
    setMittelabrufe([]);
    setZas([]);
    setVergaben(ergaenzeUids(INITIAL_VERGABEN));
    setOekoprofitCheckups(ergaenzeUids(INITIAL_OEKOPROFIT));
    setPartners(ergaenzeUids(INITIAL_PARTNERS));
    setMatches(INITIAL_MATCHES);
    setBuchungen([]);
    setUsecases(ergaenzeUids(INITIAL_USECASES));
    setDeletedUcs([]);
    setDeletedPartners([]);
    setUcNotes({});
    setUcInvoices({});

    setLogs(
      ensureAuditLogChain([
        {
          id: 1,
          timestamp: new Date().toISOString(),
          module: 'SYSTEM',
          action: 'RESET',
          details: 'Datenbank vollständig auf verifizierte BAFA-Seeddaten (FKZ 46SK0267X) zurückgesetzt.',
          user: 'System-Controller',
        },
      ])
    );
  };

  const exportDatabaseSnapshot = () => buildStatePayload();

  const onLoadJSONSnapshot = (snap: any) => {
    applyFullStateSnapshot(snap, true);
  };

  // Global search matching across collections (Strg+K)
  const getSearchResults = () => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];

    const results: { text: string; page: string; category: string }[] = [];

    rechnungen.forEach((r) => {
      const rechnungsnummer = r.rechnungsnummer || '';
      const rechnungssteller = r.rechnungssteller || '';
      const kostenkategorie = r.kostenkategorie || '';
      const beschreibung = r.leistungsbeschreibung || '';

      if (
        rechnungsnummer.toLowerCase().includes(q) ||
        rechnungssteller.toLowerCase().includes(q) ||
        kostenkategorie.toLowerCase().includes(q) ||
        beschreibung.toLowerCase().includes(q)
      ) {
        results.push({
          text: `Rechnung ${rechnungsnummer || 'ohne Nr.'} von ${rechnungssteller || 'unbekannt'}`,
          page: 'rechnungen',
          category: 'Rechnungsablage',
        });
      }
    });

    vergaben.forEach((v) => {
      const titel = v.titel || '';
      const auftragnehmer = v.auftragnehmer || '';
      const vergabeart = v.vergabeart || '';
      const notizen = v.notizen || '';

      if (
        titel.toLowerCase().includes(q) ||
        auftragnehmer.toLowerCase().includes(q) ||
        vergabeart.toLowerCase().includes(q) ||
        notizen.toLowerCase().includes(q)
      ) {
        results.push({
          text: `Ausschreibung: ${titel} (Bieter: ${auftragnehmer || 'keiner'})`,
          page: 'vergaben',
          category: 'Ausschreibungen/Vergabe',
        });
      }
    });

    usecases.forEach((u) => {
      const titel = u.titel || '';
      const unternehmen = u.unternehmen || '';
      const ansprechpartner = u.ansprechpartner || '';
      const branche = u.branche || '';
      const notizen = u.notizen || '';

      if (
        titel.toLowerCase().includes(q) ||
        unternehmen.toLowerCase().includes(q) ||
        ansprechpartner.toLowerCase().includes(q) ||
        branche.toLowerCase().includes(q) ||
        notizen.toLowerCase().includes(q)
      ) {
        results.push({
          text: `Use-Case: ${titel} (${unternehmen})`,
          page: 'usecase',
          category: 'Transformationspiloten',
        });
      }
    });

    oekoprofitCheckups.forEach((c) => {
      const startup = c.startupName || '';
      const berater = c.berater || '';
      const branche = c.branche || '';
      if (
        startup.toLowerCase().includes(q) ||
        berater.toLowerCase().includes(q) ||
        branche.toLowerCase().includes(q) ||
        'oekoprofit'.includes(q) ||
        'ökoprofit'.includes(q) ||
        'transformationsbooster'.includes(q)
      ) {
        results.push({
          text: `Ökoprofit-Checkup: ${startup} (${berater || 'Berater offen'} · ${c.status})`,
          page: 'vergaben',
          category: 'Ökoprofit / Pos. 0835',
        });
      }
    });

    return results.slice(0, 8);
  };

  const results = getSearchResults();

  const activeYearLabel =
    activeYear === null
      ? 'Alle Förderjahre'
      : activeYear === 'gesamt25'
      ? 'Förderjahr 2025 (Ab April)'
      : activeYear === 'mrz29'
      ? 'Förderjahr 2029 (Bis März)'
      : `Förderjahr ${activeYear}`;

  return (
    <div className="min-h-screen bg-canvas flex font-sans text-zinc-800 antialiased selection:bg-zs-signal-gelb/40 selection:text-zs-blau-schwarz">
      {/* Sidebar background backdrop overlay for mobile/tablet */}
      <AnimatePresence>
      {sidebarOpen && !settings.boardroomMode && (
        <OverlayBackdrop
          className="fixed inset-0 bg-[#041422]/70 backdrop-blur-xs z-20 xl:hidden cursor-pointer"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      </AnimatePresence>

      {/* ── SIDEBAR NAVIGATION (hidden cleanly in Boardroom mode or Print) ── */}
      {!settings.boardroomMode && (
        <aside
          className={`fixed inset-y-0 left-0 z-30 w-64 shrink-0 bg-[#041422] text-zinc-300 border-r border-[#1b2f42] flex flex-col justify-between transform transition-transform duration-300 xl:translate-x-0 xl:relative xl:h-screen print:hidden overflow-hidden ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Atmosphäre: Petrol-Schimmer und Sechseck-Textur hinter der Marke */}
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-80 bg-[radial-gradient(120%_70%_at_0%_0%,rgba(14,90,99,0.55),transparent_70%)]" />
          <div aria-hidden="true" className="hex-textur absolute inset-x-0 top-0 h-80" />
          <div className="relative flex flex-col h-full overflow-y-auto overflow-x-hidden scrollbar-thin">
            {/* Marke */}
            <div className="px-6 pt-6 pb-5">
              <div className="flex items-center gap-2.5">
                <svg viewBox="0 0 24 28" className="w-6 h-7 shrink-0" aria-hidden="true">
                  <path d="M12 1.5 22.5 7.5v13L12 26.5 1.5 20.5v-13Z" fill="none" stroke="var(--color-zs-signal-gelb)" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d="M12 8.5 16.5 11v6L12 19.5 7.5 17v-6Z" fill="var(--color-zs-signal-gelb)" />
                </svg>
                <div className="min-w-0">
                  <div className="text-zs-signal-gelb font-bold text-[17px] leading-none tracking-[-0.04em]">ZUKUNFTSSTOFF</div>
                  <div className="text-[10px] uppercase tracking-[0.16em] text-[#7cc7b3] font-semibold mt-1.5">Made in Düren · MiD-PCT</div>
                </div>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-white/85">
                <span className="w-1.5 h-1.5 rounded-full bg-zs-signal-gelb" aria-hidden="true" />
                Light · Projektmanagement
              </div>
            </div>

            {/* Quick-Access Search Trigger */}
            <div className="px-4 mb-4">
              <button
                onClick={() => setSearchOpen(true)}
                className="w-full relative bg-white/[0.06] hover:bg-white/10 transition text-left rounded-lg border border-white/10 px-3 py-2 flex items-center justify-between cursor-pointer"
              >
                <div className="text-xs text-white/70 flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-white/70" />
                  Suche (Strg+K)
                </div>
                <kbd className="text-[11px] bg-white/10 text-white/60 px-1.5 rounded-md font-sans">⌘K</kbd>
              </button>
            </div>

            <div className="py-2 px-1 flex-1">
              {LIGHT_NAV.map((gruppe, gi) => (
                <div key={gruppe.titel}>
                  <span className={`ueberzeile px-5 pt-2 pb-2 block text-white/60 ${gi > 0 ? 'mt-5' : ''}`}>{gruppe.titel}</span>
                  <nav className="space-y-0.5">
                    {gruppe.items.map((item) => {
                      const Icon = item.icon;
                      const isSelected = activePage === item.key;
                      const badge = item.key === 'fristen' ? fristenDringend : item.key === 'aufgaben' ? eingangAnzahl : item.key === 'rechnungen' ? belegeBedarf.gesamt : 0;
                      return (
                        <button
                          key={item.key}
                          onClick={() => navigateDirectFromMenu(item.key)}
                          aria-current={isSelected ? 'page' : undefined}
                          className={`group/nav w-full flex items-center gap-3 px-5 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                            isSelected
                              ? 'bg-gradient-to-r from-white/[0.11] to-white/[0.03] text-white shadow-[inset_3px_0_0_var(--color-zs-signal-gelb)]'
                              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 transition-colors ${isSelected ? 'text-zs-signal-gelb' : 'text-zinc-500 group-hover/nav:text-zinc-300'}`} />
                          <span className="text-left flex-1">{item.label}</span>
                          {!!badge && (
                            <span
                              data-nav-badge={item.key}
                              className={`relative isolate min-w-5 h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums flex items-center justify-center ${
                                item.key === 'fristen' || item.key === 'rechnungen' ? 'bg-zs-signal-gelb text-zs-blau-schwarz' : 'bg-white/15 text-white'
                              }`}
                              aria-label={
                                item.key === 'fristen'
                                  ? `${badge} dringende Fristen`
                                  : item.key === 'rechnungen'
                                    ? `${badge} Rechnungen mit Handlungsbedarf: ${belegeBedarf.ohne} ohne Zuordnung, ${belegeBedarf.liegend} seit über ${LIEGEFRIST_TAGE} Tagen nicht übergeben`
                                    : `${badge} Aufgaben im Eingang`
                              }
                              title={item.key === 'rechnungen' ? `${belegeBedarf.ohne} ohne Zuordnung · ${belegeBedarf.liegend} seit über ${LIEGEFRIST_TAGE} Tagen nicht übergeben` : undefined}
                            >
                              {/* Überfällige Fristen: einmaliger Puls beim Erscheinen, kein Dauerblinken */}
                              {item.key === 'fristen' && (
                                <span
                                  aria-hidden="true"
                                  data-badge-puls
                                  className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-zs-signal-gelb animate-[puls_800ms_var(--ease-emphasized)_400ms_1_both]"
                                />
                              )}
                              {badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>
              ))}
            </div>
          </div>

          {/* Sidebar Footer */}
          <div className="relative px-6 py-4 border-t border-white/[0.07] text-[11px] text-zinc-400 leading-snug">
            <div className="font-mono text-zinc-300 tracking-tight">FKZ {PROFI_STARK_FKZ}</div>
            <div className="mt-1">Light-Version · ohne Finanzcontrolling</div>
            <div className="text-[#7cc7b3] font-semibold mt-0.5">WIN.DN GmbH &middot; Düren</div>
          </div>
        </aside>
      )}

      {/* Main viewport area */}
      <div className="flex-grow flex flex-col min-h-screen lg:h-screen overflow-hidden">
        {/* ── CENTRAL SUB-HEADER CONTROLS ── */}
        <header className="bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/70 border-b border-zinc-200/80 h-16 px-4 lg:px-6 flex items-center justify-between z-10 print:hidden shrink-0 gap-3">
          <div className="flex items-center gap-3">
            {!settings.boardroomMode && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="xl:hidden p-1.5 border border-zinc-200 hover:bg-zinc-100 rounded-lg text-zinc-600 cursor-pointer"
                aria-label="Menü öffnen"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            {settings.boardroomMode && (
              <div className="flex items-center gap-2 pr-2 border-r border-zinc-200">
                <span className="font-extrabold text-sm text-zs-blau-schwarz tracking-tight">
                  ZUKUNFTSSTOFF
                </span>
                <span className="text-xs font-bold text-zs-textil-gruen-text hidden sm:inline">
                  Boardroom
                </span>
              </div>
            )}

            <nav aria-label="Brotkrumen" className="hidden sm:flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500">MiD-PCT Light</span>
              <span className="text-zinc-300" aria-hidden="true">/</span>
              <span className="font-semibold text-zs-blau-schwarz truncate" aria-current="page">{seitenTitel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ObsidianLeiste o={obsidian} />

            <button
              onClick={() => setSearchOpen(true)}
              className="h-8 px-3 text-sm border border-zinc-200 rounded-lg bg-white text-zinc-500 select-none cursor-pointer flex items-center gap-2 hover:border-zinc-300 transition"
              aria-label="Suche öffnen (Strg+K)"
            >
              <Search className="w-4 h-4" />
              <span className="hidden lg:inline">Suchen</span>
              <kbd className="hidden lg:inline text-[11px] bg-zinc-100 text-zinc-500 px-1.5 rounded-md">⌘K</kbd>
            </button>

            {/* GoBD-Integrität des Änderungslogs */}
            <button
              type="button"
              onClick={() => navigateDirectFromMenu('audit')}
              className="h-8 hidden md:flex items-center gap-1.5 px-2.5 rounded-lg border border-zinc-200 bg-white text-sm font-medium text-zinc-700 cursor-pointer hover:border-zinc-300 transition-colors"
              title={auditVerify.valid ? 'Änderungslog lückenlos (GoBD)' : 'Änderungslog: Integritätsprüfung fehlgeschlagen'}
            >
              {auditVerify.valid ? <ShieldCheck className="w-4 h-4 text-zs-textil-gruen-text" /> : <ShieldAlert className="w-4 h-4 text-red-600" />}
              GoBD
            </button>

            {/* Ansicht: Projekt-Steuerung, Präsentation */}
            <div className="relative">
              <button
                onClick={() => {
                  setViewMenuOpen((v) => !v);
                }}
                aria-expanded={viewMenuOpen}
                aria-haspopup="true"
                className={`h-8 px-2.5 text-sm font-medium rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  settings.privacyMode || settings.boardroomMode
                    ? 'bg-petrol/5 border-petrol/30 text-petrol'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden lg:inline">Ansicht</span>
              </button>
              {viewMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setViewMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-zinc-200 shadow-xl z-40 p-1.5 text-sm" role="menu">
                    {[
                      {
                        on: gamificationEnabled,
                        icon: gamificationEnabled ? Gamepad2 : ShieldCheck,
                        label: 'Projekt-Steuerung',
                        hint: gamificationEnabled ? 'Karte, Berater & Trophäen' : 'Aus: neutrale Prüfungs-Ansicht',
                        toggle: () => handleUpdateSettings({ gamificationMode: !gamificationEnabled }),
                      },
                      {
                        on: settings.boardroomMode,
                        icon: Presentation,
                        label: 'Präsentationsmodus',
                        hint: 'Seitenleiste für Gremien ausblenden',
                        toggle: () => handleUpdateSettings({ boardroomMode: !settings.boardroomMode }),
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={opt.on}
                          onClick={opt.toggle}
                          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-zinc-50 text-left cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-zinc-500 shrink-0" />
                          <span className="flex-1 min-w-0">
                            <span className="block font-medium text-zs-blau-schwarz">{opt.label}</span>
                            <span className="block text-xs text-zinc-500">{opt.hint}</span>
                          </span>
                          <span
                            className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${opt.on ? 'bg-petrol' : 'bg-zinc-300'}`}
                            aria-hidden="true"
                          >
                            <span
                              className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${opt.on ? 'translate-x-4' : 'translate-x-0.5'}`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => navigateDirectFromMenu('aufgaben')}
              className="h-8 px-3 text-sm font-semibold bg-petrol text-white rounded-lg hover:bg-petrol-dark transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Zur Aufgabenliste mit Schnellerfassung"
            >
              <Plus className="w-4 h-4" />
              <span>Neue Aufgabe</span>
            </button>

            {settings.boardroomMode && (
              <div className="hidden xl:flex items-center text-xs pl-3 ml-1 border-l border-zinc-200">
                <span className="font-mono font-medium text-zinc-700">FKZ {PROFI_STARK_FKZ}</span>
              </div>
            )}

          </div>
        </header>

        {/* ── CORE VIEW PAGES INJECTOR ── */}
        <main ref={mainRef} className="flex-grow p-6 overflow-y-auto scrollbar-thin bg-canvas print:p-0 print:bg-white">
          {/* DIN-A4 WIN.DN Print Letterhead */}
          <div className="print-letterhead hidden print:flex items-end justify-between mb-6 pb-3 border-b-2 border-[#041422]">
            <div>
              <div className="text-lg font-extrabold tracking-tight text-[#041422]">
                ZUKUNFTSSTOFF – Made in Düren (MiD-PTC)
              </div>
              <div className="text-xs text-zinc-600">
                WIN.DN Wirtschaftsförderung Düren GmbH &middot; STARK-Förderkennzeichen {PROFI_STARK_FKZ}
              </div>
            </div>
            <div className="text-right text-xs text-zinc-600 tabular-nums">
              <div>Projektmanagement (Light) &middot; Druckdatum: {new Date().toLocaleDateString('de-DE')}</div>
            </div>
          </div>

          {/* Seitenwechsel: eine kurze Einblendung für alle Module (key erzwingt Neustart) */}
          <motion.div
            key={activePage}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transitionBase}
            className={`${
              activePage === 'cockpit' || settings.boardroomMode ? 'max-w-full px-2 lg:px-6' : 'max-w-7xl'
            } mx-auto pb-12 print:pb-0 print:max-w-full print:px-0 page-stagger`}
          >
            {activePage === 'cockpit' && (
              <LightCockpit
                tasks={tasks}
                usecases={usecasesView}
                vergaben={vergaben}
                oekoprofitCheckups={oekoprofitCheckups}
                rechnungen={rechnungen}
                fristen={fristen}
                pm={pmDaten}
                spielstand={gamificationEnabled ? aufgabenSpielstand : null}
                achievements={gamificationEnabled ? displayAchievements : null}
                heuteISO={heuteLokalISO()}
                onNavigate={navigateDirectFromMenu}
                onOpenUseCase={(useCaseId) => handleCockpitDrilldown('usecase', { useCaseId })}
                onUpdateUseCase={handleUpdateUseCase}
                onZiel={(n) => updatePm({ aufgabenTagesziel: n })}
              />
            )}
            {activePage === 'rechnungen' && (
              <BelegablagePage
                rechnungen={rechnungen}
                quellen={aufgabenQuellen}
                heuteISO={heuteLokalISO()}
                onAblegen={handleBelegAblegen}
                onAendern={handleBelegAendern}
                onSetzeUebergabe={handleBelegUebergabe}
                onLoeschen={handleBelegLoeschen}
              />
            )}
            {activePage === 'vergaben' && (
              <VergabePage
                vergaben={vergaben}
                usecases={usecasesView}
                oekoprofitCheckups={oekoprofitCheckups}
                settings={settings}
                activeYear={activeYear}
                activeYearLabel={activeYearLabel}
                onAddVergabe={handleAddVergabe}
                onUpdateVergabe={handleUpdateVergabe}
                onDeleteVergabe={handleDeleteVergabe}
                onAddOekoprofit={handleAddOekoprofit}
                onUpdateOekoprofit={handleUpdateOekoprofit}
                onDeleteOekoprofit={handleDeleteOekoprofit}
                onCreateOekoprofitInvoice={handleCreateOekoprofitInvoice}
                onNavigateToRechnungen={() => navigateDirectFromMenu('rechnungen')}
                tasks={tasks}
                onUpdateTask={handleUpdateTask}
              />
            )}
            {activePage === 'usecase' && (
              <UseCasePage
                usecases={usecasesView}
                deletedUcs={deletedUcs}
                rechnungen={rechnungen}
                activeYear={activeYear}
                activeYearLabel={activeYearLabel}
                onAddUseCase={handleAddUseCase}
                onUpdateUseCase={handleUpdateUseCase}
                onDeleteUseCase={handleDeleteUseCase}
                ucNotes={ucNotes}
                onAddUcNote={handleAddUcNote}
                onDeleteUcNote={handleDeleteUcNote}
                ucInvoices={ucInvoices}
                onLinkInvoice={handleLinkInvoice}
                onUnlinkInvoice={handleUnlinkInvoice}
                tasks={tasks}
                onUpdateTask={handleUpdateTask}
                onResetBatch2={handleResetBatch2}
                vergaben={vergaben}
                oekoprofitCheckups={oekoprofitCheckups}
                settings={settings}
                initialUseCaseId={selectedUseCaseId}
              />
            )}
            {activePage === 'partner' && (
              <PartnerPage
                partners={partners}
                matches={matches}
                oekoprofitCheckups={oekoprofitCheckups}
                usecases={usecasesView}
                onAddPartner={handleAddPartner}
                onUpdatePartner={handleUpdatePartner}
                onDeletePartner={handleDeletePartner}
                onToggleMatch={handleToggleMatch}
                onCreateBoosterPipeline={handleCreateBoosterPipeline}
                onNavigateToVergaben={() => navigateDirectFromMenu('vergaben')}
              />
            )}
            {activePage === 'wirkung' && (
              <WirkungPage
                usecases={usecasesView}
                partners={partners}
                vergaben={vergaben}
                oekoprofitCheckups={oekoprofitCheckups}
                wirkung={wirkung}
                onChange={setWirkung}
                onOpenUseCase={(useCaseId) => handleCockpitDrilldown('usecase', { useCaseId })}
              />
            )}

            {activePage === 'steuerung' && (
              <SteuerungPage
                settings={settings}
                personal={personal}
                rechnungen={rechnungen}
                mitarbeiterStamm={mitarbeiterStamm}
                usecases={usecasesView}
                vergaben={vergaben}
                oekoprofitCheckups={oekoprofitCheckups}
                zas={zas}
                mittelabrufe={mittelabrufe}
                partners={partners}
                wirkung={wirkung}
                pm={pmDaten}
                onPmChange={updatePm}
                onNavigate={navigateDirectFromMenu}
                heuteISO={heuteLokalISO()}
              />
            )}
            {activePage === 'netzwerk' && (
              <NetzwerkPage
                partners={partners}
                usecases={usecasesView}
                matches={matches}
                oekoprofitCheckups={oekoprofitCheckups}
                onAddOekoprofit={handleAddOekoprofit}
                onUpdateOekoprofit={handleUpdateOekoprofit}
                onAddTask={handleAddTask}
                tasks={tasks}
                onUpdateTask={handleUpdateTask}
                onOpenAufgaben={() => navigateDirectFromMenu('aufgaben')}
                onToggleMatch={(i, pr, t) => handleToggleMatch(i, pr, t as PartnerMatch['type'])}
                pm={pmDaten}
                onPmChange={updatePm}
                heuteISO={heuteLokalISO()}
              />
            )}

            {activePage === 'fristen' && (
              <FristenPage fristen={fristen} onNavigate={navigateDirectFromMenu} />
            )}

            {activePage === 'aufgaben' && (
              <AufgabenPage
                tasks={tasks}
                usecases={usecasesView}
                vergaben={vergaben}
                rechnungen={rechnungen}
                zas={zas}
                partners={partners}
                oekoprofitCheckups={oekoprofitCheckups}
                mitarbeiterStamm={mitarbeiterStamm}
                pmDaten={pmDaten}
                onUpdatePm={updatePm}
                onSetTasks={handleSetTasks}
                spielstand={gamificationEnabled ? aufgabenSpielstand : null}
                onNavigate={(page) => navigateDirectFromMenu(page)}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                initialStatus={aufgabenStatusFilter}
                onStatusChange={setAufgabenStatusFilter}
              />
            )}
            {activePage === 'report' && (
              <ReportingPage
                rechnungen={rechnungen}
                vergaben={vergaben}
                usecases={usecasesView}
                tasks={tasks}
                fristen={fristen}
                quellen={aufgabenQuellen}
                heuteISO={heuteLokalISO()}
                onGremienbericht={openGremienbericht}
                onSachbericht={() => navigateDirectFromMenu('steuerung')}
              />
            )}
            {activePage === 'audit' && <AuditLogPage logs={logs} />}
            {activePage === 'settings' && (
              <SettingsPage
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                serverSyncStatus={serverSyncStatus}
                lastServerSync={lastServerSync}
                onSyncWithServer={handleSyncWithServer}
                onResetDatabase={handleResetDatabase}
                onLoadJSONSnapshot={onLoadJSONSnapshot}
                exportDatabaseSnapshot={exportDatabaseSnapshot}
                obsidian={obsidian}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Hinweise zu neu freigeschalteten Abzeichen (nur Projekt-Steuerung) */}
      {gamificationEnabled && (
        <AchievementToastStack items={achievementToasts} onDismiss={dismissAchievementToast} />
      )}

      {/* ── MODAL: GLOBAL SEARCH MODAL (Ctrl+K overlay) ── */}
      {/* z-[70]: über der Use-Case-Detailseite (Portal, z-50) und ihrem Bearbeiten-Modal (z-[60]).
          aria-modal, damit Esc nur die Suche schließt und nicht zugleich die Detailseite. */}
      <AnimatePresence>
      {searchOpen && (
        <OverlayBackdrop
          className="fixed inset-0 bg-[#041422]/60 backdrop-blur-xs flex items-center justify-center z-[70] p-4"
          onClick={() => setSearchOpen(false)}
        >
          <ModalPanel
            role="dialog"
            aria-modal="true"
            aria-label="Globale Suche"
            className="bg-white rounded-xl border border-zinc-200 shadow-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-zinc-200 flex items-center gap-3">
              <Search className="w-5 h-5 text-zinc-500" />
              <input
                type="text"
                autoFocus
                placeholder="Suchen... (Abrufnummer, Name, Kreditor, ZA)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs font-sans outline-none text-zinc-800"
              />
              <kbd className="px-2 py-0.5 rounded-md border border-zinc-200 bg-zinc-50 font-mono text-xs text-[#041422] font-semibold">
                ESC
              </kbd>
            </div>

            <div className="p-2 max-h-72 overflow-y-auto pr-1">
              {searchQuery.trim() === '' ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  Geben Sie ein Suchwort ein, um ERP-Sammlungen nachzuschlagen.
                </div>
              ) : results.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  Keine Übereinstimmungen gefunden.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {results.map((res, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setActivePage(res.page);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="flex justify-between items-center p-2.5 rounded-lg hover:bg-zs-signal-gelb/25 cursor-pointer text-xs transition border border-transparent hover:border-zinc-200"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-bold bg-[#041422]/10 px-2 py-0.5 rounded-md text-zs-blau-schwarz text-left">
                          {res.category}
                        </span>
                        <span className="text-zinc-700 font-medium truncate max-w-[280px]">{res.text}</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-500" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 border-t border-zinc-200 bg-zinc-50/50 flex justify-between text-xs text-zinc-500 tabular-nums">
              <span>Navigieren Sie per Mausklick</span>
              <span>Made in Düren &bull; WIN.DN</span>
            </div>
          </ModalPanel>
        </OverlayBackdrop>
      )}
      </AnimatePresence>
    </div>
  );
}
