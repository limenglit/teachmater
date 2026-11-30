import { describe, it, expect } from 'vitest';
import { buildSeatLookupPayload, findSeatByName, buildSeatShareTitle } from './seat-lookup';

describe('seat lookup', () => {
  it('includes the assigned region in the spoken/displayed seat label without sharing private roster metadata', () => {
    const result = buildSeatLookupPayload({ seats: [['张伟']], disabledSeats: [], doorOnRight: false, labels: [{ name: '张伟', label: '第1行第1列' }], zones: [{ name: 'A区', className: '甲班', rowStart: 0, rowEnd: 0, colStart: 0, colEnd: 0 }] });
    expect(findSeatByName(result, '张伟')?.label).toBe('A区 · 第1行第1列');
    expect(result.zones?.[0]).toEqual({ name: 'A区', className: '甲班', rowStart: 0, rowEnd: 0, colStart: 0, colEnd: 0 });
  });
  const payload = buildSeatLookupPayload({
    seats: [['张伟', null, '李明'], ['王 芳', '赵六', null]],
    disabledSeats: ['1-1'],
    doorOnRight: false,
    labels: [{ name: '张伟', label: '第1行第1列' }, { name: '李明', label: '第1行第3列' }],
  });

  it('keeps only seated students outside closed seats', () => {
    expect(payload.entries.map(e => e.name)).toEqual(['张伟', '李明', '王 芳']);
    expect(payload.cells[1][1]).toBe('');
  });

  it('finds a student seat ignoring spaces', () => {
    expect(findSeatByName(payload, '李明')?.label).toBe('第1行第3列');
    expect(findSeatByName(payload, '王芳')).toMatchObject({ r: 1, c: 0 });
    expect(findSeatByName(payload, '赵六')).toBeNull();
  });

  it('puts the class name in the title', () => {
    expect(buildSeatShareTitle('智能科学与技术1班', '2026/11/2')).toBe('智能科学与技术1班 · 座位表 · 2026/11/2');
  });

  it('uses the saved event name instead of the residual 科级 class name', () => {
    expect(buildSeatShareTitle('科级', '2026/11/29', '  双优工程报告会  ')).toBe('双优工程报告会');
  });

  it('preserves a complete custom seat chart name without appending another label or date', () => {
    for (const name of ['"双优工程"报告会座位表（11月30日）', '洛阳理工学院座位图']) {
      expect(buildSeatShareTitle('科级', '2026/11/29', name)).toBe(name);
    }
  });

  it('uses the class fallback only when the custom name is blank', () => {
    expect(buildSeatShareTitle('科级', '2026/11/29', '   ')).toBe('科级 · 座位表 · 2026/11/29');
  });
});

import { buildSeatLookupGroups, findGroupByName } from './seat-lookup';
describe('seat lookup groups', () => {
  it('finds a seated student group with its leader', () => {
    const g = buildSeatLookupGroups([{ name: '第一组', members: [{ name: '张三', leader: true }, { name: '李四' }] }], ['张三', '李四']);
    expect(findGroupByName(g, ' 李四 ')).toEqual({ name: '第一组', leader: '张三', members: ['张三', '李四'] });
  });
  it('drops groups from another class', () => {
    expect(buildSeatLookupGroups([{ name: '甲', members: [{ name: '王五' }, { name: '赵六' }] }], ['张三'])).toEqual([]);
  });
});
