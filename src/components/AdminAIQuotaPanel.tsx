import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from '@/hooks/use-toast';
import { Loader2, Save, Search, Cpu, Activity, Settings2 } from 'lucide-react';
import { REGISTERED_DEFAULT_AI_DAILY_LIMIT } from '@/lib/ai-default-limit';
import AdminPagination, { paginate } from '@/components/admin/AdminPagination';
import AdminAIUsageStats from '@/components/AdminAIUsageStats';

interface UserWithLimit {
  user_id: string;
  email: string;
  nickname: string;
  status: string;
  daily_limit: number | null;
  is_auto?: boolean;
}

function AdminAILimitsPanel() {
  const { t } = useLanguage();
  const [users, setUsers] = useState<UserWithLimit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchLimit, setBatchLimit] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [editLimit, setEditLimit] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [credits, setCredits] = useState<Record<string, { balance: number; expires_at: string | null }>>({});
  const [batchCredits, setBatchCredits] = useState<string>('');
  const [editingCreditsUser, setEditingCreditsUser] = useState<string | null>(null);
  const [editCredits, setEditCredits] = useState<string>('');
  const [editExpires, setEditExpires] = useState<string>('');

  useEffect(() => { void loadUsers(); }, []);

  const loadUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('admin_get_users_with_limits' as any);
    if (!error && data) {
      setUsers((data as any) as UserWithLimit[]);
    }
    const { data: cr } = await (supabase as any).rpc('admin_get_user_ai_credits');
    if (Array.isArray(cr)) {
      const map: Record<string, { balance: number; expires_at: string | null }> = {};
      for (const r of cr) map[r.user_id] = { balance: r.balance, expires_at: r.expires_at };
      setCredits(map);
    }
    setLoading(false);
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.toLowerCase();
    return users.filter(u => u.email.toLowerCase().includes(q) || (u.nickname && u.nickname.toLowerCase().includes(q)));
  }, [users, search]);

  const paged = useMemo(() => paginate(filtered, page, pageSize), [filtered, page, pageSize]);

  const toggleSelect = useCallback((uid: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    setSelected(prev => {
      const ids = paged.map(u => u.user_id);
      const allSelected = ids.every(id => prev.has(id));
      return allSelected ? new Set() : new Set(ids);
    });
  }, [paged]);

  const handleBatchSet = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) { toast({ title: t('admin.aiQuota.selectUsers'), variant: 'destructive' }); return; }
    const limit = parseInt(batchLimit);
    if (isNaN(limit)) return;
    setSaving(true);
    const { error } = await supabase.rpc('admin_set_ai_limits' as any, { p_user_ids: ids, p_daily_limit: limit } as any);
    setSaving(false);
    if (error) {
      toast({ title: t('admin.aiQuota.setFailed'), description: error.message, variant: 'destructive' });
    } else {
      toast({ title: t('admin.aiQuota.setSuccess') });
      setUsers(prev => prev.map(u => ids.includes(u.user_id) ? { ...u, daily_limit: limit, is_auto: false } : u));
      setSelected(new Set());
      setBatchLimit('');
    }
  };

  const handleIndividualSet = async (userId: string) => {
    const limit = parseInt(editLimit);
    if (isNaN(limit)) return;
    setSaving(true);
    const { error } = await supabase.rpc('admin_set_ai_limits' as any, { p_user_ids: [userId], p_daily_limit: limit } as any);
    setSaving(false);
    if (error) {
      toast({ title: t('admin.aiQuota.setFailed'), description: error.message, variant: 'destructive' });
    } else {
      toast({ title: t('admin.aiQuota.setSuccess') });
      setUsers(prev => prev.map(u => u.user_id === userId ? { ...u, daily_limit: limit, is_auto: false } : u));
      setEditingUser(null);
    }
  };

  const saveCredits = async (ids: string[], value: string, expires: string | null) => {
    const n = parseInt(value);
    if (isNaN(n) || n < 0) { toast({ title: '请输入不小于 0 的次数', variant: 'destructive' }); return false; }
    setSaving(true);
    const { error } = await (supabase as any).rpc('admin_set_ai_credits', { p_user_ids: ids, p_credits: n, p_expires_at: expires || null });
    setSaving(false);
    if (error) { toast({ title: t('admin.aiQuota.setFailed'), description: error.message, variant: 'destructive' }); return false; }
    toast({ title: t('admin.aiQuota.setSuccess') });
    setCredits(prev => { const next = { ...prev }; for (const id of ids) next[id] = { balance: n, expires_at: expires || null }; return next; });
    return true;
  };

  const handleBatchCredits = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) { toast({ title: t('admin.aiQuota.selectUsers'), variant: 'destructive' }); return; }
    if (await saveCredits(ids, batchCredits, null)) { setBatchCredits(''); setSelected(new Set()); }
  };

  const handleResetUser = async (userId: string) => {
    setSaving(true);
    const { error } = await supabase.from('user_ai_limits' as any).delete().eq('user_id', userId);
    setSaving(false);
    if (!error) {
      setUsers(prev => prev.map(u => u.user_id === userId ? { ...u, daily_limit: null, is_auto: true } : u));
      toast({ title: t('admin.aiQuota.setSuccess') });
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Cpu className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">{t('admin.aiQuota.title')}</h2>
      </div>
      <p className="text-xs text-muted-foreground">{t('admin.aiQuota.desc')}</p>
      <p className="text-xs text-muted-foreground">每日次数用完后，自动扣"总次数"（充值或管理员设置，不按天重置；未填到期日则永不过期）。</p>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
        <Input placeholder={t('admin.searchPlaceholder')} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-8 h-9" />
      </div>

      {/* Batch actions */}
      {selected.size > 0 && (
        <div className="flex items-center gap-2 p-3 bg-accent/50 rounded-lg border border-border">
          <span className="text-sm text-foreground font-medium">{t('admin.selected').replace('{0}', String(selected.size))}</span>
          <div className="flex flex-wrap gap-2 ml-auto items-center">
            <Input
              type="number" min={-1} value={batchLimit}
              onChange={e => setBatchLimit(e.target.value)}
              placeholder={t('admin.aiQuota.inputLimit')}
              className="w-32 h-7 text-xs"
            />
            <Button size="sm" className="h-7 text-xs gap-1" onClick={handleBatchSet} disabled={saving || !batchLimit}>
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              {t('admin.aiQuota.apply')}
            </Button>
            <Input
              type="number" min={0} value={batchCredits}
              onChange={e => setBatchCredits(e.target.value)}
              placeholder="总次数（不按天）"
              className="w-32 h-7 text-xs"
            />
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={handleBatchCredits} disabled={saving || !batchCredits}>
              设总次数
            </Button>
          </div>
        </div>
      )}

      {/* User list */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 mb-2">
          <Checkbox checked={paged.length > 0 && paged.every(u => selected.has(u.user_id))} onCheckedChange={toggleAll} />
          <span className="text-xs text-muted-foreground">{t('admin.selectAll')}</span>
        </div>
        {paged.map(u => (
          <div key={u.user_id} className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Checkbox checked={selected.has(u.user_id)} onCheckedChange={() => toggleSelect(u.user_id)} />
              <div className="flex-1 min-w-0">
                <span className="text-sm font-medium text-foreground truncate block">{u.email}</span>
                {u.nickname && <span className="text-xs text-muted-foreground">{u.nickname}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 ml-3">
              {editingUser === u.user_id ? (
                <>
                  <Input
                    type="number" min={-1} value={editLimit}
                    onChange={e => setEditLimit(e.target.value)}
                    className="w-20 h-7 text-xs text-center"
                    autoFocus
                  />
                  <Button size="sm" className="h-7 text-xs" onClick={() => handleIndividualSet(u.user_id)} disabled={saving}>
                    {t('admin.aiQuota.apply')}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingUser(null)}>✕</Button>
                </>
              ) : (
                <>
                  <span data-testid="ai-daily-limit" className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {(() => {
                      const limit = u.daily_limit ?? REGISTERED_DEFAULT_AI_DAILY_LIMIT;
                      const text = limit === -1 ? t('sysconfig.unlimited') : `${limit} ${t('sysconfig.perDay')}`;
                      return u.daily_limit == null || u.is_auto ? `${text}（${t('admin.aiQuota.noLimit')}）` : text;
                    })()}
                  </span>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setEditingUser(u.user_id); setEditLimit(String(u.daily_limit ?? '')); }}>
                    {t('admin.aiQuota.individual')}
                  </Button>
                  {u.daily_limit != null && !u.is_auto && (
                    <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => handleResetUser(u.user_id)}>
                      {t('admin.aiQuota.reset')}
                    </Button>
                  )}
                </>
              )}
              {editingCreditsUser === u.user_id ? (
                <>
                  <Input type="number" min={0} value={editCredits} onChange={e => setEditCredits(e.target.value)} className="w-20 h-7 text-xs text-center" aria-label="总次数" autoFocus />
                  <Input type="date" value={editExpires} onChange={e => setEditExpires(e.target.value)} className="w-36 h-7 text-xs" aria-label="到期日" />
                  <Button size="sm" className="h-7 text-xs" disabled={saving} onClick={async () => { if (await saveCredits([u.user_id], editCredits, editExpires || null)) setEditingCreditsUser(null); }}>
                    {t('admin.aiQuota.apply')}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingCreditsUser(null)}>✕</Button>
                </>
              ) : (
                <>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-accent text-foreground" title={credits[u.user_id]?.expires_at ? `${credits[u.user_id]?.expires_at} 到期` : '永不过期'}>
                    总 {credits[u.user_id]?.balance ?? 0} 次
                  </span>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setEditingCreditsUser(u.user_id); setEditCredits(String(credits[u.user_id]?.balance ?? 0)); setEditExpires(credits[u.user_id]?.expires_at ?? ''); }}>
                    设总次数
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
        <AdminPagination
          total={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={size => { setPageSize(size); setPage(1); }}
        />
      </div>
    </div>
  );
}

export default function AdminAIQuotaPanel() {
  const [view, setView] = useState<'stats' | 'limits'>('stats');

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-border pb-2" aria-label="AI 算力管理视图">
        <Button size="sm" variant={view === 'stats' ? 'default' : 'ghost'} className="gap-1 text-xs" onClick={() => setView('stats')}>
          <Activity className="h-3.5 w-3.5" />消耗统计
        </Button>
        <Button size="sm" variant={view === 'limits' ? 'default' : 'ghost'} className="gap-1 text-xs" onClick={() => setView('limits')}>
          <Settings2 className="h-3.5 w-3.5" />额度配置
        </Button>
      </div>
      {view === 'stats' ? <AdminAIUsageStats /> : <AdminAILimitsPanel />}
    </div>
  );
}
