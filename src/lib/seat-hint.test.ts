import { describe, expect, it } from 'vitest';
import { buildSeatHint } from './seat-hint';

describe('smart classroom extra seat hints', () => {
  it('uses the independent-chair label instead of a table number', () => {
    expect(buildSeatHint('smartClassroom', [['张伟']], '李娜', {
      extraSeats: { left: [], right: ['李娜'], rear: [] },
    })).toBe('右侧加座1号');
  });

  it('matches normalized whitespace in student names', () => {
    expect(buildSeatHint('smartClassroom', [], '李  娜', {
      extraSeats: { left: [], right: [], rear: ['', '李 娜'] },
    })).toBe('后方加座2号');
  });

  it('keeps existing table labels unchanged', () => {
    expect(buildSeatHint('smartClassroom', [['张伟', '李娜']], '李娜', {
      extraSeats: { left: ['李娜'], right: [], rear: [] },
    })).toBe('第1桌第2号座');
  });
});
