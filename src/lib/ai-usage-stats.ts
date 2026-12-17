import { REGISTERED_DEFAULT_AI_DAILY_LIMIT } from '@/lib/ai-default-limit';

export interface AiSceneUsage {
  scene: string;
  total_used: number;
  daily_used: number;
  credit_used: number;
  unlimited_used: number;
}

export interface AiUsageRow {
  user_id: string;
  used_on: string;
  email: string;
  nickname: string;
  daily_limit: number | null;
  total_used: number;
  daily_used: number;
  credit_used: number;
  unlimited_used: number;
  scenes: AiSceneUsage[];
}

export interface AiUsageStats {
  total_uses: number;
  active_users: number;
  daily_uses: number;
  credit_uses: number;
  unlimited_uses: number;
  rows: AiUsageRow[];
  total_rows: number;
}

export const AI_USAGE_SCENE_OPTIONS = [
  { value: 'history', label: '历史汇总（未分场景）' },
  { value: 'analyze-barrage', label: '弹幕分析' },
  { value: 'analyze-board', label: '白板分析' },
  { value: 'analyze-text', label: '文本可视化' },
  { value: 'generate-courseware-outline', label: '课程大纲' },
  { value: 'generate-ppt-outline', label: 'PPT 大纲' },
  { value: 'generate-ppt-image', label: 'PPT 配图' },
  { value: 'generate-quiz-questions', label: 'AI 出题' },
  { value: 'generate-storyboard', label: '故事板生成' },
  { value: 'generate-visual-image', label: 'AI 文生图' },
  { value: 'generate-visual-video', label: 'AI 视频生成' },
  { value: 'generate-vocab-cards', label: '词卡生成' },
  { value: 'parse-seat-chart-markers', label: '座位标记识别' },
  { value: 'parse-seat-layout-image', label: '座位布局识别' },
  { value: 'recommend-learning', label: '学习路径推荐' },
  { value: 'remove-background', label: '图片抠图' },
  { value: 'other', label: '其他（旧版调用）' },
] as const;

export function aiUsageSceneLabel(scene: string): string {
  return AI_USAGE_SCENE_OPTIONS.find(option => option.value === scene)?.label ?? scene;
}

/** Daily remaining is calculated across every scene for that user and day. */
export function formatDailyQuota(dailyLimit: number | null, dailyUsed: number): string {
  const limit = dailyLimit ?? REGISTERED_DEFAULT_AI_DAILY_LIMIT;
  if (limit < 0) return `不限 · 已用 ${dailyUsed}`;
  return `${dailyUsed}/${limit} · 剩余 ${Math.max(0, limit - dailyUsed)}`;
}

function safeCount(value: unknown): number {
  const count = Number(value ?? 0);
  return Number.isFinite(count) ? count : 0;
}

export function normalizeAiUsageStats(value: unknown): AiUsageStats {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    total_uses: safeCount(data['total_uses']),
    active_users: safeCount(data['active_users']),
    daily_uses: safeCount(data['daily_uses']),
    credit_uses: safeCount(data['credit_uses']),
    unlimited_uses: safeCount(data['unlimited_uses']),
    rows: Array.isArray(data['rows']) ? data['rows'] as AiUsageRow[] : [],
    total_rows: safeCount(data['total_rows']),
  };
}
