import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from '@/lib/router-compat';
import { supabase } from '@/integrations/supabase/client';
import { retryRead } from '@/lib/student-route';
import { suggestNames, normalizeLookupName } from '@/lib/team-lookup';
import { findSeatByName, findGroupByName, type SeatLookupPayload, type SeatLookupEntry } from '@/lib/seat-lookup';
import { spokenSeatLabel } from '@/lib/seat-speech';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, MapPin } from 'lucide-react';

const collator = (() => { try { return new Intl.Collator('zh-Hans-CN-u-co-pinyin'); } catch { return null; } })();

export default function SeatLookupPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [payload, setPayload] = useState<SeatLookupPayload | null>(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [searched, setSearched] = useState(false);
  const [mySeat, setMySeat] = useState<SeatLookupEntry | null>(null);
  const [showSuggest, setShowSuggest] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const mineRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  const namePool = useMemo(() => {
    const names = Array.from(new Set((payload?.entries || []).map(e => e.name.trim()).filter(Boolean)));
    return names.sort((a, b) => (collator ? collator.compare(a, b) : a.localeCompare(b)));
  }, [payload]);
  const suggestions = useMemo(() => suggestNames(namePool, name), [namePool, name]);

  useEffect(() => {
    if (!showSuggest) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setShowSuggest(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [showSuggest]);

  useEffect(() => {
    try { const saved = localStorage.getItem('team_lookup_name'); if (saved) setName(saved); } catch { /* private mode */ }
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    (async () => {
      const { data, error: err } = await retryRead(() => supabase.rpc('get_teamwork_session_for_student', { p_session_id: sessionId } as any));
      const d = data as any;
      if (err || !d || d.type !== 'seats' || !d.data?.entries) {
        setError(err ? '网络不稳定，请稍后刷新重试' : '未找到该座位表');
        setLoading(false);
        return;
      }
      setPayload(d.data as SeatLookupPayload);
      setTitle(d.title);
      setLoading(false);
    })();
  }, [sessionId]);

  useEffect(() => {
    if (mySeat) resultRef.current?.scrollIntoView({ block: 'start' });
  }, [mySeat]);

  const runSearch = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    try { localStorage.setItem('team_lookup_name', trimmed); } catch { /* private mode */ }
    const found = findSeatByName(payload, trimmed);
    setMySeat(found);
    setSearched(true);
    setShowSuggest(false);
    if (found) speakSeat(found.label);
  };
  const pickName = (picked: string) => { setName(picked); runSearch(picked); };
  // Must run inside the tap handler: iOS/WeChat only allow speech from a user gesture.
  const speakSeat = (label: string) => {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      synth.cancel();
      // WeChat/iOS sometimes leave the engine paused after cancel().
      try { synth.resume(); } catch { /* ignore */ }
      // 行 must be read háng, not xíng: speak the homophone-only copy.
      const u = new SpeechSynthesisUtterance(`你的座位是，${spokenSeatLabel(label)}`);
      u.lang = 'zh-CN';
      u.rate = 0.9;
      synth.speak(u);
    } catch { /* speech unsupported */ }
  };

  if (loading) return <div className="min-h-[100dvh] flex items-center justify-center bg-background text-muted-foreground">加载中...</div>;
  if (error || !payload) return <div className="min-h-[100dvh] flex items-center justify-center bg-background"><p className="text-destructive">{error}</p></div>;

  const closed = new Set(payload.closed);
  const colAisles = payload.colAisles || [];
  const rowAisles = payload.rowAisles || [];
  const visCol = (c: number) => c + colAisles.filter(a => c > a).length;
  const visRow = (r: number) => r + rowAisles.filter(a => r > a).length;
  const doorLeft = !payload.doorOnRight;
  const totalCols = payload.cols + colAisles.length;
  // Fit the whole room into the phone width: fewer name chars and smaller text as columns grow.
  const nameChars = totalCols > 12 ? 1 : totalCols > 8 ? 2 : 3;
  const cellFont = totalCols > 12 ? 9 : 10;

  return (
    <div className="min-h-[100dvh] bg-background px-3 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:p-8">
      <div className="max-w-md mx-auto w-full min-w-0">
        <h1 className="text-xl font-bold text-foreground text-center mb-1">{title || '查询我的座位'}</h1>
        <p className="text-sm text-muted-foreground text-center mb-6">共 {namePool.length} 人，输入姓氏后点选你的名字</p>

        <div ref={boxRef} className="relative mb-6">
          <div className="flex gap-2">
            <Input
              placeholder="输入姓氏，如「李」"
              value={name}
              onChange={e => { setName(e.target.value); setShowSuggest(true); setSearched(false); }}
              onFocus={() => setShowSuggest(true)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  if (showSuggest && suggestions.length === 1) pickName(suggestions[0]);
                  else runSearch(name);
                } else if (e.key === 'Escape') setShowSuggest(false);
              }}
              autoComplete="off"
              className="flex-1"
              aria-label="姓名"
            />
            <Button onClick={() => runSearch(name)} className="gap-1.5"><Search className="w-4 h-4" /> 查询</Button>
          </div>
          {showSuggest && suggestions.length > 0 && (
            <div role="listbox" aria-label="候选姓名" className="absolute left-0 right-0 top-full mt-1 z-20 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover p-2 shadow-lg">
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map(n => (
                  <button key={n} type="button" role="option" aria-selected={normalizeLookupName(n) === normalizeLookupName(name)}
                    onClick={() => pickName(n)}
                    className="px-3 py-1.5 rounded-full text-sm border border-border bg-muted text-foreground active:bg-primary active:text-primary-foreground hover:border-primary">
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          {showSuggest && name.trim() && suggestions.length === 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-lg border border-border bg-popover p-3 text-center text-sm text-muted-foreground shadow-lg">
              名单里没有含「{name.trim()}」的名字
            </div>
          )}
        </div>

        {searched && !mySeat && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-center text-sm text-destructive mb-6">
            座位表里没有「{name.trim()}」，请确认姓名或询问老师
          </div>
        )}

        {searched && mySeat && (
          <div ref={resultRef} className="scroll-mt-3 rounded-xl border-2 border-primary bg-primary/5 p-5 mb-4 text-center">
            <div className="text-sm text-muted-foreground mb-1">{mySeat.name} 的座位</div>
            <div className="flex items-center justify-center gap-2 text-xl font-bold text-primary min-w-0">
              <MapPin className="w-6 h-6 shrink-0" /><span className="break-words min-w-0">{mySeat.label}</span>
            </div>
            {canSpeak && <button type="button" onClick={() => speakSeat(mySeat.label)}
              className="mt-3 px-4 py-1.5 rounded-full text-sm border border-primary/30 text-primary bg-background active:bg-primary/10">
              🔊 再听一遍
            </button>}
          </div>
        )}

        {searched && mySeat && (() => {
          const g = findGroupByName(payload.groups, mySeat.name);
          if (!g) return null;
          const unit = payload.groupKind === 'team' ? '队' : '组';
          const leaderWord = payload.groupKind === 'team' ? '队长' : '组长';
          return (
            <div className="rounded-xl border border-border bg-card p-4 mb-4">
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <span className="min-w-0 break-all text-lg font-bold text-foreground">{g.name}</span>
                <span className="shrink-0 pl-2 text-xs text-muted-foreground">共 {g.members.length} 人</span>
              </div>
              {g.leader && <div className="text-sm text-muted-foreground mb-2">{leaderWord}：<span className="text-foreground font-medium">⭐ {g.leader}</span></div>}
              <div className="text-xs text-muted-foreground mb-1.5">同{unit}成员</div>
              <div className="flex flex-wrap gap-1.5">
                {g.members.map(m => (
                  <span key={m} className={`px-2.5 py-1 rounded-full text-sm border ${normalizeLookupName(m) === normalizeLookupName(mySeat.name) ? 'bg-primary text-primary-foreground border-primary font-semibold' : 'bg-muted text-foreground border-border'}`}>
                    {m === g.leader ? '⭐ ' : ''}{m}
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="rounded-xl border border-border bg-card p-2 sm:p-3">
          {!!payload.zones?.length && <div className="flex flex-wrap gap-2 mb-3 text-xs text-muted-foreground">{payload.zones.map((z, i) => <span key={`${z.name}-${i}`} className="break-all">{i + 1}. {z.name} · {z.className}</span>)}</div>}
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
            <span>{doorLeft ? '🚪 门' : '🪟 窗'}</span>
            <span className="px-6 py-1 rounded-md bg-primary/10 text-primary border border-primary/20 font-medium">讲台</span>
            <span>{doorLeft ? '🪟 窗' : '🚪 门'}</span>
          </div>
          <div className="w-full">
            <div className="grid w-full"
              style={{ gridTemplateColumns: `repeat(${totalCols}, minmax(0, 1fr))`, gap: totalCols > 12 ? 2 : 4 }}>
              {payload.cells.flatMap((row, r) => row.map((n, c) => {
                const isMine = !!mySeat && mySeat.r === r && mySeat.c === c;
                const isClosed = closed.has(`${r}-${c}`);
                const inZone = payload.zones?.some(z => r >= z.rowStart && r <= z.rowEnd && c >= z.colStart && c <= z.colEnd);
                return (
                  <div key={`${r}-${c}`} ref={isMine ? mineRef : undefined}
                    className={`aspect-square min-w-0 max-h-9 overflow-hidden rounded-sm leading-none flex items-center justify-center whitespace-nowrap border ${
                      isMine ? 'bg-primary text-primary-foreground border-primary font-bold ring-2 ring-primary/40'
                        : isClosed ? 'border-dashed border-border/50 bg-transparent'
                          : inZone ? 'bg-accent text-accent-foreground border-primary/30' : n ? 'bg-muted text-muted-foreground border-border' : 'bg-background border-border/60'}`}
                    style={{ gridRow: visRow(r) + 1, gridColumn: visCol(c) + 1, fontSize: cellFont }}>
                    {isMine ? '我' : n ? n.slice(0, nameChars) : ''}
                  </div>
                );
              }))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
