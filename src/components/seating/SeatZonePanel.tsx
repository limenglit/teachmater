import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Pencil, RefreshCw, LayoutGrid, Check, X } from 'lucide-react';
import { fetchClassLibrary } from '@/lib/class-library-fetch';
import { useAuth } from '@/contexts/AuthContext';
import type { Student } from '@/hooks/useStudentStore';
import { buildStudentsFromClasses } from '@/lib/seat-roster-merge';
import { autoFillZone, zoneAt, zoneCells, zoneContains, validateZones, type SeatZone, type ZoneOrder } from '@/lib/seat-zones';
import { toast } from 'sonner';

interface ZoneClass { id: string; name: string; collegeName: string; students: Student[] }
interface Props {
  rows: number; cols: number; doorOnRight: boolean; disabled: Set<string>;
  zones: SeatZone[]; students: Student[]; onChange: (zones: SeatZone[]) => void;
  onArrange: () => void;
  /** Main-canvas selection: the panel hands the seat chart a controller while canvas mode is on. */
  onCanvasSelect?: (ctl: CanvasZoneSelect | null) => void;
}
export interface CanvasZoneSelect { draft: SeatZone; begin: (r: number, c: number, toggle: boolean) => void; move: (r: number, c: number) => void; end: () => void; exit: () => void }
const orders: { value: ZoneOrder; label: string }[] = [
  { value: 'horizontal', label: '名单顺序·逐行' }, { value: 'horizontalS', label: '横向蛇形' },
  { value: 'verticalS', label: '纵向蛇形' }, { value: 'studentNo', label: '学号顺序' },
  { value: 'pinyin', label: '姓名拼音' }, { value: 'stroke', label: '姓氏笔画' },
];

export default function SeatZonePanel({ rows, cols, doorOnRight, disabled, zones, students, onChange, onArrange, onCanvasSelect }: Props) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ZoneClass[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState('');
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');
  const [bindingChanged, setBindingChanged] = useState(false);
  const [order, setOrder] = useState<ZoneOrder>('horizontal');
  const [bounds, setBounds] = useState({ r1: 1, r2: Math.min(3, rows), c1: 1, c2: cols });
  const [selecting, setSelecting] = useState(false);
  const [canvasMode, setCanvasMode] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const startRef = useRef<{ r: number; c: number } | null>(null);
  const reload = async () => {
    if (!user) { setLoadError('登录后可绑定我的班级库'); return; }
    setLoading(true); setLoadError('');
    try {
      const data = await fetchClassLibrary();
      setClasses(data.classes.map(c => {
        const collegeName = data.colleges.find(col => col.id === c.college_id)?.name || '';
        return { id: c.id, name: c.name, collegeName, students: buildStudentsFromClasses([{
          className: c.name, collegeName,
          students: data.classStudents.filter(s => s.class_id === c.id).map(s => ({ name: s.name, ...(s.student_number ? { studentNumber: s.student_number } : {}) })),
        }], { dedupe: false }) };
      }));
    } catch { setLoadError('班级库加载失败，请重试'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, [user?.id]);
  const displayCol = (physical: number) => doorOnRight ? cols - physical : physical + 1;
  const selectedClass = classes.find(c => c.id === classId);
  const previous = zones.find(z => z.id === editing);
  const draft: SeatZone = {
    id: editing || 'draft', name: name.trim() || `${String.fromCharCode(65 + zones.length)}区`,
    rowStart: bounds.r1 - 1, rowEnd: bounds.r2 - 1,
    colStart: doorOnRight ? cols - bounds.c2 : bounds.c1 - 1,
    colEnd: doorOnRight ? cols - bounds.c1 : bounds.c2 - 1,
    classId, className: selectedClass?.name || previous?.className || '', order,
    students: previous && !bindingChanged ? previous.students : selectedClass?.students || [],
    ...(added.length ? { added } : {}), ...(removed.length ? { removed } : {}),
  };
  /** Ctrl/⌘-click: toggle one seat in or out of the draft zone. */
  const toggleCell = (r: number, c: number) => {
    const key = `${r}-${c}`;
    const inRect = r >= draft.rowStart && r <= draft.rowEnd && c >= draft.colStart && c <= draft.colEnd;
    if (inRect) setRemoved(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    else setAdded(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };
  const capacity = zoneCells(draft, disabled).length;
  const errors = validateZones(zones, rows, cols, disabled);
  const reset = () => { setEditing(''); setName(''); setClassId(''); setSelecting(false); setCanvasMode(false); setBindingChanged(false); setAdded([]); setRemoved([]); };
  const save = () => {
    // Keep explicitly disambiguated names/metadata already present in this plan.
    const members = draft.students.map(s => {
      const matches = students.filter(current => s.studentNumber
        ? current.studentNumber === s.studentNumber && (current.name === s.name || current.name.startsWith(`${s.name}-`)) && (!current.organization || current.organization === s.organization)
        : current.name === s.name && (!current.organization || current.organization === s.organization));
      return matches.length === 1 && matches[0] ? { ...s, ...matches[0] } : s;
    });
    const saved = { ...draft, id: editing || crypto.randomUUID(), students: members };
    const next = editing ? zones.map(z => z.id === editing ? saved : z) : [...zones, saved];
    const problems = validateZones(next, rows, cols, disabled);
    if (problems.length) { toast.error(problems[0]); return; }
    onChange(next); reset();
  };
  const edit = (z: SeatZone) => {
    setEditing(z.id); setName(z.name); setClassId(z.classId); setOrder(z.order); setBindingChanged(false); setAdded(z.added || []); setRemoved(z.removed || []);
    const cc = [displayCol(z.colStart), displayCol(z.colEnd)];
    setBounds({ r1: z.rowStart + 1, r2: z.rowEnd + 1, c1: Math.min(...cc), c2: Math.max(...cc) });
  };
  const setSelection = (r: number, c: number) => {
    const start = startRef.current;
    if (!start) return;
    setAdded([]); setRemoved([]);
    setBounds({ r1: Math.min(start.r, r) + 1, r2: Math.max(start.r, r) + 1,
      c1: Math.min(displayCol(start.c), displayCol(c)), c2: Math.max(displayCol(start.c), displayCol(c)) });
  };
  const fill = () => {
    const extra = autoFillZone(draft, zones, draft.students.length, rows, cols, disabled);
    if (!extra.length) { toast.error('附近没有可补足的空闲座位'); return; }
    setRemoved(prev => prev.filter(k => !extra.includes(k)));
    setAdded(prev => [...prev, ...extra.filter(k => !prev.includes(k) && !removed.includes(k))]);
    if (extra.length < draft.students.length - capacity) toast.warning(`仅找到${extra.length}个空闲座位，仍需调整`);
    else toast.success(`已就近补足${extra.length}座`);
  };
  const draftKey = JSON.stringify(draft);
  useEffect(() => {
    if (!onCanvasSelect) return;
    onCanvasSelect(canvasMode ? {
      draft,
      begin: (r, c, toggle) => { if (toggle) { toggleCell(r, c); return; } startRef.current = { r, c }; setSelection(r, c); },
      move: (r, c) => setSelection(r, c),
      end: () => { startRef.current = null; },
      exit: () => setCanvasMode(false),
    } : null);
  }, [canvasMode, draftKey]);
  useEffect(() => () => onCanvasSelect?.(null), []);
  return (
    <section aria-label="会场分区" className="my-4 border-y border-border py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><LayoutGrid className="w-4 h-4" />会场分区</h3>
        <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading} className="gap-1"><RefreshCw className={loading ? 'animate-spin' : ''} />刷新班级</Button>
      </div>
      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm space-y-1 flex-1 min-w-36">区域名称<Input aria-label="区域名称" value={name} placeholder={`${String.fromCharCode(65 + zones.length)}区`} onChange={e => setName(e.target.value)} /></label>
        <label className="text-sm space-y-1 flex-1 min-w-40">绑定班级<select aria-label="绑定班级" className="block w-full h-10 border border-input rounded-md bg-background px-2" value={classId} onChange={e => { setClassId(e.target.value); setBindingChanged(true); }}>
          <option value="">选择班级</option>
          {previous && !classes.some(c => c.id === previous.classId) && <option value={previous.classId}>{previous.className}（已保存名单）</option>}
          {classes.map(c => <option key={c.id} value={c.id}>{c.collegeName} · {c.name}（{c.students.length}人）</option>)}
        </select></label>
        <label className="text-sm space-y-1">区内顺序<select aria-label="区内顺序" className="block h-10 border border-input rounded-md bg-background px-2" value={order} onChange={e => setOrder(e.target.value as ZoneOrder)}>{orders.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {([{ key: 'r1', label: '起始行', max: rows }, { key: 'r2', label: '结束行', max: rows }, { key: 'c1', label: '起始列', max: cols }, { key: 'c2', label: '结束列', max: cols }] as const).map(b => <label key={b.key} className="text-sm space-y-1">{b.label}<Input aria-label={b.label} type="number" min={1} max={b.max} value={bounds[b.key]} onChange={e => setBounds(prev => ({ ...prev, [b.key]: Math.max(1, Math.min(b.max, Math.floor(Number(e.target.value) || 1))) }))} className="w-20" /></label>)}
        <Button variant={selecting ? 'default' : 'outline'} size="sm" aria-pressed={selecting} onClick={() => setSelecting(!selecting)}><LayoutGrid />缩略图框选</Button>
        {onCanvasSelect && <Button variant={canvasMode ? 'default' : 'outline'} size="sm" aria-pressed={canvasMode} onClick={() => setCanvasMode(v => !v)}><LayoutGrid />{canvasMode ? '完成框选' : '在座位图上框选'}</Button>}
        <span className={draft.students.length > capacity ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{draft.students.length}人 / {capacity}座{draft.students.length > capacity ? ` · 缺${draft.students.length - capacity}座` : ''}</span>
        {draft.students.length > capacity && <Button variant="outline" size="sm" onClick={fill}>自动补足</Button>}
        <Button onClick={save} disabled={!classId || loading} size="sm">{editing ? <Check /> : <Plus />}{editing ? '保存区域' : '添加区域'}</Button>
        {editing && <Button variant="ghost" size="sm" onClick={reset}><X />取消编辑</Button>}
      </div>
      {selecting && <div className="space-y-2">
        <div className="flex justify-between text-xs text-muted-foreground"><span>讲台侧 · 第1行</span><span>第1列在{doorOnRight ? '右' : '左'}侧</span></div>
        <p className="text-xs text-muted-foreground">拖动框选矩形区域；按住 Ctrl（Mac 按 ⌘）单击座位可增选或移除单个座位{added.length || removed.length ? `（已增选${added.length}座、移除${removed.length}座）` : ''}</p>
        <div className="grid gap-0.5 touch-none select-none" role="grid" aria-label="区域框选座位图" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          onPointerDown={e => {
            const target = (e.target as HTMLElement).closest<HTMLElement>('[data-zone-cell]');
            if (!target) return;
            const r = Number(target.dataset['r']); const c = Number(target.dataset['c']);
            if (e.ctrlKey || e.metaKey) { toggleCell(r, c); e.preventDefault(); return; }
            startRef.current = { r, c }; setSelection(r, c);
            e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
          }}
          onPointerMove={e => {
            if (!startRef.current) return;
            const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-zone-cell]');
            if (target) setSelection(Number(target.dataset['r']), Number(target.dataset['c']));
          }} onPointerUp={() => { startRef.current = null; }} onPointerCancel={() => { startRef.current = null; }}>
          {Array.from({ length: rows * cols }, (_, i) => {
            const r = Math.floor(i / cols); const c = i % cols; const zone = zoneAt(zones, r, c);
            const picked = zoneContains(draft, r, c);
            return <div key={i} data-zone-cell data-r={r} data-c={c} title={`第${r + 1}行第${displayCol(c)}列${zone ? ` · ${zone.name}` : ''}`} className={`min-w-0 h-5 border rounded-sm ${disabled.has(`${r}-${c}`) ? 'bg-destructive/10 border-destructive/30' : picked ? 'bg-primary/20 border-primary' : zone ? 'bg-accent border-primary/30' : 'bg-muted border-border'}`} />;
          })}
        </div>
      </div>}
      <div className="divide-y divide-border">
        {zones.map(z => {
          const available = zoneCells(z, disabled).length;
          return <div key={z.id} className="flex flex-wrap gap-2 items-center py-3">
            <div className="min-w-0 flex-1"><div className="font-medium break-all">{z.name} · {z.className}</div><div className="text-xs text-muted-foreground">第{z.rowStart + 1}–{z.rowEnd + 1}行 · 第{Math.min(displayCol(z.colStart), displayCol(z.colEnd))}–{Math.max(displayCol(z.colStart), displayCol(z.colEnd))}列{z.added?.length ? ` · 增选${z.added.length}座` : ''}{z.removed?.length ? ` · 移除${z.removed.length}座` : ''} · {orders.find(o => o.value === z.order)?.label}</div></div>
            <span className={`text-sm ${z.students.length > available ? 'text-destructive' : 'text-muted-foreground'}`}>{z.students.length}人 / {available}座</span>
            <Button size="icon" variant="ghost" title={`编辑${z.name}`} aria-label={`编辑${z.name}`} onClick={() => edit(z)}><Pencil /></Button>
            <Button size="icon" variant="ghost" title={`删除${z.name}`} aria-label={`删除${z.name}`} onClick={() => { onChange(zones.filter(v => v.id !== z.id)); if (editing === z.id) reset(); }}><Trash2 /></Button>
          </div>;
        })}
      </div>
      {errors.length > 0 && <div role="alert" className="text-sm text-destructive space-y-1">{errors.map(e => <p key={e}>{e}</p>)}</div>}
      <Button onClick={onArrange} disabled={!zones.length || errors.length > 0} className="gap-2"><Check />按区域排座（{zones.reduce((sum, z) => sum + z.students.length, 0)}人）</Button>
    </section>
  );
}