import type { Student } from '@/hooks/useStudentStore';
import type { SeatIndexEntry } from './seat-index';

export type ZoneOrder = 'horizontal' | 'horizontalS' | 'verticalS' | 'studentNo' | 'pinyin' | 'stroke';
export interface SeatZone {
  id: string;
  name: string;
  /** Physical zero-based grid coordinates, not door-side display numbering. */
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
  classId: string;
  className: string;
  order: ZoneOrder;
  /** Captured on binding; history never depends on the current class library. */
  students: Student[];
  /** Ctrl/⌘-click adjustments: physical "r-c" keys added outside / removed inside the rectangle. */
  added?: string[];
  removed?: string[];
}
const parseKey = (k: string) => { const [r, c] = k.split('-').map(Number); return { r: r ?? NaN, c: c ?? NaN }; };
export const zoneContains = (zone: SeatZone, r: number, c: number) => {
  const key = `${r}-${c}`;
  if (zone.removed?.includes(key)) return false;
  if (zone.added?.includes(key)) return true;
  return r >= zone.rowStart && r <= zone.rowEnd && c >= zone.colStart && c <= zone.colEnd;
};
/** Bounding box of the rectangle plus every added seat. */
export function zoneExtent(zone: SeatZone) {
  const extra = (zone.added || []).map(parseKey).filter(p => Number.isInteger(p.r) && Number.isInteger(p.c));
  return {
    rowStart: Math.min(zone.rowStart, ...extra.map(p => p.r)), rowEnd: Math.max(zone.rowEnd, ...extra.map(p => p.r)),
    colStart: Math.min(zone.colStart, ...extra.map(p => p.c)), colEnd: Math.max(zone.colEnd, ...extra.map(p => p.c)),
  };
}
export const zoneAt = (zones: SeatZone[], r: number, c: number) => zones.find(z => zoneContains(z, r, c));

export function zoneCells(zone: SeatZone, closed: ReadonlySet<string>, doorOnRight = false): { r: number; c: number }[] {
  if (![zone.rowStart, zone.rowEnd, zone.colStart, zone.colEnd].every(Number.isInteger) || zone.rowEnd < zone.rowStart || zone.colEnd < zone.colStart) return [];
  const ext = zoneExtent(zone);
  const ok = (r: number, c: number) => !closed.has(`${r}-${c}`) && zoneContains(zone, r, c);
  const columns = Array.from({ length: Math.max(0, ext.colEnd - ext.colStart + 1) }, (_, i) => ext.colStart + i);
  if (doorOnRight) columns.reverse();
  const cells: { r: number; c: number }[] = [];
  if (zone.order === 'verticalS') {
    columns.forEach((c, i) => {
      const rr = Array.from({ length: ext.rowEnd - ext.rowStart + 1 }, (_, j) => ext.rowStart + j);
      if (i % 2) rr.reverse();
      rr.forEach(r => { if (ok(r, c)) cells.push({ r, c }); });
    });
  } else {
    for (let r = ext.rowStart; r <= ext.rowEnd; r++) {
      const cc = zone.order === 'horizontalS' && (r - ext.rowStart) % 2 ? [...columns].reverse() : columns;
      cc.forEach(c => { if (ok(r, c)) cells.push({ r, c }); });
    }
  }
  return cells;
}

export function validateZones(zones: SeatZone[], rows: number, cols: number, closed: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const used = new Set<string>();
  const classes = new Set<string>();
  for (const z of zones) {
    if (!z.name.trim()) errors.push('区域名称不能为空');
    if (![z.rowStart, z.rowEnd, z.colStart, z.colEnd].every(Number.isInteger) || z.rowStart < 0 || z.colStart < 0 || z.rowEnd >= rows || z.colEnd >= cols || z.rowEnd < z.rowStart || z.colEnd < z.colStart) {
      errors.push(`${z.name}超出会场范围或起止位置错误`); continue;
    }
    const ext = zoneExtent(z);
    if (ext.rowStart < 0 || ext.colStart < 0 || ext.rowEnd >= rows || ext.colEnd >= cols) { errors.push(`${z.name}增选的座位超出会场范围`); continue; }
    for (let r = ext.rowStart; r <= ext.rowEnd; r++) for (let c = ext.colStart; c <= ext.colEnd; c++) {
      if (!zoneContains(z, r, c)) continue;
      const key = `${r}-${c}`;
      if (used.has(key)) errors.push(`${z.name}与其他区域重叠`);
      used.add(key);
    }
    if (!z.classId || !z.students.length) errors.push(`${z.name}尚未绑定有效班级名单`);
    if (classes.has(z.classId)) errors.push(`${z.className}重复绑定，请合并为一个区域`);
    classes.add(z.classId);
    const capacity = zoneCells(z, closed).length;
    if (z.students.length > capacity) errors.push(`${z.name}：${z.students.length}人，只有${capacity}个可用座位，缺${z.students.length - capacity}座`);
  }
  return [...new Set(errors)];
}

/** Validate the complete plan first; never partially place or spill into another zone. */
export function arrangeSeatZones(opts: { zones: SeatZone[]; rows: number; cols: number; seats: (string | null)[][]; closed: ReadonlySet<string>; locked: ReadonlySet<string>; doorOnRight: boolean }): { seats: (string | null)[][]; errors: string[] } {
  const { zones, rows, cols, closed, locked, doorOnRight } = opts;
  const errors = validateZones(zones, rows, cols, closed);
  if (opts.seats.some((row, r) => row.some((name, c) => name && (r >= rows || c >= cols)))) errors.push('缩小会场后仍有人员在范围外，请先恢复行列数或调整这些座位');
  if (!zones.length) errors.push('请先添加区域');
  const names = zones.flatMap(z => z.students.map(s => s.name.trim()));
  if (new Set(names).size !== names.length) errors.push('绑定名单存在重名，请先用学院或学号区分姓名');
  const nameSet = new Set(names);
  for (const key of locked) {
    const [r, c] = key.split('-').map(Number);
    if (r === undefined || c === undefined) continue;
    const name = opts.seats[r]?.[c];
    const zone = zoneAt(zones, r, c);
    if (name && ((zone && !zone.students.some(s => s.name === name)) || (nameSet.has(name) && !zone))) errors.push('已锁定学生与绑定区域冲突，请先解锁或调整区域');
  }
  if (errors.length) return { seats: opts.seats, errors: [...new Set(errors)] };
  const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => opts.seats[r]?.[c] ?? null));
  grid.forEach((row, r) => row.forEach((name, c) => {
    if (!locked.has(`${r}-${c}`) && (zoneAt(zones, r, c) || (name && nameSet.has(name)))) row[c] = null;
  }));
  for (const zone of zones) {
    const fixedNames = new Set(zoneCells(zone, closed).filter(({ r, c }) => locked.has(`${r}-${c}`)).map(({ r, c }) => grid[r]?.[c]).filter(Boolean));
    let members = zone.students.filter(s => !fixedNames.has(s.name));
    if (zone.order === 'studentNo') {
      const compare = new Intl.Collator('zh-CN', { numeric: true });
      members = [...members].sort((a, b) => Number(!a.studentNumber) - Number(!b.studentNumber) || compare.compare(a.studentNumber || '', b.studentNumber || '') || compare.compare(a.name, b.name));
    } else if (zone.order === 'pinyin' || zone.order === 'stroke') {
      const compare = new Intl.Collator(zone.order === 'stroke' ? 'zh-Hans-CN-u-co-stroke' : 'zh-Hans-CN-u-co-pinyin');
      members = [...members].sort((a, b) => compare.compare(a.name, b.name));
    }
    const cells = zoneCells(zone, closed, doorOnRight).filter(({ r, c }) => !locked.has(`${r}-${c}`));
    if (cells.length < members.length) return { seats: opts.seats, errors: [`${zone.name}锁位后容量不足`] };
    members.forEach((s, i) => { const cell = cells[i]; const row = cell && grid[cell.r]; if (cell && row) row[cell.c] = s.name; });
  }
  return { seats: grid, errors: [] };
}

export function withSeatIndexZones(entries: SeatIndexEntry[], zones: SeatZone[], doorOnRight: boolean, cols: number): SeatIndexEntry[] {
  return entries.map(e => {
    const zone = zoneAt(zones, e.row - 1, doorOnRight ? cols - e.col : e.col - 1);
    return zone ? { ...e, label: `${zone.name} · ${e.label || `第${e.row}行第${e.col}列`}` } : e;
  });
}
/**
 * "自动补足": seat keys to add so the zone reaches `needed` open seats, taking the free open
 * seats (not closed, not in another zone) nearest to the zone's current seats; ties go front row first.
 */
export function autoFillZone(zone: SeatZone, others: SeatZone[], needed: number, rows: number, cols: number, closed: ReadonlySet<string>): string[] {
  const own = zoneCells(zone, closed);
  const missing = needed - own.length;
  if (missing <= 0) return [];
  const base = own.length ? own : [{ r: zone.rowStart, c: zone.colStart }];
  const candidates: { key: string; d: number; r: number; c: number }[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const key = `${r}-${c}`;
    if (closed.has(key) || zoneContains(zone, r, c) || others.some(o => o.id !== zone.id && zoneContains(o, r, c))) continue;
    const d = Math.min(...base.map(p => Math.abs(p.r - r) + Math.abs(p.c - c)));
    candidates.push({ key, d, r, c });
  }
  candidates.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
  return candidates.slice(0, missing).map(x => x.key);
}
