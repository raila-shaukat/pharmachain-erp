import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ExportColumn {
  key: string;
  label: string;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function saveBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function csvCell(value: unknown): string {
  let text = cellText(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`; // block spreadsheet formula injection
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Download rows as a CSV file (opens in Excel). */
export function downloadCsv(filename: string, columns: ExportColumn[], rows: Array<Record<string, unknown>>): void {
  const lines = [
    columns.map((c) => csvCell(c.label)).join(','),
    ...rows.map((row) => columns.map((c) => csvCell(row[c.key])).join(',')),
  ];
  saveBlob(new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }), filename);
}

/** Download rows as a printable PDF table. */
export function downloadPdf(
  filename: string,
  title: string,
  columns: ExportColumn[],
  rows: Array<Record<string, unknown>>,
  subtitle?: string
): void {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(16);
  doc.setTextColor(6, 95, 70);
  doc.text(`PharmaChain - ${title}`, 40, 40);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(subtitle ? `${subtitle}  |  Generated ${new Date().toLocaleString()}` : `Generated ${new Date().toLocaleString()}`, 40, 56);
  autoTable(doc, {
    startY: 68,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => cellText(r[c.key]))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [5, 150, 105] },
    alternateRowStyles: { fillColor: [240, 253, 244] },
  });
  doc.save(filename);
}
