import { describe, it, expect } from 'vitest';
import { arrangeSeatZones, validateZones, withSeatIndexZones, type SeatZone } from './seat-zones';
import { buildClassroomSeatIndex } from './seat-index';

const zone = (id: string, start: number, end: number, count: number): SeatZone => ({
  id, name: `${id}区`, classId: id, className: `${id}班`, rowStart: start, rowEnd: end, colStart: 0, colEnd: 21,
  order: 'horizontal', students: Array.from({ length: count }, (_, i) => ({ id: `${id}-${i}`, name: `${id}学员${i}`, studentNumber: String(count - i) })),
});
const run = (zones: SeatZone[], extra: Partial<Parameters<typeof arrangeSeatZones>[0]> = {}) => arrangeSeatZones({ zones, rows: 30, cols: 22, seats: [], closed: new Set(), locked: new Set(), doorOnRight: true, ...extra });

describe('venue class zones', () => {
  it('seats all 619 attendees in their four designated regions', () => {
    const zones = [zone('正处', 0, 3, 69), zone('副处', 4, 9, 114), zone('科级', 10, 20, 237), zone('博士', 21, 30, 199)];
    const result = run(zones, { rows: 31 });
    expect(result.errors).toEqual([]);
    expect(result.seats.flat().filter(Boolean)).toHaveLength(619);
    for (const z of zones) expect(result.seats.slice(z.rowStart, z.rowEnd + 1).flat().filter(Boolean).sort()).toEqual(z.students.map(s => s.name).sort());
  });
  it('rejects overlap without modifying any existing seat', () => {
    const seats = [['嘉宾']];
    const result = run([zone('甲', 0, 3, 1), zone('乙', 3, 4, 1)], { seats });
    expect(result.errors.some(e => e.includes('重叠'))).toBe(true);
    expect(result.seats).toBe(seats);
  });
  it('closed seats reduce capacity and never receive students', () => {
    const z = { ...zone('甲', 0, 0, 21) };
    const result = run([z], { closed: new Set(['0-0']) });
    expect(result.errors).toEqual([]);
    expect(result.seats[0]?.[0]).toBeNull();
    expect(result.seats.flat().filter(Boolean)).toHaveLength(21);
    expect(validateZones([{ ...z, students: zone('甲', 0, 0, 22).students }], 30, 22, new Set(['0-0']))).toContain('甲区：22人，只有21个可用座位，缺1座');
  });
  it('rejects a zone made invalid by resizing', () => {
    expect(validateZones([zone('甲', 0, 3, 1)], 2, 22, new Set())).toContain('甲区超出会场范围或起止位置错误');
  });
  it('does not lose occupied seats outside a shrunken room', () => {
    const seats = [[null], ['嘉宾']];
    expect(run([zone('甲', 0, 0, 1)], { rows: 1, seats }).seats).toBe(seats);
    expect(run([zone('甲', 0, 0, 1)], { rows: 1, seats }).errors).toContain('缩小会场后仍有人员在范围外，请先恢复行列数或调整这些座位');
  });
  it('retains locked members and unrelated seats outside the zones', () => {
    const z = zone('甲', 0, 0, 2);
    const name = z.students[0]?.name;
    if (!name) throw new Error('missing student');
    const result = run([z], { seats: [[name], ['嘉宾']], locked: new Set(['0-0']) });
    expect(result.errors).toEqual([]);
    expect(result.seats[0]?.[0]).toBe(name);
    expect(result.seats[1]?.[0]).toBe('嘉宾');
    expect(result.seats.flat().filter(n => n === name)).toHaveLength(1);
  });
  it('refuses conflicting locked members instead of moving them', () => {
    expect(run([zone('甲', 0, 0, 2)], { seats: [['其他班']], locked: new Set(['0-0']) }).errors).toContain('已锁定学生与绑定区域冲突，请先解锁或调整区域');
  });
  it('sorts numbers only inside their assigned region', () => {
    const z = { ...zone('甲', 0, 0, 3), order: 'studentNo' as const };
    const result = run([z]);
    expect(result.seats[0]?.slice(19, 22)).toEqual(['甲学员0', '甲学员1', '甲学员2']);
  });
  it('prevents duplicate class binding and indistinguishable names', () => {
    const a = zone('甲', 0, 0, 1);
    expect(validateZones([a, { ...a, id: '乙', rowStart: 1, rowEnd: 1 }], 30, 22, new Set())).toContain('甲班重复绑定，请合并为一个区域');
    const b = zone('乙', 1, 1, 1);
    expect(run([a, { ...b, students: a.students }]).errors).toContain('绑定名单存在重名，请先用学院或学号区分姓名');
  });
  it('index zones use the actual seat coordinates with either numbering mode', () => {
    const z = { ...zone('甲', 0, 0, 1), colStart: 21, colEnd: 21 };
    const seats = [Array.from({ length: 22 }, (_, i) => i === 21 ? '甲学员0' : null)];
    for (const mode of ['rowcol', 'rowno'] as const) {
      const entries = buildClassroomSeatIndex(seats, [], true, undefined, mode);
      const result = withSeatIndexZones(entries, [z], true, 22);
      expect(result[0]?.label).toBe(`甲区 · ${entries[0]?.label}`);
    }
  });
});
describe('Ctrl-click zone adjustments', () => {
  it('added seats outside the rectangle receive students, removed seats inside do not', () => {
    const z = { ...zone('甲', 0, 0, 22), colEnd: 21, added: ['1-0'], removed: ['0-5'] };
    const result = run([z]);
    expect(result.errors).toEqual([]);
    expect(result.seats[1]?.[0]).toBeTruthy();
    expect(result.seats[0]?.[5]).toBeNull();
    expect(result.seats.flat().filter(Boolean)).toHaveLength(22);
  });
  it('capacity counts the adjustments', () => {
    const z = { ...zone('甲', 0, 0, 22), removed: ['0-1'] };
    expect(validateZones([z], 30, 22, new Set()).some(e => e.includes('缺1座'))).toBe(true);
  });
  it('an added seat inside another zone is reported as overlap', () => {
    const a = { ...zone('甲', 0, 0, 1), added: ['1-0'] };
    const b = zone('乙', 1, 1, 1);
    expect(validateZones([a, b], 30, 22, new Set()).some(e => e.includes('重叠'))).toBe(true);
  });
  it('a removed seat frees space for a neighbouring zone', () => {
    const a = { ...zone('甲', 0, 1, 1), removed: ['1-0'] };
    const b = { ...zone('乙', 2, 2, 1), added: ['1-0'] };
    expect(validateZones([a, b], 30, 22, new Set())).toEqual([]);
  });
});

describe('auto-fill zone', () => {
  const z = (over: Partial<SeatZone>): SeatZone => ({ id: 'a', name: 'A区', rowStart: 0, rowEnd: 1, colStart: 0, colEnd: 1, classId: 'c', className: 'C', order: 'horizontal', students: [], ...over });
  it('adds the nearest free seats until the class fits, skipping closed and other zones', async () => {
    const { autoFillZone, zoneCells } = await import('./seat-zones');
    const zone = z({});
    const other = z({ id: 'b', rowStart: 0, rowEnd: 1, colStart: 2, colEnd: 3 });
    const add = autoFillZone(zone, [zone, other], 6, 4, 4, new Set(['2-0']));
    expect(add).toEqual(['2-1', '2-2']);
    expect(zoneCells({ ...zone, added: add }, new Set(['2-0'])).length).toBe(6);
  });
  it('adds nothing when capacity is already enough', async () => {
    const { autoFillZone } = await import('./seat-zones');
    expect(autoFillZone(z({}), [], 3, 4, 4, new Set())).toEqual([]);
  });
});
