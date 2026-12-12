import { describe, expect, it } from 'vitest';
import {
  buildSmartExtraSeatIndex,
  ensureSmartExtraCapacity,
  fillSmartExtraSeats,
  findSmartExtraSeat,
  layoutSmartExtraSeats,
  normalizeSmartExtraSeats,
  remainingNamesAfterTables,
  resizeSmartExtraSeats,
  smartExtraSeatCapacity,
  smartExtraSeatKey,
} from './smart-extra-seats';

describe('smart classroom extra seats', () => {
  it('keeps old and malformed snapshots backward compatible', () => {
    expect(normalizeSmartExtraSeats(undefined)).toEqual({ left: [], right: [], rear: [] });
    expect(normalizeSmartExtraSeats({ assignment: { left: ['张伟'], rear: ['李娜'] } })).toEqual({
      left: ['张伟'], right: [], rear: ['李娜'],
    });
  });

  it('resizes without moving existing occupants and caps invalid counts', () => {
    const current = normalizeSmartExtraSeats({ left: ['张伟', '李娜'], right: [], rear: [] });
    expect(resizeSmartExtraSeats(current, 'left', 4).left).toEqual(['张伟', '李娜', '', '']);
    expect(resizeSmartExtraSeats(current, 'left', 1).left).toEqual(['张伟']);
    expect(resizeSmartExtraSeats(current, 'left', -5).left).toEqual([]);
  });

  it('fills only open extra chairs in left, right, rear order', () => {
    const current = normalizeSmartExtraSeats({ left: ['', ''], right: [''], rear: ['', ''] });
    const next = fillSmartExtraSeats(current, ['甲', '乙', '丙', '丁', '戊'], [smartExtraSeatKey('left', 1)]);
    expect(next).toEqual({ left: ['甲', ''], right: ['乙'], rear: ['丙', '丁'] });
    expect(smartExtraSeatCapacity(next, [smartExtraSeatKey('left', 1)])).toBe(4);
  });

  it('preserves duplicate-name occurrences when calculating overflow', () => {
    expect(remainingNamesAfterTables(['李鹏', '李鹏', '王芳'], [['李鹏', '']])).toEqual(['李鹏', '王芳']);
  });

  it('adds only the missing capacity without changing current chairs', () => {
    const current = normalizeSmartExtraSeats({ left: ['张伟'], right: [], rear: [] });
    const result = ensureSmartExtraCapacity(current, 5);
    expect(result.added).toBe(5);
    expect(result.extra.left[0]).toBe('张伟');
    expect([result.extra.left.length, result.extra.right.length, result.extra.rear.length]).toEqual([3, 2, 1]);
    expect(result.extra.left.length + result.extra.right.length + result.extra.rear.length).toBe(6);
  });

  it('indexes and locates independent chairs with explicit wing labels', () => {
    const extra = normalizeSmartExtraSeats({ left: ['张伟'], right: [], rear: ['', '李娜'] });
    const numbers = new Map([['张伟', '001'], ['李娜', '002']]);
    expect(buildSmartExtraSeatIndex(extra, [], numbers)).toEqual([
      { name: '张伟', studentNumber: '001', row: 1, col: 1, label: '左侧加座1号' },
      { name: '李娜', studentNumber: '002', row: 3, col: 2, label: '后方加座2号' },
    ]);
    expect(findSmartExtraSeat(extra, '李娜')).toEqual({ side: 'rear', index: 1 });
  });

  it('keeps every side chair clear of same-side doors and windows', () => {
    const points = layoutSmartExtraSeats('left', 8, 1020, 900, {
      frontDoor: 'left', backDoor: 'right', windowPos: 'left',
    });
    expect(points).toHaveLength(8);
    for (const point of points) {
      expect(Math.abs(point.y - (900 / 2 - 48))).toBeGreaterThanOrEqual(70);
      expect(Math.abs(point.y - (900 / 2 - 16))).toBeGreaterThanOrEqual(70);
    }
    expect(new Set(points.map(point => point.y)).size).toBe(8);
  });

  it('splits rear chairs away from a bottom door without dropping seats', () => {
    const points = layoutSmartExtraSeats('rear', 7, 900, 800, {
      frontDoor: 'right', backDoor: 'bottom', windowPos: 'left',
    });
    expect(points).toHaveLength(7);
    for (const point of points) expect(Math.abs(point.x - 450)).toBeGreaterThanOrEqual(78);
    for (let index = 1; index < points.length; index++) {
      expect(points[index]!.x - points[index - 1]!.x).toBeGreaterThanOrEqual(54);
    }
  });
});
