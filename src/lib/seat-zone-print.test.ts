import { describe, expect, it } from 'vitest';
import { planZonePrint, type ZonePrintOptions } from './seat-zone-print';
import type { SeatZone } from './seat-zones';

const zone = (id: string, r0: number, r1: number, c0: number, c1: number): SeatZone => ({
  id, name: `${id}区`, classId: id, className: `${id}班`, rowStart: r0, rowEnd: r1,
  colStart: c0, colEnd: c1, order: 'horizontal', students: [],
});
const options = (): ZonePrintOptions => ({ zones: [zone('A', 0, 6, 0, 1), zone('B', 0, 6, 2, 3)],
  seats: Array.from({ length: 7 }, (_, r) => Array.from({ length: 4 }, (_, c) => `人${r}-${c}`)),
  closed: new Set(), rows: 7, cols: 4, groupBy: 'zone', scope: '', rowsPerPage: 3 });

describe('zone entrance print pagination', () => {
  it('starts each independent area on a new page and splits 7 rows as 3/3/1', () => {
    const pages = planZonePrint(options());
    expect(pages.map(p => [p.groupId, p.rows, p.pageNumber, p.pageCount])).toEqual([
      ['A', [0, 1, 2], 1, 3], ['A', [3, 4, 5], 2, 3], ['A', [6], 3, 3],
      ['B', [0, 1, 2], 1, 3], ['B', [3, 4, 5], 2, 3], ['B', [6], 3, 3],
    ]);
    expect(pages.filter(p => p.groupId === 'A').flatMap(p => p.cells).every(c => c.c < 2)).toBe(true);
    expect(pages.flatMap(p => p.cells)).toHaveLength(28);
  });
  it('groups by class and allows printing only one class', () => {
    const o = options(); o.groupBy = 'class'; o.scope = 'B';
    expect(planZonePrint(o).map(p => p.className)).toEqual(['B班', 'B班', 'B班']);
  });
  it('honours Ctrl-added/removed seats, closed seats and original coordinates', () => {
    const o = options(); o.scope = 'A';
    const z = o.zones[0]; if (!z) throw new Error('missing fixture');
    z.added = ['6-3']; z.removed = ['0-0']; o.closed = new Set(['1-1']);
    const cells = planZonePrint(o).flatMap(p => p.cells);
    expect(cells.find(c => c.r === 6 && c.c === 3)?.name).toBe('人6-3');
    expect(cells.some(c => c.r === 0 && c.c === 0)).toBe(false);
    expect(cells.some(c => c.r === 1 && c.c === 1)).toBe(false);
    expect(cells).toHaveLength(13);
  });
  it('splits wide charts only between columns and never duplicates people', () => {
    const o = options(); o.cols = 23; o.rows = 1; o.zones = [zone('C', 0, 0, 0, 22)];
    o.seats = [Array.from({ length: 23 }, (_, c) => `学生${c}`)];
    const pages = planZonePrint(o);
    expect(pages.map(p => p.columns.length)).toEqual([10, 10, 3]);
    expect(pages.flatMap(p => p.cells).map(c => c.c)).toEqual(Array.from({ length: 23 }, (_, c) => c));
  });
  it('combines zones of one class without mixing other classes', () => {
    const o = options(); const second = o.zones[1]; if (!second) throw new Error('fixture');
    second.classId = 'A'; second.className = 'A班'; o.groupBy = 'class';
    const pages = planZonePrint(o);
    expect(pages).toHaveLength(3);
    expect(pages[0]?.zoneNames).toEqual(['A区', 'B区']);
    expect(pages.flatMap(p => p.cells)).toHaveLength(28);
  });
  it('exports actual occupied seats and empty slots without altering the seating array', () => {
    const o = options(); const row = o.seats[0]; if (!row) throw new Error('fixture'); row[0] = null;
    const before = JSON.stringify(o.seats);
    expect(planZonePrint(o)[0]?.cells[0]?.name).toBeNull();
    expect(JSON.stringify(o.seats)).toBe(before);
  });
});