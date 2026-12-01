import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { drawTextBlock, get2d } from './canvas-text';
import type { ZonePrintPage } from './seat-zone-print';
import type { SeatIndexEntry } from './seat-index';

interface RenderOptions {
  title: string;
  cols: number;
  doorOnRight: boolean;
  entries: SeatIndexEntry[];
  printStudentNumber: boolean;
}
const safeFile = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 120) || '分区座位表';

/** Fixed landscape A4; text is measured and painted by the same canvas font. */
export function renderZonePrintPage(page: ZonePrintPage, o: RenderOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1123 * 2; canvas.height = 794 * 2;
  const ctx = get2d(canvas);
  if (!ctx) throw new Error('此浏览器暂不支持座位表绘制，请更换浏览器后重试');
  ctx.scale(2, 2);
  const styles = getComputedStyle(document.documentElement);
  const paper = styles.getPropertyValue('--seat-print-paper').trim();
  const ink = styles.getPropertyValue('--seat-print-ink').trim();
  const muted = styles.getPropertyValue('--seat-print-muted').trim();
  const rule = styles.getPropertyValue('--seat-print-rule').trim();
  ctx.fillStyle = paper; ctx.fillRect(0, 0, 1123, 794);
  const text = (s: string, x: number, y: number, w: number, h: number, size = 16, weight = 400, color = ink) =>
    drawTextBlock(ctx, s, { x, y, w, h }, { size, weight, color, spacing: 0, lineHeight: 1.25, minSize: 6 });
  text(o.title, 40, 22, 1043, 50, 28, 700);
  const zoneLabel = page.zoneNames.join('、');
  text(`${page.className} · ${zoneLabel}`, 40, 78, 1043, 40, 22, 700);
  const displayed = page.columns.map(c => o.doorOnRight ? o.cols - c : c + 1);
  const occupied = page.cells.filter(c => c.name).length;
  text(`第${(page.rows[0] ?? 0) + 1}–${(page.rows.at(-1) ?? 0) + 1}排 · 第${Math.min(...displayed)}–${Math.max(...displayed)}列 · 本页${occupied}人 · 第${page.pageNumber}/${page.pageCount}页`, 40, 122, 1043, 28, 15, 400, muted);
  text(`讲台 / 会场前方 ↑ · 前门侧：${o.doorOnRight ? '右侧' : '左侧'}（第1列）`, 100, 158, 973, 28, 16, 700);
  const top = 228; const left = 108; const width = 965;
  const cw = width / page.columns.length; const rh = Math.min(78, 478 / page.rows.length);
  page.columns.forEach((c, ci) => text(`第${o.doorOnRight ? o.cols - c : c + 1}列`, left + ci * cw + 5, 194, cw - 10, 26, 14, 700));
  const cellMap = new Map(page.cells.map(c => [`${c.r}-${c.c}`, c]));
  const labels = new Map(o.entries.map(e => [`${e.row - 1}-${o.doorOnRight ? o.cols - e.col : e.col - 1}`, e]));
  page.rows.forEach((r, ri) => {
    const y = top + ri * rh;
    text(`第${r + 1}排`, 28, y + (rh - 28) / 2, 72, 28, 15, 700);
    page.columns.forEach((c, ci) => {
      const cell = cellMap.get(`${r}-${c}`); if (!cell) return;
      const x = left + ci * cw;
      const entry = labels.get(`${r}-${c}`);
      const hasNumber = o.printStudentNumber && !!entry?.studentNumber;
      const hasZone = page.zoneNames.length > 1;
      text(cell.name || '空座', x + 7, y + 4, cw - 14, rh - 24 - (hasNumber ? 14 : 0) - (hasZone ? 12 : 0), 18, cell.name ? 700 : 400, cell.name ? ink : muted);
      let yy = y + rh - 22 - (hasNumber ? 14 : 0) - (hasZone ? 12 : 0);
      if (hasNumber) { text(entry?.studentNumber || '', x + 7, yy, cw - 14, 14, 11, 400, muted); yy += 14; }
      if (hasZone) { text(cell.zoneName, x + 7, yy, cw - 14, 12, 11, 400, muted); yy += 12; }
      text(entry?.label || `第${r + 1}行第${o.doorOnRight ? o.cols - c : c + 1}列`, x + 7, yy, cw - 14, 18, 11, 400, muted);
      ctx.strokeStyle = rule; ctx.lineWidth = 0.8; ctx.strokeRect(x + 2, y + 2, cw - 4, rh - 4);
    });
  });
  text('座位号沿用全场编号 · 空白格不属于本页区域或已关闭', 40, 726, 1043, 22, 12, 400, muted);
  text('教创搭子出品 · TeacherMate', 40, 756, 1043, 18, 11, 400, muted);
  return canvas;
}

function buildPDF(pages: ZonePrintPage[], o: RenderOptions) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pages.forEach((page, i) => {
    if (i) pdf.addPage('a4', 'landscape');
    const canvas = renderZonePrintPage(page, o);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 297, 210);
    canvas.width = 0; canvas.height = 0;
  });
  return pdf;
}

export async function exportZonePDFs(pages: ZonePrintPage[], o: RenderOptions, separate: boolean) {
  if (!pages.length) throw new Error('所选区域没有可打印座位');
  if (document.fonts?.ready) await document.fonts.ready;
  if (!separate) { buildPDF(pages, o).save(`${safeFile(o.title)}-分区入场座位表.pdf`); return; }
  const zip = new JSZip();
  const ids = [...new Set(pages.map(p => p.groupId))];
  for (const [i, id] of ids.entries()) {
    const group = pages.filter(p => p.groupId === id); const first = group[0]; if (!first) continue;
    zip.file(`${i + 1}-${safeFile(`${first.groupName}-${first.className}`)}.pdf`, buildPDF(group, o).output('arraybuffer'));
    // Yield between independent charts, avoiding a long blocked main thread.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  const url = URL.createObjectURL(await zip.generateAsync({ type: 'blob' }));
  const link = document.createElement('a'); link.href = url; link.download = `${safeFile(o.title)}-独立座位表.zip`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}