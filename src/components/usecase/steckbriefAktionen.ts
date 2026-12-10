import type { UseCase } from '../../types';
import { formatUseCaseSteckbriefMarkdown, formatUseCaseSteckbriefPlainText } from '../../utils';

/** Lädt einen Markdown-Text als Datei herunter. */
export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Kopiert den 6-Felder-Steckbrief als Klartext in die Zwischenablage. */
export function kopiereSteckbrief(uc: UseCase): Promise<void> {
  if (!navigator.clipboard) return Promise.reject(new Error('Zwischenablage nicht verfügbar'));
  return navigator.clipboard.writeText(formatUseCaseSteckbriefPlainText(uc));
}

/** Lädt den 6-Felder-Steckbrief als Markdown-Datei herunter. */
export function exportiereSteckbriefMarkdown(uc: UseCase) {
  const slug = uc.titel.toLowerCase().replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  downloadMarkdownFile(`Steckbrief_${slug || uc.id}.md`, formatUseCaseSteckbriefMarkdown(uc));
}
