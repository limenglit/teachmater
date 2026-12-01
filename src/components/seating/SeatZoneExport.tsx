import { useId, useMemo, useState } from 'react';
import { Archive, ChevronDown, FileText, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { planZonePrint } from '@/lib/seat-zone-print';
import { buildClassroomSeatIndex, type ClassroomIndexLabelMode } from '@/lib/seat-index';
import type { SeatZone } from '@/lib/seat-zones';
import type { Student } from '@/hooks/useStudentStore';

interface Props {
  zones: SeatZone[];
  seats: (string | null)[][];
  closed: ReadonlySet<string>;
  rows: number;
  cols: number;
  doorOnRight: boolean;
  title: string;
  students: Student[];
  labelMode: ClassroomIndexLabelMode;
}
export default function SeatZoneExport(props: Props) {
  const [open, setOpen] = useState(false);
  const [groupBy, setGroupBy] = useState<'zone' | 'class'>('zone');
  const [scope, setScope] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(6);
  const [printStudentNumber, setPrintStudentNumber] = useState(true);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const choices = [...new Map(props.zones.map(z => groupBy === 'zone'
    ? [z.id, `${z.name} · ${z.className}`] : [z.classId, z.className])).entries()];
  const selected = choices.some(([key]) => key === scope) ? scope : '';
  const pages = useMemo(() => planZonePrint({ ...props, groupBy, scope: selected, rowsPerPage }),
    [props.zones, props.seats, props.closed, props.rows, props.cols, groupBy, selected, rowsPerPage]);
  const people = pages.flatMap(p => p.cells).filter(c => c.name).length;
  const download = async (separate: boolean) => {
    setBusy(true);
    try {
      const numbers = new Map([...props.students, ...props.zones.flatMap(z => z.students)].map(s => [s.name, s.studentNumber]));
      const entries = buildClassroomSeatIndex(props.seats, props.closed, props.doorOnRight, numbers, props.labelMode);
      const { exportZonePDFs } = await import('@/lib/seat-zone-pdf');
      await exportZonePDFs(pages, { title: props.title.trim() || '会场座位表', cols: props.cols,
        doorOnRight: props.doorOnRight, entries, printStudentNumber }, separate);
      toast.success(separate ? '已导出独立座位表压缩包' : '已导出分区分页座位表');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败，请重试');
    } finally { setBusy(false); }
  };
  return <div className="basis-full min-w-0 border-t border-border pt-3">
    <Button variant="outline" size="sm" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen(v => !v)} className="gap-2">
      <Printer className="size-4" />分区入场座位表<ChevronDown className="size-3.5" />
    </Button>
    {open && <div id={`${id}-panel`} className="mt-3 flex flex-wrap items-end gap-3">
      <label className="flex min-w-0 flex-col gap-1 text-xs">分页依据
        <select aria-label="分区分页依据" value={groupBy} disabled={busy} onChange={e => { setGroupBy(e.target.value === 'class' ? 'class' : 'zone'); setScope(''); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          <option value="zone">按区域</option><option value="class">按班级</option>
        </select>
      </label>
      <label className="flex min-w-0 max-w-full flex-col gap-1 text-xs">导出范围
        <select aria-label="分区座位表导出范围" value={selected} disabled={busy} onChange={e => setScope(e.target.value)} className="h-9 max-w-full rounded-md border border-input bg-background px-2 text-sm">
          <option value="">全部{groupBy === 'zone' ? '区域' : '班级'}</option>
          {choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs" htmlFor={`${id}-rows`}>每页排数
        <Input id={`${id}-rows`} aria-label="分区座位表每页排数" type="number" min={1} max={8} value={rowsPerPage} disabled={busy}
          onChange={e => { const n = Number(e.target.value); setRowsPerPage(Number.isFinite(n) ? Math.max(1, Math.min(8, Math.floor(n))) : 6); }} className="h-9 w-20" />
      </label>
      <label htmlFor={`${id}-numbers`} className="flex h-9 items-center gap-2 text-xs">
        <Checkbox id={`${id}-numbers`} checked={printStudentNumber} disabled={busy} onCheckedChange={v => setPrintStudentNumber(v === true)} />打印学号
      </label>
      <Button variant="outline" size="sm" disabled={busy || !people} onClick={() => download(false)} className="h-9 gap-2">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}分页 PDF
      </Button>
      <Button variant="outline" size="sm" disabled={busy || !people} onClick={() => download(true)} className="h-9 gap-2">
        <Archive className="size-4" />独立 PDF 打包
      </Button>
      <span aria-live="polite" className="flex h-9 items-center text-xs text-muted-foreground">{new Set(pages.map(p => p.groupId)).size}{groupBy === 'zone' ? '个区域' : '个班级'} · {pages.length}页 · {people}人</span>
    </div>}
  </div>;
}