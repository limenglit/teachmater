import { zoneContains, zoneExtent, type SeatZone } from './seat-zones';

export interface ZonePrintCell { r: number; c: number; name: string | null; zoneName: string }
export interface ZonePrintPage {
  groupId: string;
  groupName: string;
  className: string;
  zoneNames: string[];
  rows: number[];
  columns: number[];
  cells: ZonePrintCell[];
  pageNumber: number;
  pageCount: number;
}
export interface ZonePrintOptions {
  zones: SeatZone[];
  seats: (string | null)[][];
  closed: ReadonlySet<string>;
  rows: number;
  cols: number;
  groupBy: 'zone' | 'class';
  scope: string;
  rowsPerPage: number;
}

/** Paginate physical rows/columns without renumbering, moving or inventing occupants. */
export function planZonePrint(o: ZonePrintOptions): ZonePrintPage[] {
  const limit = Number.isFinite(o.rowsPerPage) ? Math.max(1, Math.min(8, Math.floor(o.rowsPerPage))) : 6;
  const groups = new Map<string, SeatZone[]>();
  for (const z of o.zones) {
    const id = o.groupBy === 'zone' ? z.id : z.classId;
    if (o.scope && id !== o.scope) continue;
    groups.set(id, [...(groups.get(id) || []), z]);
  }
  const pages: ZonePrintPage[] = [];
  for (const [groupId, zones] of groups) {
    const first = zones[0];
    if (!first) continue;
    const cells: ZonePrintCell[] = [];
    const seen = new Set<string>();
    for (const zone of zones) {
      const ext = zoneExtent(zone);
      for (let r = Math.max(0, ext.rowStart); r <= Math.min(o.rows - 1, ext.rowEnd); r++) {
        for (let c = Math.max(0, ext.colStart); c <= Math.min(o.cols - 1, ext.colEnd); c++) {
          const key = `${r}-${c}`;
          if (!zoneContains(zone, r, c) || o.closed.has(key) || seen.has(key)) continue;
          seen.add(key);
          cells.push({ r, c, name: o.seats[r]?.[c] ?? null, zoneName: zone.name });
        }
      }
    }
    if (!cells.length) continue;
    const rowMin = Math.min(...cells.map(c => c.r));
    const rowMax = Math.max(...cells.map(c => c.r));
    const colMin = Math.min(...cells.map(c => c.c));
    const colMax = Math.max(...cells.map(c => c.c));
    const allRows = Array.from({ length: rowMax - rowMin + 1 }, (_, i) => rowMin + i);
    const allCols = Array.from({ length: colMax - colMin + 1 }, (_, i) => colMin + i);
    const groupPages: ZonePrintPage[] = [];
    for (let ri = 0; ri < allRows.length; ri += limit) {
      const rows = allRows.slice(ri, ri + limit);
      // Wide zones split at whole seat boundaries, keeping readable A4 names.
      for (let ci = 0; ci < allCols.length; ci += 10) {
        const columns = allCols.slice(ci, ci + 10);
        const chunk = cells.filter(c => rows.includes(c.r) && columns.includes(c.c));
        if (!chunk.length) continue;
        groupPages.push({ groupId, groupName: o.groupBy === 'zone' ? first.name : first.className,
          className: first.className, zoneNames: zones.map(z => z.name), rows, columns, cells: chunk,
          pageNumber: groupPages.length + 1, pageCount: 0 });
      }
    }
    groupPages.forEach(p => { p.pageCount = groupPages.length; });
    pages.push(...groupPages);
  }
  return pages;
}