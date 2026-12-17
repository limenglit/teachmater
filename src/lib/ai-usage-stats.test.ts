import { describe, expect, it } from 'vitest';
import { aiUsageSceneLabel, formatDailyQuota, normalizeAiUsageStats } from './ai-usage-stats';

describe('AI usage statistics', () => {
  it('uses the automatic three-per-day limit when no individual limit exists', () => {
    expect(formatDailyQuota(null, 2)).toBe('2/3 · 剩余 1');
  });

  it('never shows a negative remaining daily allowance', () => {
    expect(formatDailyQuota(3, 5)).toBe('5/3 · 剩余 0');
  });

  it('shows unlimited quotas without inventing a remaining count', () => {
    expect(formatDailyQuota(-1, 8)).toBe('不限 · 已用 8');
  });

  it('maps every usage scene to a readable admin label', () => {
    expect(aiUsageSceneLabel('generate-quiz-questions')).toBe('AI 出题');
    expect(aiUsageSceneLabel('history')).toBe('历史汇总（未分场景）');
    expect(aiUsageSceneLabel('future-scene')).toBe('future-scene');
  });

  it('keeps whole-result summary totals independent of the current page rows', () => {
    const stats = normalizeAiUsageStats({ total_uses: 166, active_users: 20, rows: [], total_rows: 40 });
    expect(stats.total_uses).toBe(166);
    expect(stats.total_rows).toBe(40);
    expect(stats.rows).toEqual([]);
  });
});
