import { describe, it, expect } from 'vitest';
import {
  buildStudentsFromClasses,
  combinedClassLabel,
  missingFromRoster,
  allowedSeatNames,
  toSnapshotRoster,
  completeSeatRoster,
  restoreSeatGrid,
  restoreSeatRosterStudents,
  seatedCheckinNames,
  classroomDraftRosterMatches,
} from './seat-roster-merge';
import type { Student } from '@/hooks/useStudentStore';

const s = (name: string, extra: Partial<Student> = {}): Student => ({ id: name, name, ...extra });

describe('classroom draft roster identity', () => {
  it('matches reordered imports regardless of regenerated IDs', () => {
    expect(classroomDraftRosterMatches([s('张三'), s('李四')], [s('李四', { id: 'new-1' }), s('张三', { id: 'new-2' })])).toBe(true);
  });
  it('rejects a newly loaded class and an empty workspace', () => {
    expect(classroomDraftRosterMatches([s('旧班学生')], [s('新班学生')])).toBe(false);
    expect(classroomDraftRosterMatches([s('旧班学生')], [])).toBe(false);
  });
  it('distinguishes same names by student number and class origin', () => {
    expect(classroomDraftRosterMatches([s('李鹏', { studentNumber: '4042' })], [s('李鹏', { studentNumber: '4025' })])).toBe(false);
    expect(classroomDraftRosterMatches([s('张三', { organization: '旧班' })], [s('张三', { organization: '新班' })])).toBe(false);
  });
  it('counts duplicate identities instead of comparing unique name sets', () => {
    expect(classroomDraftRosterMatches([s('张三'), s('张三'), s('李四')], [s('张三'), s('李四'), s('李四')])).toBe(false);
  });
});

describe('buildStudentsFromClasses', () => {
  const selections = [
    { collegeName: 'A大学', className: '一班', students: [{ name: '张三', studentNumber: '01' }, { name: '李四' }] },
    { collegeName: 'B学院', className: '二班', students: [{ name: '张三', studentNumber: '99' }, { name: '王五' }] },
  ];

  it('merges multiple classes and tags their origin', () => {
    const out = buildStudentsFromClasses(selections);
    expect(out).toHaveLength(4);
    expect(out[0].organization).toBe('A大学·一班');
    expect(out[2].organization).toBe('B学院·二班');
  });

  it('keeps same-name students from different classes even when de-duping', () => {
    const out = buildStudentsFromClasses(selections, { dedupe: true });
    expect(out.map(x => x.name)).toEqual(['张三', '李四', '张三', '王五']);
  });

  it('drops exact name+number duplicates when de-duping', () => {
    const out = buildStudentsFromClasses(
      [
        { collegeName: 'A', className: '1', students: [{ name: '张三', studentNumber: '01' }] },
        { collegeName: 'A', className: '1', students: [{ name: '张三', studentNumber: '01' }] },
      ],
      { dedupe: true },
    );
    expect(out).toHaveLength(1);
  });

  it('builds a combined label', () => {
    expect(combinedClassLabel(selections)).toBe('一班+二班');
  });
});

describe('snapshot roster restore', () => {
  it('restores the numbered electrical attendee as 李鹏-电气', () => {
    const roster = [{ name: '李鹏-电气', studentNumber: '4042' }];
    const restored = restoreSeatRosterStudents([['李鹏-电气']], roster, [s('李鹏', { studentNumber: '4042' })]);
    expect(restored.map(entry => [entry.name, entry.studentNumber])).toEqual([['李鹏-电气', '4042']]);
    expect(seatedCheckinNames([restored.map(entry => entry.name)])).toEqual(['李鹏-电气']);
  });

  it('restores the numbered vehicle attendee as 李鹏-车辆', () => {
    const roster = [{ name: '李鹏-车辆', studentNumber: '4025' }];
    const restored = restoreSeatRosterStudents([['李鹏-车辆']], roster, [s('李鹏', { studentNumber: '4025' })]);
    expect(restored.map(entry => [entry.name, entry.studentNumber])).toEqual([['李鹏-车辆', '4025']]);
    expect(seatedCheckinNames([restored.map(entry => entry.name)])).toEqual(['李鹏-车辆']);
  });

  it('restores a 685-person workspace to 616 seats with 616 unique check-in names', () => {
    const names = ['李鹏-电气', '李鹏-车辆', ...Array.from({ length: 614 }, (_, i) => `学员${i}`)];
    const seats = [names];
    const current = Array.from({ length: 685 }, (_, i) => s(`旧学员${i}`));
    expect(restoreSeatRosterStudents(seats, names.map(name => ({ name })), current)).toHaveLength(616);
    expect(seatedCheckinNames(seats)).toHaveLength(616);
    expect(seatedCheckinNames(seats)).not.toContain('李鹏');
  });

  it('builds the check-in list from 616 seated people only, never the oversized workspace', () => {
    const seats = [Array.from({ length: 616 }, (_, i) => `学员${i}`), [null, '']];
    expect(seatedCheckinNames(seats)).toHaveLength(616);
    expect(seatedCheckinNames(seats)).not.toContain('学员700');
    expect(seatedCheckinNames(seats, new Set(['学员0']))).toHaveLength(615);
  });

  it('replaces a 700-person workspace with exactly the 616 occupied seats, repeatedly', () => {
    const names = Array.from({ length: 616 }, (_, i) => `学员${i}`);
    const seats = [names];
    const current = Array.from({ length: 700 }, (_, i) => s(`学员${i}`));
    const saved = names.map((name, i) => ({ name, studentNumber: String(i + 1) }));
    const restored = restoreSeatRosterStudents(seats, saved, current);
    expect(restored).toHaveLength(616);
    expect(restored.map(entry => entry.name)).toEqual(names);
    expect(restored[0]?.id).toBe('学员0');
    expect(restoreSeatRosterStudents(seats, saved, restored)).toEqual(restored);
  });

  it('does not retain unseated entries when saving an inflated 1100-person roster', () => {
    const seats = [Array.from({ length: 616 }, (_, i) => `学员${i}`)];
    const inflated = Array.from({ length: 1100 }, (_, i) => ({ name: `学员${i}` }));
    expect(completeSeatRoster(seats, inflated)).toHaveLength(616);
    expect(completeSeatRoster([], inflated)).toEqual([]);
  });

  it('keeps two same-name occupied seats without adding a third name-only copy', () => {
    const saved = [{ name: '张伟', studentNumber: '001' }, { name: '张伟', studentNumber: '002' }];
    const restored = completeSeatRoster([['张伟', '张伟']], saved, [s('张伟')]);
    expect(restored).toEqual(saved);
  });

  it('restores all 616 seats from four classes despite a doctoral-only roster', () => {
    const batches = [69, 114, 237, 196];
    const names = batches.flatMap((count, batch) => Array.from({ length: count }, (_, i) => `班${batch}学员${i}`));
    const seats = Array.from({ length: 22 }, (_, r) => Array.from({ length: 28 }, (_, c) => names[r * 28 + c] ?? null));
    const doctoral = names.slice(420).map(name => ({ name, organization: '博士' }));
    const grid = restoreSeatGrid(seats, 22, 28);
    expect(grid).toEqual(seats);
    expect(grid.flat().filter(Boolean)).toHaveLength(616);
    const roster = completeSeatRoster(grid, doctoral);
    expect(roster).toHaveLength(616);
    expect(missingFromRoster(roster, doctoral.map(entry => s(entry.name, entry)))).toHaveLength(420);
    expect(roster.find(entry => entry.name === names[420])?.organization).toBe('博士');
  });

  it('preserves legacy cells and extends undersized dimensions without moving seats', () => {
    const seats = [['甲', null, '乙'], [null, '丙', null]];
    expect(restoreSeatGrid(seats, 1, 1)).toEqual(seats);
    expect(completeSeatRoster(seats).map(entry => entry.name)).toEqual(['甲', '乙', '丙']);
  });

  it('keeps earlier batch metadata and does not duplicate roster on a second restoration', () => {
    const saved = [{ name: '甲', studentNumber: '001', organization: '正处' }];
    const current = [s('乙', { studentNumber: '002', organization: '博士' })];
    const roster = completeSeatRoster([['甲', '乙']], saved, current);
    expect(roster).toHaveLength(2);
    expect(roster[0]?.studentNumber).toBe('001');
    expect(missingFromRoster(roster, roster.map(entry => s(entry.name, entry)))).toEqual([]);
  });

  it('finds students missing from the live roster', () => {
    const snapshot = toSnapshotRoster([s('张三', { studentNumber: '01' }), s('李四')]);
    const missing = missingFromRoster(snapshot, [s('李四')]);
    expect(missing.map(m => m.name)).toEqual(['张三']);
  });

  it('keeps seats valid for snapshot-only students', () => {
    const snapshot = toSnapshotRoster([s('张三'), s('李四')]);
    const names = allowedSeatNames([s('王五')], snapshot);
    expect(names.has('张三')).toBe(true);
    expect(names.has('王五')).toBe(true);
  });

  it('returns nothing when snapshot has no roster (legacy records)', () => {
    expect(missingFromRoster(undefined, [s('张三')])).toEqual([]);
    expect(allowedSeatNames([s('张三')])).toEqual(new Set(['张三']));
  });
});
