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
