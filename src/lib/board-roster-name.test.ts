import { describe, it, expect } from 'vitest';
import { appendRosterName, applyRosterAddition, BOARD_NAME_MAX, cleanBoardName, directJoinName, filterRosterNames, isOffRosterAuthor, rosterKeySet } from './board-roster-name';

const roster = ['张三', '李四', 'Alice Wang'];

describe('白板名单外学生输入姓名参与', () => {
  it('搜索的姓名不在名单中时，可直接以该姓名参与', () => {
    expect(directJoinName(roster, ' 王五 ')).toBe('王五');
    expect(directJoinName(roster, '张')).toBe('张');
  });

  it('名单里已有完全一致的姓名时，不提供直接参与（应从名单选择）', () => {
    expect(directJoinName(roster, '张三')).toBeNull();
    expect(directJoinName(roster, 'alice  wang')).toBeNull();
    expect(directJoinName(roster, '   ')).toBeNull();
  });

  it('未关联名单的白板，任何姓名都可直接参与', () => {
    expect(directJoinName([], '王五')).toBe('王五');
  });

  it('姓名会清理空白并限制长度', () => {
    expect(cleanBoardName('  王\u3000 五 ')).toBe('王 五');
    expect(cleanBoardName('x'.repeat(50))).toHaveLength(BOARD_NAME_MAX);
  });

  it('名单搜索按包含关系筛选，空搜索返回全部', () => {
    expect(filterRosterNames(roster, '')).toEqual(roster);
    expect(filterRosterNames(roster, 'ALICE')).toEqual(['Alice Wang']);
    expect(filterRosterNames(roster, '王五')).toEqual([]);
  });

  it('教师端只在关联了名单时标记名单外作者', () => {
    const keys = rosterKeySet(roster);
    expect(isOffRosterAuthor(keys, '王五')).toBe(true);
    expect(isOffRosterAuthor(keys, ' 张三 ')).toBe(false);
    expect(isOffRosterAuthor(rosterKeySet([]), '王五')).toBe(false);
    expect(isOffRosterAuthor(null, '王五')).toBe(false);
  });

  it('补录时清理姓名空白并保留原有名单顺序', () => {
    const original = [...roster];
    expect(appendRosterName(original, '  王\u3000 五 ')).toEqual([...roster, '王 五']);
    expect(original).toEqual(roster);
  });

  it('规范化后的同名作者和空姓名不会重复补录', () => {
    expect(appendRosterName(roster, 'alice  wang')).toBe(roster);
    expect(appendRosterName(roster, ' 张三 ')).toBe(roster);
    expect(appendRosterName(roster, '   ')).toBe(roster);
  });

  it('只把云端确认的新姓名补入已加载的同班白板', () => {
    const boards = [
      { id: 'current', student_names: ['张三'] },
      { id: 'same-class', student_names: ['李四'] },
      { id: 'unloaded', student_names: undefined },
      { id: 'other-class', student_names: ['王五'] },
    ];
    const next = applyRosterAddition(boards, ['current', 'same-class', 'unloaded'], ' 赵六 ');
    expect(next.map(board => board.student_names)).toEqual([
      ['张三', '赵六'],
      ['李四', '赵六'],
      undefined,
      ['王五'],
    ]);
    expect(boards[0]?.student_names).toEqual(['张三']);
  });

  it('同步同班白板时，规范化同名不会重复出现', () => {
    const boards = [{ id: 'board', student_names: ['Alice Wang'] }];
    const next = applyRosterAddition(boards, ['board'], 'alice  wang');
    expect(next[0]).toBe(boards[0]);
    expect(next[0]?.student_names).toEqual(['Alice Wang']);
  });
});
