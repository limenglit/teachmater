import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  applyBoardNames, keepLoadedNames, mergeBoardLists, readBoardListCache, writeBoardListCache,
  type BoardListRow,
} from './board-list-cache';

const row = (id: string, created: string, extra: Partial<BoardListRow> = {}): BoardListRow => ({
  id, title: `白板${id}`, description: '', creator_token: `t-${id}`, view_mode: 'wall', is_locked: false,
  moderation_enabled: false, columns: [], background_color: '#fff', banned_words: '', created_at: created, ...extra,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('whiteboard list cache', () => {
  it('returns the saved list for the same account only, without rosters', () => {
    writeBoardListCache('teacher', [row('a', '2026-12-15T07:00:00Z', { student_names: ['张三'] })]);
    const cached = readBoardListCache('teacher');
    expect(cached.map(r => r.id)).toEqual(['a']);
    expect(cached[0]?.student_names).toBeUndefined();
    expect(readBoardListCache('other')).toEqual([]);
  });

  it('ignores a damaged copy', () => {
    localStorage.setItem('tm-board-list-v1:teacher', '{broken');
    expect(readBoardListCache('teacher')).toEqual([]);
  });

  it('keeps a smaller copy when the device is short on space', () => {
    const rows = Array.from({ length: 300 }, (_, i) => row(`b${i}`, '2026-12-15T07:00:00Z'));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (JSON.parse(v).rows.length > 50) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, k, v);
    });
    expect(writeBoardListCache('teacher', rows)).toBe(true);
    expect(readBoardListCache('teacher')).toHaveLength(50);
  });
});

describe('whiteboard list merging', () => {
  it('lists each board once, newest first', () => {
    const merged = mergeBoardLists(
      [row('old', '2026-12-01T00:00:00Z'), row('new', '2026-12-15T00:00:00Z', { title: '账号里的' })],
      [row('new', '2026-12-15T00:00:00Z', { title: '本机凭证' }), row('mid', '2026-12-10T00:00:00Z')],
    );
    expect(merged.map(r => r.id)).toEqual(['new', 'mid', 'old']);
    expect(merged[0]?.title).toBe('账号里的');
  });

  it('a refresh keeps rosters that were already loaded', () => {
    const fresh = keepLoadedNames(
      [row('a', '2026-12-15T00:00:00Z', { student_names: ['张三'] })],
      [row('a', '2026-12-15T00:00:00Z'), row('b', '2026-12-14T00:00:00Z')],
    );
    expect(fresh[0]?.student_names).toEqual(['张三']);
    expect(fresh[1]?.student_names).toBeUndefined();
  });

  it('late rosters never overwrite one edited in the meantime', () => {
    const rows = [row('a', '2026-12-15T00:00:00Z', { student_names: [] }), row('b', '2026-12-14T00:00:00Z')];
    const next = applyBoardNames(rows, new Map([['a', ['旧名单']], ['b', ['李四']]]));
    expect(next[0]?.student_names).toEqual([]);
    expect(next[1]?.student_names).toEqual(['李四']);
    expect(applyBoardNames(next, new Map([['a', ['x']]]))).toBe(next);
  });
});
