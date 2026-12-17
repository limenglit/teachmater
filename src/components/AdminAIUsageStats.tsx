import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, CalendarDays, Cpu, Loader2, RefreshCw, Search, Users, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AdminPagination from '@/components/admin/AdminPagination';
import {
  AI_USAGE_SCENE_OPTIONS,
  aiUsageSceneLabel,
  formatDailyQuota,
  normalizeAiUsageStats,
  type AiUsageStats,
} from '@/lib/ai-usage-stats';

const EMPTY_STATS: AiUsageStats = {
  total_uses: 0,
  active_users: 0,
  daily_uses: 0,
  credit_uses: 0,
  unlimited_uses: 0,
  rows: [],
  total_rows: 0,
};

interface Filters {
  startDate: string;
  endDate: string;
  search: string;
  scene: string;
}

function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

const INITIAL_FILTERS: Filters = {
  startDate: utcToday(),
  endDate: utcToday(),
  search: '',
  scene: '',
};

export default function AdminAIUsageStats() {
  const [draft, setDraft] = useState<Filters>(INITIAL_FILTERS);
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [stats, setStats] = useState<AiUsageStats>(EMPTY_STATS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSeq = useRef(0);

  const loadStats = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('admin_get_ai_usage_stats' as any, {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_search: filters.search.trim(),
      p_scene: filters.scene,
      p_page: page,
      p_page_size: pageSize,
    } as any);
    if (seq !== requestSeq.current) return;
    if (rpcError) {
      setError('统计读取失败，请稍后重试。');
    } else {
      setStats(normalizeAiUsageStats(data));
    }
    setLoading(false);
  }, [filters, page, pageSize]);

  useEffect(() => { void loadStats(); }, [loadStats]);

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.startDate || !draft.endDate || draft.startDate > draft.endDate) {
      setError('请选择有效的开始和结束日期。');
      return;
    }
    setPage(1);
    setFilters({ ...draft, search: draft.search.trim() });
  };

  const summaryCards = [
    { label: '总消耗', value: stats.total_uses, icon: Activity, suffix: '次' },
    { label: '每日免费', value: stats.daily_uses, icon: Cpu, suffix: '次' },
    { label: '充值总次数', value: stats.credit_uses, icon: Wallet, suffix: '次' },
    { label: '活跃用户', value: stats.active_users, icon: Users, suffix: '人' },
  ];

  return (
    <section className="space-y-4" data-testid="ai-usage-stats" aria-label="AI 算力消耗统计">
      <div>
        <h2 className="text-sm font-semibold text-foreground">AI 算力消耗统计</h2>
        <p className="mt-1 text-xs text-muted-foreground">按用户、结算日期与使用场景查看消耗；每日免费次数按该用户当日所有场景合计。</p>
      </div>

      <form className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-4" onSubmit={applyFilters}>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />开始日期</span>
          <Input type="date" value={draft.startDate} onChange={e => setDraft(prev => ({ ...prev, startDate: e.target.value }))} className="h-9 text-xs" />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span>结束日期</span>
          <Input type="date" value={draft.endDate} onChange={e => setDraft(prev => ({ ...prev, endDate: e.target.value }))} className="h-9 text-xs" />
        </label>
        <label className="col-span-2 space-y-1 text-xs text-muted-foreground sm:col-span-1">
          <span>用户</span>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={draft.search} onChange={e => setDraft(prev => ({ ...prev, search: e.target.value }))} placeholder="邮箱或昵称" className="h-9 pl-8 text-xs" />
          </div>
        </label>
        <label className="col-span-2 space-y-1 text-xs text-muted-foreground sm:col-span-1">
          <span>使用场景</span>
          <select aria-label="使用场景" value={draft.scene} onChange={e => setDraft(prev => ({ ...prev, scene: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground">
            <option value="">全部场景</option>
            {AI_USAGE_SCENE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <div className="col-span-2 flex flex-wrap justify-end gap-2 sm:col-span-4">
          <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setDraft(INITIAL_FILTERS); setPage(1); setFilters(INITIAL_FILTERS); }}>查看今天</Button>
          <Button type="submit" size="sm" className="h-8 gap-1 text-xs"><Search className="h-3.5 w-3.5" />查询统计</Button>
          <Button type="button" variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => void loadStats()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />刷新
          </Button>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {summaryCards.map(card => (
          <div key={card.label} className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><card.icon className="h-3.5 w-3.5" />{card.label}</div>
            <div className="mt-2 text-xl font-semibold text-foreground" data-testid={`usage-summary-${card.label}`}>{card.value}<span className="ml-1 text-xs font-normal text-muted-foreground">{card.suffix}</span></div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>共 {stats.total_rows} 条“用户 × 日期”记录{stats.unlimited_uses > 0 ? ` · 不限额度消耗 ${stats.unlimited_uses} 次` : ''}</span>
        <span>升级前的消耗归入“历史汇总”，不推算具体场景。</span>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          {error} <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={() => void loadStats()}>重试</Button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : stats.rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">该条件下暂无算力消耗记录</div>
      ) : (
        <div className="space-y-2">
          {stats.rows.map(row => (
            <article key={`${row.user_id}-${row.used_on}`} className="rounded-lg border border-border bg-card p-3" data-testid="ai-usage-row">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{row.email}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{row.nickname || '未设置昵称'} · {row.used_on}</div>
                </div>
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">合计 {row.total_used} 次</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-md bg-accent/50 px-2 py-1.5"><span className="block text-muted-foreground">每日免费</span><span className="mt-0.5 block font-medium text-foreground">{formatDailyQuota(row.daily_limit, row.daily_used)}</span></div>
                <div className="rounded-md bg-accent/50 px-2 py-1.5"><span className="block text-muted-foreground">充值总次数</span><span className="mt-0.5 block font-medium text-foreground">{row.credit_used} 次</span></div>
                <div className="rounded-md bg-accent/50 px-2 py-1.5"><span className="block text-muted-foreground">不限额度</span><span className="mt-0.5 block font-medium text-foreground">{row.unlimited_used} 次</span></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {row.scenes.map(scene => (
                  <span key={scene.scene} className="rounded-full border border-border px-2 py-1 text-xs text-foreground">
                    {aiUsageSceneLabel(scene.scene)} <strong>{scene.total_used}</strong> 次
                    <span className="ml-1 text-muted-foreground">（免费 {scene.daily_used} / 总次数 {scene.credit_used}{scene.unlimited_used > 0 ? ` / 不限 ${scene.unlimited_used}` : ''}）</span>
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      <AdminPagination total={stats.total_rows} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
    </section>
  );
}
