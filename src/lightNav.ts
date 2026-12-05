import {
  LayoutDashboard,
  CalendarClock,
  CheckSquare,
  ChartGantt,
  FileText,
  Award,
  BookOpen,
  Sprout,
  Database,
  Rocket,
  FileBarChart,
  ShieldCheck,
  Settings,
} from 'lucide-react';

/** Navigation der Light-Version: Projektmanagement ohne Finanzcontrolling. */
export const LIGHT_NAV: { titel: string; items: { key: string; label: string; icon: typeof LayoutDashboard }[] }[] = [
  {
    titel: 'Projektmanagement',
    items: [
      { key: 'cockpit', label: 'Projektcockpit', icon: LayoutDashboard },
      { key: 'aufgaben', label: 'Aufgaben & To-Dos', icon: CheckSquare },
      { key: 'fristen', label: 'Fristen & Termine', icon: CalendarClock },
      { key: 'steuerung', label: 'Projektsteuerung', icon: ChartGantt },
      { key: 'rechnungen', label: 'Rechnungsablage', icon: FileText },
    ],
  },
  {
    titel: 'Ecosystem & Netzwerk',
    items: [
      { key: 'vergaben', label: 'Vergabevorgänge', icon: Award },
      { key: 'usecase', label: 'Use-Case Management', icon: BookOpen },
      { key: 'wirkung', label: 'Wirkung & Transformation', icon: Sprout },
      { key: 'partner', label: 'Partner Datenbank', icon: Database },
      { key: 'netzwerk', label: 'Startups & Netzwerk', icon: Rocket },
    ],
  },
  {
    titel: 'Berichte & Audit',
    items: [
      { key: 'report', label: 'Berichte & Exporte', icon: FileBarChart },
      { key: 'audit', label: 'Revisions-Änderungslog', icon: ShieldCheck },
      { key: 'settings', label: 'Systemeinstellungen', icon: Settings },
    ],
  },
];
