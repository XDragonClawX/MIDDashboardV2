/**
 * Kleine Helfer für erzeugte Dokumente: HTML maskieren, Word-kompatible
 * .doc-Datei herunterladen, HTML in neuem Fenster drucken (→ PDF).
 */

export const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const datumDE = (iso: string | null | undefined): string => {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}.${m}.${y}` : iso;
};

export const euroDE = (v: number, digits = 2): string =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    v || 0
  );

const DOC_STYLE = `
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #1a1a1a; line-height: 1.45; }
  h1 { font-size: 16pt; margin: 0 0 4pt; } h2 { font-size: 13pt; margin: 16pt 0 4pt; } h3 { font-size: 11.5pt; margin: 12pt 0 3pt; }
  p { margin: 0 0 6pt; } table { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; }
  th, td { border: 1px solid #b9b9b9; padding: 3pt 5pt; font-size: 10pt; vertical-align: top; }
  th { background: #eef2f2; text-align: left; } td.num, th.num { text-align: right; white-space: nowrap; }
  .muted { color: #555; font-size: 9.5pt; } .sig { margin-top: 36pt; } .sig td { border: none; border-top: 1px solid #333; padding-top: 3pt; width: 45%; }
`;

/** Vollständiges HTML-Dokument, das Word öffnet und das sich auch drucken lässt. */
export function wordHtml(titel: string, body: string): string {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(titel)}</title><style>${DOC_STYLE}</style></head>
<body>${body}</body></html>`;
}

/** Lädt ein HTML-Dokument als .doc herunter (Word öffnet es direkt). */
export function downloadWordDoc(dateiname: string, titel: string, body: string): void {
  const blob = new Blob(['﻿', wordHtml(titel, body)], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname.endsWith('.doc') ? dateiname : `${dateiname}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Öffnet das Dokument in einem neuen Fenster und startet den Druckdialog (Als PDF speichern). */
export function printDokument(titel: string, body: string): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open();
  win.document.write(wordHtml(titel, body).replace('</style>', '@page { size: A4; margin: 18mm; }</style>'));
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
  return true;
}
