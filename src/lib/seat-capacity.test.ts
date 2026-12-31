import { describe, expect, it } from 'vitest';
import { remainingNamesAfterTables } from './smart-extra-seats';
import { classroomCapacity, classroomExpansion, conferenceExpansion, conferenceSlots, seatHealth, smartChairExpansion } from './seat-capacity';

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
