import { describe, expect, it } from 'vitest';
import {
  buildSmartExtraSeatIndex,
  ensureSmartExtraCapacity,
  fillSmartExtraSeats,
  findSmartExtraSeat,
  layoutSmartExtraSeats,
  normalizeSmartExtraSeats,
  normalizeSmartExtraSeatGrids,
  resizeSmartExtraSeatGrid,
  normalizeSmartExtraSeatPositions,
  moveSmartExtraSeat,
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
      { name: '张伟', studentNumber: '001', row: 1, col: 1, label: '独立椅左1号' },
      { name: '李娜', studentNumber: '002', row: 3, col: 2, label: '独立椅后2号' },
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


describe('independent chair positioning', () => {
  it('creates rows × columns seats and retains occupants in row-major order', () => {
    const current = normalizeSmartExtraSeats({ left: ['甲', '乙'] });
    expect(resizeSmartExtraSeatGrid(current, 'left', { rows: 3, cols: 2 }).left).toEqual(['甲', '乙', '', '', '', '']);
  });
  it('never removes occupied chairs when reducing the grid', () => {
    expect(() => resizeSmartExtraSeatGrid(normalizeSmartExtraSeats({ rear: ['', '', '甲'] }), 'rear', { rows: 1, cols: 2 })).toThrow('已入座');
    expect(() => resizeSmartExtraSeatGrid(normalizeSmartExtraSeats({}), 'rear', { rows: 11, cols: 10 })).toThrow('100');
  });
  it('infers legacy strips and retains saved grids after overflow and serialization', () => {
    const extra = normalizeSmartExtraSeats({ left: ['', '', ''], rear: ['', ''] });
    const old = normalizeSmartExtraSeatGrids(undefined, extra);
    expect(old.left).toEqual({ rows: 3, cols: 1 });
    expect(old.rear).toEqual({ rows: 1, cols: 2 });
    expect(normalizeSmartExtraSeatGrids(JSON.parse(JSON.stringify({ left: { rows: 1, cols: 2 } })), extra).left).toEqual({ rows: 2, cols: 2 });
  });
  for (const side of ['left', 'right', 'rear'] as const) {
    it(`aligns ${side} chairs in three rows and two columns within the room`, () => {
      const points = layoutSmartExtraSeats(side, 6, 1400, 1000, { frontDoor: 'right', backDoor: 'bottom', windowPos: 'left' }, { left: 400, right: 1000 }, { rows: 3, cols: 2 });
      expect(new Set(points.map(p => p.x)).size).toBe(2);
      expect(new Set(points.map(p => p.y)).size).toBe(3);
      expect(points[0]!.y).toBe(points[1]!.y);
      expect(points[0]!.x).toBe(points[2]!.x);
      expect(points.every(p => p.x > 0 && p.x < 1400 && p.y > 0 && p.y < 1000)).toBe(true);
    });
  }
  it('persists fractional coordinates by chair identity and rejects invalid history', () => {
    expect(normalizeSmartExtraSeatPositions({ 'extra-left-0': { x: 0.6, y: 0.4 }, 'extra-right-0': { x: NaN, y: 0.3 }, bad: { x: 0.5, y: 0.5 } })).toEqual({ 'extra-left-0': { x: 0.6, y: 0.4 } });
    expect(normalizeSmartExtraSeatPositions(undefined)).toEqual({});
  });
  it('allows moving a left chair to the right without changing its identity', () => {
    expect(moveSmartExtraSeat({ x: 800, y: 400 }, 1000, 800)).toEqual({ x: 0.8, y: 0.5 });
  });
  it('keeps dragged chairs inside room bounds', () => {
    expect(moveSmartExtraSeat({ x: -200, y: 2000 }, 1000, 800)).toEqual({ x: 0.028, y: 0.965 });
  });
});
