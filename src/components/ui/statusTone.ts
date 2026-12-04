/** Farbton für Status-Pillen (siehe select.status-pill in index.css). */
export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

const TONES: Record<string, StatusTone> = {
  ENTWURF: 'neutral',
  IN_PRUEFUNG: 'warning',
  EINGEREICHT: 'info',
  ARCHIVIERT: 'success',
  geplant: 'neutral',
  reserviert: 'info',
  gebucht: 'info',
  'geprüft': 'warning',
  freigegeben: 'success',
};

export const statusTone = (status: string): StatusTone => TONES[status] ?? 'neutral';

/** Lesbare Bezeichnungen für die Workflow-Status (die gespeicherten Werte bleiben unverändert). */
export const WORKFLOW_STATUS_LABEL: Record<string, string> = {
  ENTWURF: 'Entwurf',
  IN_PRUEFUNG: 'In Prüfung',
  EINGEREICHT: 'Eingereicht',
  ARCHIVIERT: 'Archiviert',
};
