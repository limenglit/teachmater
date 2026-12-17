/** 注册用户自动配置的每日 AI 次数（与数据库 ensure_default_ai_limit 保持一致）。 */
export const REGISTERED_DEFAULT_AI_DAILY_LIMIT = 3;

/**
 * 注册用户的全局默认每日次数：-1 表示不限；其余不得低于自动配置的 3 次，
 * 避免输入框清空或误填 0 后，把所有未单独调整的注册用户额度清零。
 */
export function normalizeRegisteredAiLimit(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(n)) return REGISTERED_DEFAULT_AI_DAILY_LIMIT;
  if (n < 0) return -1;
  return Math.max(REGISTERED_DEFAULT_AI_DAILY_LIMIT, Math.floor(n));
}
