import type { SeatIndexEntry } from './seat-index';

export const SMART_EXTRA_SEAT_SIDES = ['left', 'right', 'rear'] as const;
export type SmartExtraSeatSide = (typeof SMART_EXTRA_SEAT_SIDES)[number];
export type SmartExtraSeatAssignment = Record<SmartExtraSeatSide, string[]>;
export interface SmartExtraSeatGrid { rows: number; cols: number }
export type SmartExtraSeatGrids = Record<SmartExtraSeatSide, SmartExtraSeatGrid>;

/** Infer old single strips; expand rows when automatic overflow adds chairs. */
export function normalizeSmartExtraSeatGrids(value: unknown, extra: SmartExtraSeatAssignment): SmartExtraSeatGrids {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(SMART_EXTRA_SEAT_SIDES.map(side => {
    const raw = source[side] as Partial<SmartExtraSeatGrid> | undefined;
    const count = extra[side].length;
    const clean = (n: unknown, fallback: number) => typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.floor(n))) : fallback;
    const cols = clean(raw?.cols, side === 'rear' ? count : 1);
    const rows = clean(raw?.rows, side === 'rear' ? 1 : count);
    return [side, { cols: count ? Math.max(1, cols) : cols, rows: count ? Math.max(rows, Math.ceil(count / Math.max(1, cols))) : rows }];
  })) as SmartExtraSeatGrids;
}

export const EMPTY_SMART_EXTRA_SEATS: SmartExtraSeatAssignment = { left: [], right: [], rear: [] };

const cleanName = (value: unknown) => (typeof value === 'string' ? value : '');

/** Old snapshots have no extraSeats field; malformed cloud data degrades to empty wings. */
export function normalizeSmartExtraSeats(value: unknown): SmartExtraSeatAssignment {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const assignment = source.assignment && typeof source.assignment === 'object'
    ? source.assignment as Record<string, unknown>
    : source;
  return {
    left: Array.isArray(assignment.left) ? assignment.left.map(cleanName) : [],
    right: Array.isArray(assignment.right) ? assignment.right.map(cleanName) : [],
    rear: Array.isArray(assignment.rear) ? assignment.rear.map(cleanName) : [],
  };
}

export const smartExtraSeatKey = (side: SmartExtraSeatSide, index: number) => `extra-${side}-${index}`;
export const smartExtraSeatLabel = (side: SmartExtraSeatSide, index: number) =>
  `独立椅${side === 'left' ? '左' : side === 'right' ? '右' : '后'}${index + 1}号`;

export function resizeSmartExtraSeats(
  current: SmartExtraSeatAssignment,
  side: SmartExtraSeatSide,
  rawCount: number,
): SmartExtraSeatAssignment {
  const count = Math.max(0, Math.min(100, Math.floor(Number.isFinite(rawCount) ? rawCount : 0)));
  return {
    ...current,
    [side]: Array.from({ length: count }, (_, index) => current[side][index] ?? ''),
  };
}

export function resizeSmartExtraSeatGrid(current: SmartExtraSeatAssignment, side: SmartExtraSeatSide, grid: SmartExtraSeatGrid): SmartExtraSeatAssignment {
  const count = grid.rows * grid.cols;
  if (count > 100) throw new Error('每个区域最多支持 100 个独立椅');
  if (current[side].slice(count).some(name => name.trim())) throw new Error('缩小行列会移除已入座学生，请先移动这些学生');
  return resizeSmartExtraSeats(current, side, count);
}

export function smartExtraSeatCapacity(extra: SmartExtraSeatAssignment, closedSeats: Iterable<string>): number {
  const closed = new Set(closedSeats);
  return SMART_EXTRA_SEAT_SIDES.reduce((sum, side) =>
    sum + extra[side].reduce((open, _name, index) => open + (closed.has(smartExtraSeatKey(side, index)) ? 0 : 1), 0), 0);
}

/** Preserve roster duplicates by consuming one occurrence for each occupied table seat. */
export function remainingNamesAfterTables(names: string[], tables: string[][]): string[] {
  const remaining = [...names];
  for (const table of tables) {
    for (const raw of table) {
      const name = raw.trim();
      if (!name) continue;
      const index = remaining.indexOf(name);
      if (index >= 0) remaining.splice(index, 1);
    }
  }
  return remaining;
}

/** Fill existing extra chairs only, in left → right → rear order. */
export function fillSmartExtraSeats(
  current: SmartExtraSeatAssignment,
  names: string[],
  closedSeats: Iterable<string>,
): SmartExtraSeatAssignment {
  const closed = new Set(closedSeats);
  const next = normalizeSmartExtraSeats(current);
  let cursor = 0;
  for (const side of SMART_EXTRA_SEAT_SIDES) {
    next[side] = next[side].map((occupant, index) => {
      if (occupant.trim() || closed.has(smartExtraSeatKey(side, index)) || cursor >= names.length) return occupant;
      return names[cursor++] ?? '';
    });
  }
  return next;
}

/** Add just enough chairs for people who fit neither tables nor existing extra chairs. */
export function ensureSmartExtraCapacity(
  current: SmartExtraSeatAssignment,
  missingCount: number,
): { extra: SmartExtraSeatAssignment; added: number } {
  let next = normalizeSmartExtraSeats(current);
  const added = Math.max(0, Math.floor(missingCount));
  for (let index = 0; index < added; index++) {
    const side = SMART_EXTRA_SEAT_SIDES[index % SMART_EXTRA_SEAT_SIDES.length] ?? 'rear';
    next = resizeSmartExtraSeats(next, side, next[side].length + 1);
  }
  return { extra: next, added };
}

export function buildSmartExtraSeatIndex(
  extra: SmartExtraSeatAssignment,
  closedSeats: Iterable<string>,
  numberByName?: Map<string, string | undefined>,
): SeatIndexEntry[] {
  const closed = new Set(closedSeats);
  const out: SeatIndexEntry[] = [];
  SMART_EXTRA_SEAT_SIDES.forEach((side, sideIndex) => {
    extra[side].forEach((raw, index) => {
      const name = raw.trim();
      if (!name || closed.has(smartExtraSeatKey(side, index))) return;
      const studentNumber = numberByName?.get(name);
      out.push({
        name,
        ...(studentNumber ? { studentNumber } : {}),
        row: sideIndex + 1,
        col: index + 1,
        label: smartExtraSeatLabel(side, index),
      });
    });
  });
  return out;
}

export interface SmartExtraSeatPoint { x: number; y: number }

/** Fractional room coordinates, keyed by stable chair identity, not occupant. */
export type SmartExtraSeatPositions = Record<string, SmartExtraSeatPoint>;

export function normalizeSmartExtraSeatPositions(value: unknown): SmartExtraSeatPositions {
  if (!value || typeof value !== 'object') return {};
  const out: SmartExtraSeatPositions = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!/^extra-(left|right|rear)-\d+$/.test(key) || !raw || typeof raw !== 'object') continue;
    const point = raw as SmartExtraSeatPoint;
    if (Number.isFinite(point.x) && Number.isFinite(point.y)) {
      out[key] = { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) };
    }
  }
  return out;
}

export function moveSmartExtraSeat(point: SmartExtraSeatPoint, width: number, height: number): SmartExtraSeatPoint {
  return {
    x: Math.max(28, Math.min(width - 28, point.x)) / width,
    y: Math.max(38, Math.min(height - 28, point.y)) / height,
  };
}

/** Editor coordinates. Door/window badges keep a 70px clear radius around their centres. */
export function layoutSmartExtraSeats(
  side: SmartExtraSeatSide,
  count: number,
  roomWidth: number,
  roomHeight: number,
  refs: { frontDoor: 'top' | 'bottom' | 'left' | 'right'; backDoor: 'top' | 'bottom' | 'left' | 'right'; windowPos: 'left' | 'right' },
  tableBounds?: { left: number; right: number },
  grid?: SmartExtraSeatGrid,
): SmartExtraSeatPoint[] {
  if (grid && count > 0) {
    const cols = Math.max(1, grid.cols);
    const rows = Math.max(grid.rows, Math.ceil(count / cols));
    const xs: number[] = [];
    const ys: number[] = [];
    if (side === 'rear') {
      let x = (roomWidth - (cols - 1) * 54) / 2;
      for (let col = 0; col < cols; col++, x += 54) {
        if (refs.frontDoor === 'bottom' || refs.backDoor === 'bottom') {
          while (Math.abs(x - roomWidth / 2) < 78) x += 54;
        }
        xs.push(x);
      }
      for (let row = 0; row < rows; row++) ys.push(roomHeight - 58 - (rows - 1 - row) * 46);
    } else {
      const inner = side === 'left' ? (tableBounds?.left ?? 108) - 54 : (tableBounds?.right ?? roomWidth - 108) + 54;
      for (let col = 0; col < cols; col++) xs.push(side === 'left' ? inner - (cols - 1 - col) * 54 : inner + col * 54);
      const blocked: number[] = [];
      if (refs.frontDoor === side) blocked.push(roomHeight / 2 - 48);
      if (refs.backDoor === side) blocked.push(roomHeight / 2 + 48);
      if (refs.windowPos === side) blocked.push(roomHeight / 2 - 16);
      let y = 142;
      for (let row = 0; row < rows; row++, y += 46) {
        while (blocked.some(center => Math.abs(y - center) < 70)) y += 46;
        ys.push(y);
      }
    }
    return Array.from({ length: count }, (_, index) => ({ x: xs[index % cols]!, y: ys[Math.floor(index / cols)]! }));
  }
  const points: SmartExtraSeatPoint[] = [];
  const blockedCentres: number[] = [];
  if (side === 'rear') {
    if (refs.frontDoor === 'bottom') blockedCentres.push(roomWidth / 2);
    if (refs.backDoor === 'bottom') blockedCentres.push(roomWidth / 2);
    const gap = 54;
    let x = (roomWidth - Math.max(0, count - 1) * gap) / 2;
    for (let index = 0; index < count; index++) {
      while (blockedCentres.some(center => Math.abs(x - center) < 78)) x += gap;
      points.push({ x, y: roomHeight - 58 });
      x += gap;
    }
    return points;
  }

  if (refs.frontDoor === side) blockedCentres.push(roomHeight / 2 - 48);
  if (refs.backDoor === side) blockedCentres.push(roomHeight / 2 + 48);
  if (refs.windowPos === side) blockedCentres.push(roomHeight / 2 - 16);
  let y = 142;
  for (let index = 0; index < count; index++) {
    while (blockedCentres.some(center => Math.abs(y - center) < 70)) y += 46;
    const x = side === 'left'
      ? Math.max(54, (tableBounds?.left ?? 108) - 54)
      : Math.min(roomWidth - 54, (tableBounds?.right ?? roomWidth - 108) + 54);
    points.push({ x, y });
    y += 46;
  }
  return points;
}

export function findSmartExtraSeat(
  value: unknown,
  studentName: string,
): { side: SmartExtraSeatSide; index: number } | null {
  const extra = normalizeSmartExtraSeats(value);
  const normalize = (name: string) => name.replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();
  const target = normalize(studentName);
  for (const side of SMART_EXTRA_SEAT_SIDES) {
    const index = extra[side].findIndex(name => normalize(name) === target);
    if (index >= 0) return { side, index };
  }
  return null;
}
