import { describe, expect, it } from 'vitest';
import { remainingNamesAfterTables } from './smart-extra-seats';
import { artExpansion, artRingSeats, concertAutoRows, concertExpansion, concertRowSeats, customExpansion, gridCapacity, labCapacity, labExpansion, shapeSeats, classroomCapacity, classroomExpansion, conferenceExpansion, conferenceSlots, seatHealth, smartChairExpansion } from './seat-capacity';

describe('seat workflow capacity', () => {
  it('reports roster, seated and unseated counts without counting stale or duplicated occupants twice', () => {
    expect(seatHealth(['甲', '乙', '乙'], ['甲', '甲', '乙', '旧名单'], 2)).toEqual({ total: 3, capacity: 2, assigned: 2, pending: 1, shortage: 1 });
    expect(seatHealth([], [], 42).pending).toBe(0);
  });
  it('counts meeting heads and companions, excluding only valid closed seats', () => {
    expect(conferenceSlots(10, 1, true)).toHaveLength(42);
    const plan = conferenceExpansion(10, 1, true, 65, new Set(['head-left', 'head-right', 'stale']));
    expect(plan).toEqual({ width: 11, rows: 2, companion: true, added: 26 });
  });
  it('chooses minimal capacity growth without reducing existing width or rows', () => {
    expect(conferenceExpansion(10, 1, true, 65, new Set())).toEqual({ width: 16, rows: 1, companion: true, added: 24 });
    const plan = conferenceExpansion(18, 2, true, 120, new Set());
    expect(plan).toEqual({ width: 18, rows: 3, companion: true, added: 36 });
    expect(conferenceSlots(plan!.width, plan!.rows, plan!.companion)).toEqual(expect.arrayContaining(conferenceSlots(18, 2, true)));
  });
  it('reports an unreachable meeting capacity rather than promising a fix', () => {
    expect(conferenceExpansion(18, 4, true, 183, new Set())).toBeNull();
  });
  it('applies exam skip rules in visual column order and excludes closed seats', () => {
    expect(classroomCapacity(4, 4, new Set(['0-3', '1-3']), [3, 2, 1, 0], true, true)).toBe(3);
    expect(classroomCapacity(4, 4, new Set(['0-3']), [0, 1, 2, 3], true, true)).toBe(4);
  });
  it('appends enough rows even for exam spacing without reopening closed seats', () => {
    const closed = new Set(['0-0', '2-0']);
    const rows = classroomExpansion(2, 2, 5, closed, [0, 1], true, false);
    expect(rows).toBe(7);
    expect(classroomCapacity(rows, 2, closed, [0, 1], true, false)).toBe(6);
    expect([...closed]).toEqual(['0-0', '2-0']);
    expect(classroomExpansion(10, 8, 81, new Set(), [0, 1, 2, 3, 4, 5, 6, 7], false, false)).toBe(11);
  });
  it('adds smart chairs to the rear first without moving occupied chairs or mutating the original', () => {
    const original = { left: ['甲'], right: ['乙'], rear: ['丙'] };
    expect(smartChairExpansion(original, 2)).toEqual({ extra: { left: ['甲'], right: ['乙'], rear: ['丙', '', ''] }, added: 2, remaining: 0 });
    expect(original.rear).toEqual(['丙']);
  });
  it('respects the 100-chair limit and reports the actual remaining shortage', () => {
    const result = smartChairExpansion({ left: Array(100).fill(''), right: Array(99).fill(''), rear: Array(100).fill('') }, 3);
    expect(result.extra.right).toHaveLength(100);
    expect(result.added).toBe(1);
    expect(result.remaining).toBe(2);
  });
});
it('keeps overflow names available for meeting head seats after both sides fill', () => {
  expect(remainingNamesAfterTables(['甲', '乙', '丙', '丁'], [['甲'], ['乙']])).toEqual(['丙', '丁']);
});

describe('capacity of the other venues', () => {
  it('keeps row and seat numbers when a room grows, and only hides people when it shrinks', () => {
    expect(shapeSeats([['甲', '乙'], ['丙', '丁']], [3, 3, 3])).toEqual([['甲', '乙', ''], ['丙', '丁', ''], ['', '', '']]);
    expect(shapeSeats([['甲', '乙'], ['丙', '丁']], [1])).toEqual([['甲']]);
  });
  it('excludes closed seats and reserved banquet tables', () => {
    expect(gridCapacity([10, 10, 10], new Set(['0-0', '2-9', '7-7']), new Set([1]))).toBe(18);
  });
  it('concert hall: adds back rows first and widens rows only at the row limit', () => {
    expect(concertAutoRows(65, 12)).toBe(5);
    expect(concertExpansion(4, 12, 65, new Set())).toEqual({ rows: 5, base: 12, added: 20 });
    const atLimit = concertExpansion(10, 12, 215, new Set());
    expect(atLimit).toEqual({ rows: 10, base: 13, added: 10 });
    expect(concertExpansion(10, 24, 331, new Set())).toBeNull();
  });
  it('concert hall: closed seats count as missing, so auto rows still seat everyone', () => {
    const closed = new Set(['0-0', '0-1', '0-2']);
    const rows = concertAutoRows(80, 12, closed);
    expect(gridCapacity(concertRowSeats(rows, 12), closed)).toBeGreaterThanOrEqual(80);
    expect(rows).toBe(6);
  });
  it('computer lab: counts only the sides in use and stops at 30 rows', () => {
    expect(labCapacity(2, 8, ['top'], new Set(['0-top-0', '0-bottom-0']))).toBe(15);
    expect(labExpansion(2, 8, ['top', 'bottom'], 65, new Set())).toEqual({ rows: 5, added: 48 });
    expect(labExpansion(30, 3, ['top'], 91, new Set())).toBeNull();
  });
  it('art studio: adds outer rings before resizing the rings in use', () => {
    expect(artExpansion(false, 3, 8, 4, 65)).toEqual({ rings: 5, inner: 8, growth: 4, added: 44, resized: false });
    const concentric = artExpansion(true, 3, 10, 2, 65);
    expect(concentric).toMatchObject({ growth: 2, resized: true });
    expect(artRingSeats(true, concentric!.rings, concentric!.inner, 2).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(65);
    expect(artExpansion(true, 5, 16, 0, 81)).toBeNull();
  });
  it('custom hall: new rows repeat the last usable row with its closed edges', () => {
    const closed = new Set(['1-0', '1-3', '2-0', '2-1', '2-2', '2-3']);
    const plan = customExpansion([4, 4, 4], closed, 9, 30);
    expect(plan).toMatchObject({ rowCols: [4, 4, 4, 4, 4], template: 1, added: 4 });
    expect([...plan!.closed].filter(k => k.startsWith('3-') || k.startsWith('4-')).sort()).toEqual(['3-0', '3-3', '4-0', '4-3']);
    expect(closed.size).toBe(6);
    expect(customExpansion([2], new Set(['0-0', '0-1']), 5, 30)).toBeNull();
    expect(customExpansion([6], new Set(), 181, 30)).toBeNull();
  });
});
