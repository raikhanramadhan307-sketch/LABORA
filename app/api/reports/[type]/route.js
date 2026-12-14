import PDFDocument from 'pdfkit';
import { getSession } from '@/lib/session';
import { getReport } from '@/lib/reports';
import { fmtDateTime } from '@/lib/format';

export async function GET(req, { params }) {
  const s = await getSession();
  if (!s) return new Response('Unauthorized', { status: 401 });
  if (!['LAB_STAFF', 'LAB_HEAD'].includes(s.role)) return new Response('Forbidden', { status: 403 });
  const rep = await getReport(params.type);
  if (!rep) return new Response('Not found', { status: 404 });

  const format = new URL(req.url).searchParams.get('format') === 'pdf' ? 'pdf' : 'csv';
  const stamp = fmtDateTime(new Date());
  const file = `laporan-${params.type}-${new Date().toISOString().slice(0, 10)}`;

  if (format === 'csv') {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [`${esc(rep.title)}`, `${esc('Diunduh: ' + stamp + ' oleh ' + s.nama)}`, rep.cols.map(([, h]) => esc(h)).join(',')];
    for (const r of rep.rows) lines.push(rep.cols.map(([k]) => esc(r[k])).join(','));
    return new Response('\uFEFF' + lines.join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}.csv"` } });
  }

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((r) => doc.on('end', r));
  doc.fontSize(16).font('Helvetica-Bold').text(`Labora — ${rep.title}`);
  doc.fontSize(9).font('Helvetica').fillColor('#555').text(`Diunduh: ${stamp} oleh ${s.nama}  |  [DATA UJI]`).moveDown(0.8);
  const w = (doc.page.width - 72) / rep.cols.length;
  const row = (vals, bold) => {
    if (doc.y > doc.page.height - 60) doc.addPage();
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#111');
    vals.forEach((v, i) => doc.text(String(v ?? ''), 36 + i * w, y, { width: w - 6, height: 24, ellipsis: true }));
    doc.y = y + 26;
    doc.moveTo(36, doc.y - 2).lineTo(doc.page.width - 36, doc.y - 2).strokeColor('#ddd').stroke();
  };
  row(rep.cols.map(([, h]) => h), true);
  rep.rows.forEach((r) => row(rep.cols.map(([k]) => r[k]), false));
  doc.end();
  await done;
  return new Response(Buffer.concat(chunks), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${file}.pdf"` } });
}
