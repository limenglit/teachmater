import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  replaceSeatHistoryLocal,
  saveSmartClassroomHistory,
  saveSmartClassroomSnapshot,
  type SmartClassroomSnapshot,
} from './teamwork-local';

const snapshot: SmartClassroomSnapshot = {
  seatsPerTable: 6,
  tableCount: 1,
  tableCols: 1,
  tableRows: 1,
  groupCount: 1,
  mode: 'tableRoundRobin',
  tableGap: 20,
  assignment: [['张伟']],
  closedSeats: [],
  updatedAt: '2026-12-14T00:00:00.000Z',
};

afterEach(() => vi.restoreAllMocks());

describe('seat history local quota fallback', () => {
  it('does not throw or block the caller when browser storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });

    const item = saveSmartClassroomHistory('容量测试', snapshot);
    expect(item.name).toBe('容量测试');
    expect(() => saveSmartClassroomSnapshot(snapshot)).not.toThrow();
    expect(replaceSeatHistoryLocal('smart_classroom', [item])).toBe(false);
  });
});
