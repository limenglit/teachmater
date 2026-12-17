import { describe, expect, it } from 'vitest';
import { REGISTERED_DEFAULT_AI_DAILY_LIMIT, normalizeRegisteredAiLimit } from './ai-default-limit';

describe('注册用户默认 AI 次数', () => {
  it('自动配置为每日 3 次', () => {
    expect(REGISTERED_DEFAULT_AI_DAILY_LIMIT).toBe(3);
  });
  it('0、空值或低于 3 的值一律回到 3', () => {
    expect(normalizeRegisteredAiLimit(0)).toBe(3);
    expect(normalizeRegisteredAiLimit(2)).toBe(3);
    expect(normalizeRegisteredAiLimit('')).toBe(3);
    expect(normalizeRegisteredAiLimit(undefined)).toBe(3);
  });
  it('更高的值与不限（-1）保持不变', () => {
    expect(normalizeRegisteredAiLimit(10)).toBe(10);
    expect(normalizeRegisteredAiLimit(-1)).toBe(-1);
  });
});
