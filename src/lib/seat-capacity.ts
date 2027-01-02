import type { SmartExtraSeatAssignment } from './smart-extra-seats';

/** Add rear chairs first, keeping every occupied chair and respecting region limits. */
export function smartChairExpansion(current: SmartExtraSeatAssignment, shortage: number) {
  let remaining = Math.max(0, shortage);
  const extra = { left: [...current.left], right: [...current.right], rear: [...current.rear] };
  for (const side of ['rear', 'left', 'right'] as const) {
    const added = Math.min(remaining, Math.max(0, 100 - extra[side].length));
    extra[side].push(...Array.from({ length: added }, () => ''));
    remaining -= added;
  }
  return { extra, added: Math.max(0, shortage) - remaining, remaining };
}

/** Match roster occurrences, not unique names or stale occupants from another class. */
export function seatHealth(names: string[], occupants: (string | null | undefined)[], capacity: number) {
  const remaining = new Map<string, number>();
  names.forEach(name => remaining.set(name, (remaining.get(name) ?? 0) + 1));
  let assigned = 0;
  occupants.forEach(name => {
    if (!name) return;
    const count = remaining.get(name) ?? 0;
    if (count > 0) { assigned++; remaining.set(name, count - 1); }
  });
  return { total: names.length, capacity, assigned, pending: names.length - assigned, shortage: Math.max(0, names.length - capacity) };
}

export function conferenceSlots(width: number, rows: number, companion: boolean): string[] {
  const slots = ['head-left', 'head-right'];
  for (const side of ['top', 'bottom']) {
    for (let i = 0; i < width; i++) slots.push(`main-${side}-${i}`);
    if (companion) for (let r = 0; r < rows; r++) {
      for (let i = 0; i < width; i++) slots.push(`companion-${side}-${r}-${i}`);
    }
  }
  return slots;
}

/** Add the fewest physical seats, never shrink or reopen closed seats. */
export function conferenceExpansion(width: number, rows: number, companion: boolean, names: number, closed: Set<string>) {
  let best: { width: number; rows: number; companion: boolean; added: number } | null = null;
  const before = conferenceSlots(width, rows, companion).length;
  for (let w = width; w <= 18; w++) {
    for (let r = companion ? rows : 0; r <= 4; r++) {
      const slots = conferenceSlots(w, Math.max(1, r), r > 0);
      if (slots.filter(slot => !closed.has(slot)).length < names) continue;
      const added = slots.length - before;
      if (!best || added < best.added || (added === best.added && w < best.width)) {
        best = { width: w, rows: Math.max(1, r), companion: r > 0, added };
      }
    }
  }
  return best;
}

export function classroomCapacity(rows: number, cols: number, closed: Set<string>, colOrder: number[], skipRows: boolean, skipCols: boolean) {
  let count = 0;
  for (let r = 0; r < rows; r++) {
    if (skipRows && r % 2 !== 0) continue;
    colOrder.forEach((c, index) => {
      if (c >= 0 && c < cols && !(skipCols && index % 2 !== 0) && !closed.has(`${r}-${c}`)) count++;
    });
  }
  return count;
}

/** New rows are appended; all existing coordinates and aisle definitions stay unchanged. */
export function classroomExpansion(rows: number, cols: number, names: number, closed: Set<string>, colOrder: number[], skipRows: boolean, skipCols: boolean) {
  const capacity = classroomCapacity(rows, cols, closed, colOrder, skipRows, skipCols);
  const deficit = Math.max(0, names - capacity);
  if (!deficit) return rows;
  const perRow = colOrder.filter((c, i) => c >= 0 && c < cols && !(skipCols && i % 2 !== 0)).length;
  if (!perRow) return rows;
  let next = rows;
  let available = capacity;
  // New rows may carry old out-of-bounds closed-seat keys; do not reopen them.
  while (available < names) {
    if (!skipRows || next % 2 === 0) {
      available += colOrder.filter((c, i) => c >= 0 && c < cols && !(skipCols && i % 2 !== 0) && !closed.has(`${next}-${c}`)).length;
    }
    next++;
  }
  return next;
}

/** Resize a name grid to the room without moving anyone; names outside the room simply become unseated. */
export function shapeSeats(grid: readonly (readonly (string | null | undefined)[])[], counts: readonly number[]): string[][] {
  return counts.map((count, r) => Array.from({ length: count }, (_, c) => grid[r]?.[c] || ''));
}

/** Seats still usable in a row/table grid, excluding closed seats and reserved tables. */
export function gridCapacity(counts: readonly number[], closed: ReadonlySet<string>, reserved: ReadonlySet<number> = new Set()) {
  return counts.reduce((sum, count, r) => {
    if (reserved.has(r)) return sum;
    let open = 0;
    for (let c = 0; c < count; c++) if (!closed.has(`${r}-${c}`)) open++;
    return sum + open;
  }, 0);
}

export const CONCERT_MAX_ROWS = 10;
export const CONCERT_MAX_BASE = 24;
export const concertRowSeats = (rows: number, base: number) => Array.from({ length: rows }, (_, r) => base + r * 2);

/** Fewest rows that seat everyone at this row width, capped at the hall limit. */
export function concertAutoRows(names: number, base: number, closed: ReadonlySet<string> = new Set()) {
  for (let rows = 2; rows < CONCERT_MAX_ROWS; rows++) {
    if (gridCapacity(concertRowSeats(rows, base), closed) >= names) return rows;
  }
  return CONCERT_MAX_ROWS;
}

/** Append rows at the back first; widen rows only once the hall is at its row limit. */
export function concertExpansion(rows: number, base: number, names: number, closed: ReadonlySet<string>) {
  const before = gridCapacity(concertRowSeats(rows, base), closed);
  for (let b = base; b <= CONCERT_MAX_BASE; b++) {
    for (let r = rows; r <= CONCERT_MAX_ROWS; r++) {
      const capacity = gridCapacity(concertRowSeats(r, b), closed);
      if (capacity >= names) return { rows: r, base: b, added: capacity - before };
    }
  }
  return null;
}

export const LAB_MAX_ROWS = 30;
export type LabSide = 'top' | 'bottom';

export function labCapacity(rows: number, seatsPerSide: number, sides: readonly LabSide[], closed: ReadonlySet<string>) {
  let open = 0;
  for (let r = 0; r < rows; r++) for (const side of sides) for (let c = 0; c < seatsPerSide; c++) {
    if (!closed.has(`${r}-${side}-${c}`)) open++;
  }
  return open;
}

/** Whole rows of long tables are appended; row positions already arranged stay put. */
export function labExpansion(rows: number, seatsPerSide: number, sides: readonly LabSide[], names: number, closed: ReadonlySet<string>) {
  const perRow = seatsPerSide * sides.length;
  const shortage = Math.max(0, names - labCapacity(rows, seatsPerSide, sides, closed));
  const extra = Math.ceil(shortage / perRow);
  return rows + extra > LAB_MAX_ROWS ? null : { rows: rows + extra, added: extra * perRow };
}

export const artRingSeats = (concentric: boolean, rings: number, inner: number, growth: number) =>
  Array.from({ length: rings }, (_, ring) => (concentric ? inner : inner + ring * growth));

/** Add outer rings first so existing easels stay put; enlarge rings only when five rings are not enough. */
export function artExpansion(concentric: boolean, rings: number, inner: number, growth: number, names: number) {
  const total = (r: number, i: number, g: number) => artRingSeats(concentric, r, i, g).reduce((a, b) => a + b, 0);
  const before = total(rings, inner, growth);
  let best: { rings: number; inner: number; growth: number; added: number; resized: boolean } | null = null;
  for (let i = inner; i <= 16; i++) {
    for (let g = growth; g <= (concentric ? growth : 8); g++) {
      for (let r = rings; r <= 5; r++) {
        const capacity = total(r, i, g);
        if (capacity < names) continue;
        const plan = { rings: r, inner: i, growth: g, added: capacity - before, resized: i !== inner || g !== growth };
        if (!best || Number(plan.resized) < Number(best.resized) || (plan.resized === best.resized && plan.added < best.added)) best = plan;
      }
    }
  }
  return best;
}

/** Repeat the last usable row, including its closed edges, so irregular halls keep their outline. */
export function customExpansion(rowCols: readonly number[], closed: ReadonlySet<string>, names: number, maxRows: number) {
  const openIn = (r: number) => gridCapacity([rowCols[r] ?? 0], new Set(
    Array.from({ length: rowCols[r] ?? 0 }, (_, c) => c).filter(c => closed.has(`${r}-${c}`)).map(c => `0-${c}`),
  ));
  let template = rowCols.length - 1;
  while (template >= 0 && openIn(template) === 0) template--;
  if (template < 0) return null;
  const perRow = openIn(template);
  const shortage = Math.max(0, names - gridCapacity(rowCols, closed));
  const extra = Math.ceil(shortage / perRow);
  if (rowCols.length + extra > maxRows) return null;
  const width = rowCols[template] ?? 0;
  const nextClosed = new Set(closed);
  for (let r = rowCols.length; r < rowCols.length + extra; r++) for (let c = 0; c < width; c++) {
    if (closed.has(`${template}-${c}`)) nextClosed.add(`${r}-${c}`);
    else nextClosed.delete(`${r}-${c}`);
  }
  return { rowCols: [...rowCols, ...Array.from({ length: extra }, () => width)], closed: nextClosed, template, added: extra * perRow };
}
