import { describe, expect, it } from 'vitest';
import { mergeSeatHistory, seatHistoryContentKey } from './seat-history-merge';

const local = {
  id: 'smart_1',
  name: '郑州工商学院 财税学院',
  createdAt: '2026-12-12T01:00:00.000Z',
  snapshot: { assignment: [['张伟']], classContext: { label: '财税学院', classIds: ['c1'], collegeIds: [] } },
};

describe('seat history merge', () => {
  it('deduplicates the uploaded copy of a local save despite different ids and timestamps', () => {
    const cloud = { ...local, id: 'cloud-1', createdAt: '2026-12-12T01:00:01.000Z' };
    expect(seatHistoryContentKey(local)).toBe(seatHistoryContentKey(cloud));
    expect(mergeSeatHistory([local], [cloud])).toEqual([cloud]);
  });

  it('treats reordered JSONB object keys as the same snapshot', () => {
    const cloud = {
      ...local,
      id: 'cloud-1',
      snapshot: {
        classContext: { collegeIds: [], classIds: ['c1'], label: '财税学院' },
        assignment: [['张伟']],
      },
    };
    expect(seatHistoryContentKey(local)).toBe(seatHistoryContentKey(cloud));
  });

  it('retains local-only records when the cloud list arrives', () => {
    const cloud = { ...local, id: 'cloud-1', name: '云端记录', createdAt: '2026-12-12T01:00:01.000Z' };
    const result = mergeSeatHistory([local], [cloud]);
    expect(result.map(item => item.id)).toEqual(['cloud-1', 'smart_1']);
  });

  it('does not merge different seating arrangements that happen to share a name', () => {
    const other = { ...local, id: 'smart_2', snapshot: { assignment: [['李鹏']] } };
    expect(mergeSeatHistory([local, other], [])).toHaveLength(2);
  });
});
