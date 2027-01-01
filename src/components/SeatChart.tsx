import { classroomCapacity, classroomExpansion, seatHealth } from '@/lib/seat-capacity';
import { SeatActionBar, SeatCapacityBanner, SeatChartExport, SeatCheckinAction, useSeatWorkflowCopy } from './seating/SeatWorkflow';
import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useStudents } from '@/contexts/StudentContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Users, LayoutGrid, ListOrdered, ArrowDownUp, ArrowLeftRight, Columns, Rows, Grid3X3, Shuffle, BookOpen, X, ArrowRightLeft, Plus, Minus, PanelLeft, QrCode, ClipboardCheck, Save, RotateCcw, Trash2, Pencil, Lock, Undo2, Redo2 } from 'lucide-react';
import { snapSeatState, pushSeatUndo, popSeatUndo, popSeatRedo, type SeatSnap } from '@/lib/seat-undo';
import ExportButtons from '@/components/ExportButtons';
import { buildClassroomSeatIndex, normalizeClassroomIndexLabelMode, CLASSROOM_INDEX_NOTES, type ClassroomIndexLabelMode } from '@/lib/seat-index';

const INDEX_LABEL_MODE_KEY = 'seat-index-label-mode';
import SeatCheckinDialog from '@/components/SeatCheckinDialog';
import SmartClassroom from '@/components/seating/SmartClassroom';
import ConferenceRoom from '@/components/seating/ConferenceRoom';
import ConcertHall from '@/components/seating/ConcertHall';
import BanquetHall from '@/components/seating/BanquetHall';
import ComputerLab from '@/components/seating/ComputerLab';
import ArtStudio from '@/components/seating/ArtStudio';
import CustomLayout from '@/components/seating/CustomLayout';
import SeatRuleComposer from '@/components/seating/SeatRuleComposer';
import { useSeatExportQr } from '@/components/seating/useSeatExportQr';
import SeatShareQR from '@/components/seating/SeatShareQR';
import { buildSeatLookupGroups } from '@/lib/seat-lookup';
import { buildSeatLookupPayload } from '@/lib/seat-lookup';
import { evaluateSeatCheckinReadiness } from '@/lib/seat-checkin-policy';

import ZoomControls, { useZoomGestures } from '@/components/seating/ZoomControls';
import { splitIntoGroups, findNextFree, getVisualRow as getVisualRowUtil, placeGroupsInLines, columnLines, rowLines } from '@/lib/seat-utils';
import { sortStudentsByStudentNo } from '@/lib/seat-student-no';
import StudentNoPreview from '@/components/seating/StudentNoPreview';
import SeatAlignmentPanel from '@/components/seating/SeatAlignmentPanel';
import { computeSegments, type SeatAlignment } from '@/lib/seat-alignment';
import { alignGridRows } from '@/lib/seat-alignment-grid';

import { toast } from 'sonner';
import {
  loadClassroomSnapshot,
  saveClassroomSnapshot,
  loadClassroomHistory,
  saveClassroomHistory,
  loadLastGroups,
  loadLastTeams,
  type ClassroomHistoryItem,
} from '@/lib/teamwork-local';
import { saveCloudSeatHistory, deleteCloudSeatHistory, renameCloudSeatHistory, notifySeatHistorySaved } from '@/lib/seat-history-cloud';
import { replaceSeatHistoryLocal } from '@/lib/teamwork-local';
import { useSeatHistoryCloud } from './seating/useSeatHistoryCloud';
import SeatHistorySelect from './seating/SeatHistorySelect';
import { showStudentDropHint, handleStudentDragLeave, clearStudentDropHint } from '@/lib/student-drop-hint';
import { deleteSeatHistoryLocal, renameSeatHistoryLocal } from '@/lib/teamwork-local';
import MultiClassRosterLoader from '@/components/seating/MultiClassRosterLoader';
import { completeSeatRoster, restoreSeatRosterStudents, restoreSeatGrid, seatedCheckinNames, classroomDraftRosterMatches, toSnapshotRoster, type SnapshotStudent } from '@/lib/seat-roster-merge';
import { getActiveClassContext, getActiveClassName, setActiveClassContext, ACTIVE_CLASS_CHANGED_EVENT, type ActiveClassContext } from '@/lib/class-context';
import { withActiveClassContext, filterHistoryByClass, readSnapshotClassContext } from '@/lib/seat-history-class';
import { seatLabelFontPx } from '@/lib/seat-label-size';
import { diffRoster, applyRosterDiffToNames, findUnseated, fillEmptySeats, describeRosterSync, type RosterRef } from '@/lib/roster-sync';
import PendingMembersPanel from '@/components/teamwork/PendingMembersPanel';
import SeatZonePanel from '@/components/seating/SeatZonePanel';
import SeatParametersPanel from '@/components/seating/SeatParametersPanel';
import SeatZoneExport from '@/components/seating/SeatZoneExport';
import type { CanvasZoneSelect } from '@/components/seating/SeatZonePanel';
const zoneColorVar = (i: number) => `var(--zone-${(i % 6) + 1})`;
const zoneLetter = (i: number) => String.fromCharCode(65 + (i % 26));
import { arrangeSeatZones, withSeatIndexZones, zoneAt, zoneContains, zoneCells, type SeatZone } from '@/lib/seat-zones';

type SceneType = 'classroom' | 'smartClassroom' | 'conference' | 'concertHall' | 'banquet' | 'computerLab' | 'artStudio' | 'customLayout';
type SeatMode = 'verticalS' | 'studentNo' | 'horizontalS' | 'groupCol' | 'groupRow' | 'smartCluster' | 'random' | 'exam';
type EntryDoorMode = 'front' | 'back' | 'both';
type StartFrom = 'door' | 'window' | 'center';
type GenderSeatPolicy = 'none' | 'alternate' | 'cluster' | 'alternateRows';
type GenderFirst = 'male' | 'female';
type GenderMarkerStyle = 'suffix' | 'badge';
type SeatGroupSource = 'auto' | 'groups' | 'teams' | 'count';
type SmartClusterStrategy = 'classic' | 'orgFrontWeighted';

const ORGANIZATION_COLOR_CLASSES = [
  'text-sky-700 dark:text-sky-300',
  'text-emerald-700 dark:text-emerald-300',
  'text-amber-700 dark:text-amber-300',
  'text-rose-700 dark:text-rose-300',
  'text-violet-700 dark:text-violet-300',
  'text-cyan-700 dark:text-cyan-300',
  'text-lime-700 dark:text-lime-300',
  'text-orange-700 dark:text-orange-300',
  'text-fuchsia-700 dark:text-fuchsia-300',
  'text-teal-700 dark:text-teal-300',
];

export default function SeatChart() {
  const { students, addStudent, replaceStudents } = useStudents();
  const [rosterLoaderOpen, setRosterLoaderOpen] = useState(false);
  // 跨班级接序排座：保留已就座学生，仅为新增名单安排剩余空位
  const [crossClassSeating, setCrossClassSeating] = useState(false);
  const { t } = useLanguage();
  const workflow = useSeatWorkflowCopy();
  const [structureOpen, setStructureOpen] = useState(true);
  const [strategyOpen, setStrategyOpen] = useState(true);

  const SCENES: { id: SceneType; label: string; desc: string }[] = [
    { id: 'classroom', label: t('scene.classroom'), desc: t('scene.classroomDesc') },
    { id: 'smartClassroom', label: t('scene.smartClassroom'), desc: t('scene.smartClassroomDesc') },
    { id: 'conference', label: t('scene.conference'), desc: t('scene.conferenceDesc') },
    { id: 'concertHall', label: t('scene.concertHall'), desc: t('scene.concertHallDesc') },
    { id: 'banquet', label: t('scene.banquet'), desc: t('scene.banquetDesc') },
    { id: 'computerLab', label: t('scene.computerLab'), desc: t('scene.computerLabDesc') },
    { id: 'artStudio', label: t('scene.artStudio'), desc: t('scene.artStudioDesc') },
    { id: 'customLayout', label: t('scene.customLayout'), desc: t('scene.customLayoutDesc') },
  ];

  const MODES: { id: SeatMode; label: string; icon: React.ReactNode; desc: string }[] = [
    { id: 'verticalS', label: t('seatMode.verticalS'), icon: <ArrowDownUp className="w-3.5 h-3.5" />, desc: t('seatMode.verticalSDesc') },
    { id: 'studentNo', label: t('seatMode.studentNo'), icon: <ListOrdered className="w-3.5 h-3.5" />, desc: t('seatMode.studentNoDesc') },
    { id: 'horizontalS', label: t('seatMode.horizontalS'), icon: <ArrowLeftRight className="w-3.5 h-3.5" />, desc: t('seatMode.horizontalSDesc') },
    { id: 'groupCol', label: t('seatMode.groupCol'), icon: <Columns className="w-3.5 h-3.5" />, desc: t('seatMode.groupColDesc') },
    { id: 'groupRow', label: t('seatMode.groupRow'), icon: <Rows className="w-3.5 h-3.5" />, desc: t('seatMode.groupRowDesc') },
    { id: 'smartCluster', label: t('seatMode.smartCluster'), icon: <Grid3X3 className="w-3.5 h-3.5" />, desc: t('seatMode.smartClusterDesc') },
    { id: 'random', label: t('seatMode.random'), icon: <Shuffle className="w-3.5 h-3.5" />, desc: t('seatMode.randomDesc') },
    { id: 'exam', label: t('seatMode.exam'), icon: <BookOpen className="w-3.5 h-3.5" />, desc: t('seatMode.examDesc') },
  ];

  const [entryDoorMode, setEntryDoorMode] = useState<EntryDoorMode>('front');
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [restoredSeatVersion, setRestoredSeatVersion] = useState(0);
  const [scene, setScene] = useState<SceneType>('classroom');
  const [rows, setRows] = useState(10);
  const [cols, setCols] = useState(8);
  const [seats, setSeats] = useState<(string | null)[][]>([]);
  const [zones, setZones] = useState<SeatZone[]>([]);
  const [zoneRosterNeedsReview, setZoneRosterNeedsReview] = useState(false);
  const [canvasZone, setCanvasZone] = useState<CanvasZoneSelect | null>(null);
  const [focusZoneId, setFocusZoneId] = useState<string | null>(null);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [exportZoneId, setExportZoneId] = useState('');
  const [recordName, setRecordName] = useState('');
  const [indexLabelMode, setIndexLabelMode] = useState<ClassroomIndexLabelMode>(() => {
    try { return normalizeClassroomIndexLabelMode(localStorage.getItem(INDEX_LABEL_MODE_KEY)); } catch { return 'rowcol'; }
  });
  const [historyItems, setHistoryItems] = useState<ClassroomHistoryItem[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState('');
  const [showAllHistoryClasses, setShowAllHistoryClasses] = useState(false);
  useSeatHistoryCloud('classroom', setHistoryItems);
  const [activeClassContext, setActiveClassContextState] = useState<ActiveClassContext>(() => getActiveClassContext());
  const [mode, setMode] = useState<SeatMode>('verticalS');
  const [groupCount, setGroupCount] = useState(4);
  const [groupSource, setGroupSource] = useState<SeatGroupSource>('auto');
  const [smartClusterStrategy, setSmartClusterStrategy] = useState<SmartClusterStrategy>('orgFrontWeighted');
  const [disabledSeats, setDisabledSeats] = useState<Set<string>>(new Set());
  const [lockedSeats, setLockedSeats] = useState<Set<string>>(new Set());
  const [undoStack, setUndoStack] = useState<SeatSnap[]>([]);
  const [redoStack, setRedoStack] = useState<SeatSnap[]>([]);
  const seatsRef = useRef<(string | null)[][]>([]);
  const disabledRef = useRef<Set<string>>(new Set());
  const lockedRef = useRef<Set<string>>(new Set());
  const [examSkipRow, setExamSkipRow] = useState(true);
  const [examSkipCol, setExamSkipCol] = useState(false);
  const [dragFrom, setDragFrom] = useState<{ r: number; c: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ r: number; c: number } | null>(null);
  const [windowOnLeft, setWindowOnLeft] = useState(true);
  // 新增：前门/后门位置设置
  type DoorPosition = 'top' | 'bottom' | 'left' | 'right';
  const [frontDoorPosition, setFrontDoorPosition] = useState<DoorPosition>('top');
  const [backDoorPosition, setBackDoorPosition] = useState<DoorPosition>('bottom');
  const [startFrom, setStartFrom] = useState<StartFrom>('door');
  const [genderSeatPolicy, setGenderSeatPolicy] = useState<GenderSeatPolicy>('none');
  const [genderFirst, setGenderFirst] = useState<GenderFirst>('male');
  const [centerRowsByGender, setCenterRowsByGender] = useState(true);
  const [genderMarkerStyle, setGenderMarkerStyle] = useState<GenderMarkerStyle>('suffix');

  const [colAisles, setColAisles] = useState<number[]>([]);
  const [rowAisles, setRowAisles] = useState<number[]>([]);
  const [seatAlignments, setSeatAlignments] = useState<Record<string, SeatAlignment>>({});
  const [alignPanelOpen, setAlignPanelOpen] = useState(false);
  const [draggingAisle, setDraggingAisle] = useState<{ type: 'row' | 'col'; index: number } | null>(null);
  const draggingAisleRef = useRef<{ type: 'row' | 'col'; index: number } | null>(null);
  const [pointerDraggingColAisle, setPointerDraggingColAisle] = useState<number | null>(null);
  const [pointerColDropTarget, setPointerColDropTarget] = useState<number | null>(null);
  const restoredClassroomRef = useRef(false);
  const retainedSeatRosterRef = useRef<SnapshotStudent[]>([]);
  const restoredCrossClassRef = useRef(false);
  // 请假池：双击座位把学生移入，座位空出且不计入签到名单
  const [leavePool, setLeavePool] = useState<{ name: string; r: number; c: number }[]>([]);
  const leavePoolRef = useRef(leavePool);
  leavePoolRef.current = leavePool;

  const seatKey = (r: number, c: number) => `${r}-${c}`;

  // ----- Multi-step undo/redo for seat grid -----
  // Keep refs in sync so pushHistory/restore always read the latest values
  // even when called from inside functional-state updaters.
  useEffect(() => { seatsRef.current = seats; }, [seats]);
  useEffect(() => { disabledRef.current = disabledSeats; }, [disabledSeats]);
  useEffect(() => { lockedRef.current = lockedSeats; }, [lockedSeats]);

  const pushHistory = useCallback(() => {
    const snap = snapSeatState(seatsRef.current, disabledRef.current, lockedRef.current);
    setUndoStack(s => pushSeatUndo(s, snap));
    setRedoStack([]);
  }, []);

  /** 双击座位 → 移入请假池：清空座位并记录原位置 */
  const moveToLeavePool = useCallback((r: number, c: number, name: string) => {
    pushHistory();
    setSeats(prev => {
      const next = prev.map(row => [...row]);
      if (next[r]) next[r][c] = null;
      return next;
    });
    setLeavePool(prev => (prev.some(x => x.name === name) ? prev : [...prev, { name, r, c }]));
    toast.success(`${name} 已请假，座位已空出`);
  }, [pushHistory]);

  /** 双击请假池条目 → 恢复原位（原位被占用则放到最近的空位） */
  const restoreFromLeavePool = useCallback((entry: { name: string; r: number; c: number }) => {
    const grid = seatsRef.current;
    let target: { r: number; c: number } | null = null;
    if (grid[entry.r] && grid[entry.r][entry.c] === null && !disabledRef.current.has(`${entry.r}-${entry.c}`)) {
      target = { r: entry.r, c: entry.c };
    } else {
      outer: for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < (grid[r]?.length || 0); c++) {
          if (grid[r][c] === null && !disabledRef.current.has(`${r}-${c}`)) { target = { r, c }; break outer; }
        }
      }
    }
    if (!target) { toast.error('没有空位可以恢复，请先增加座位'); return; }
    pushHistory();
    const dest = target;
    setSeats(prev => {
      const next = prev.map(row => [...row]);
      if (next[dest.r]) next[dest.r][dest.c] = entry.name;
      return next;
    });
    setLeavePool(prev => prev.filter(x => x.name !== entry.name));
    const backToOrigin = dest.r === entry.r && dest.c === entry.c;
    toast.success(backToOrigin ? `${entry.name} 已恢复原位` : `${entry.name} 原位已被占用，已安排到 ${dest.r + 1}排${dest.c + 1}列`);
  }, [pushHistory]);



  const applySnap = useCallback((snap: SeatSnap) => {
    setSeats(snap.seats.map(row => [...row]));
    setDisabledSeats(new Set(snap.disabled));
    setLockedSeats(new Set(snap.locked));
  }, []);

  const undo = useCallback(() => {
    const current = snapSeatState(seatsRef.current, disabledRef.current, lockedRef.current);
    const res = popSeatUndo(undoStack, redoStack, current);
    if (!res) { toast.info(t('seat.toolbar.noUndoOps')); return; }
    setUndoStack(res.undoStack);
    setRedoStack(res.redoStack);
    applySnap(res.restored);
  }, [undoStack, redoStack, applySnap]);

  const redo = useCallback(() => {
    const current = snapSeatState(seatsRef.current, disabledRef.current, lockedRef.current);
    const res = popSeatRedo(undoStack, redoStack, current);
    if (!res) { toast.info(t('seat.toolbar.noRedoOps')); return; }
    setUndoStack(res.undoStack);
    setRedoStack(res.redoStack);
    applySnap(res.restored);
  }, [undoStack, redoStack, applySnap]);

  const toggleDisabled = (r: number, c: number) => {
    const key = seatKey(r, c);
    if (lockedRef.current.has(key)) { toast.info('该座位已锁定，请先解锁'); return; }
    pushHistory();
    setDisabledSeats(prev => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); }
      else { next.add(key); setSeats(s => { const g = s.map(row => [...row]); if (g[r]) g[r][c] = null; return g; }); }
      return next;
    });
  };

  /** Shift+click on a seated student toggles a lock — locked students stay put on auto-seat. */
  const toggleLocked = useCallback((r: number, c: number) => {
    const key = seatKey(r, c);
    const hasName = !!seatsRef.current[r]?.[c];
    if (!hasName && !lockedRef.current.has(key)) {
      toast.info('只能锁定已有学生的座位');
      return;
    }
    pushHistory();
    setLockedSeats(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, [pushHistory]);

  const isRowFullyDisabled = useCallback((row: number) => {
    for (let c = 0; c < cols; c++) { if (!disabledSeats.has(seatKey(row, c))) return false; }
    return true;
  }, [cols, disabledSeats]);

  const isColFullyDisabled = useCallback((col: number) => {
    for (let r = 0; r < rows; r++) { if (!disabledSeats.has(seatKey(r, col))) return false; }
    return true;
  }, [rows, disabledSeats]);

  const toggleRowDisabled = useCallback((row: number) => {
    const closeAll = !isRowFullyDisabled(row);
    // Don't blow away locked seats in the row.
    for (let c = 0; c < cols; c++) {
      if (closeAll && lockedRef.current.has(seatKey(row, c))) {
        toast.info('该行包含已锁定座位，请先解锁后再禁用'); return;
      }
    }
    pushHistory();
    setDisabledSeats(prev => {
      const next = new Set(prev);
      for (let c = 0; c < cols; c++) { const key = seatKey(row, c); if (closeAll) next.add(key); else next.delete(key); }
      return next;
    });
    if (closeAll) { setSeats(prev => { const next = prev.map(r => [...r]); if (next[row]) { for (let c = 0; c < cols; c++) { next[row][c] = null; } } return next; }); }
  }, [cols, isRowFullyDisabled, pushHistory]);

  const toggleColDisabled = useCallback((col: number) => {
    const closeAll = !isColFullyDisabled(col);
    for (let r = 0; r < rows; r++) {
      if (closeAll && lockedRef.current.has(seatKey(r, col))) {
        toast.info('该列包含已锁定座位，请先解锁后再禁用'); return;
      }
    }
    pushHistory();
    setDisabledSeats(prev => {
      const next = new Set(prev);
      for (let r = 0; r < rows; r++) { const key = seatKey(r, col); if (closeAll) next.add(key); else next.delete(key); }
      return next;
    });
    if (closeAll) { setSeats(prev => { const next = prev.map(r => [...r]); for (let r = 0; r < rows; r++) { if (next[r]) next[r][col] = null; } return next; }); }
  }, [isColFullyDisabled, rows, pushHistory]);

  const makeGrid = (): (string | null)[][] => Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));

  const getCenteredColOrder = useCallback(() => {
    if (cols <= 0) return [] as number[];
    const order: number[] = [];
    if (cols % 2 === 1) {
      const mid = Math.floor(cols / 2);
      order.push(mid);
      let left = mid - 1;
      let right = mid + 1;
      while (left >= 0 || right < cols) {
        if (left >= 0) order.push(left--);
        if (right < cols) order.push(right++);
      }
      return order;
    }

    let left = cols / 2 - 1;
    let right = cols / 2;
    while (left >= 0 || right < cols) {
      if (left >= 0) order.push(left--);
      if (right < cols) order.push(right++);
    }
    return order;
  }, [cols]);

  const getColOrder = useCallback(() => {
    if (startFrom === 'center') return getCenteredColOrder();
    const doorOnRight = windowOnLeft;
    const startFromRight = (startFrom === 'door' && doorOnRight) || (startFrom === 'window' && !doorOnRight);
    if (startFromRight) return Array.from({ length: cols }, (_, i) => cols - 1 - i);
    return Array.from({ length: cols }, (_, i) => i);
  }, [cols, getCenteredColOrder, startFrom, windowOnLeft]);

  const genderStats = useMemo(() => {
    const male = students.filter(s => (s.gender ?? 'unknown') === 'male').length;
    const female = students.filter(s => (s.gender ?? 'unknown') === 'female').length;
    const unknown = students.length - male - female;
    return { male, female, unknown };
  }, [students]);

  const genderByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) {
      map.set(student.name, student.gender ?? 'unknown');
    }
    return map;
  }, [students]);

  const organizationByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) {
      map.set(student.name, student.organization?.trim() || '未分单位');
    }
    return map;
  }, [students]);

  const organizationColorMap = useMemo(() => {
    const organizations = Array.from(new Set(students.map(student => student.organization?.trim() || '未分单位')))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const map = new Map<string, string>();
    organizations.forEach((organization, index) => {
      map.set(organization, ORGANIZATION_COLOR_CLASSES[index % ORGANIZATION_COLOR_CLASSES.length]);
    });
    return map;
  }, [students]);

  const organizationLegend = useMemo(() => {
    return Array.from(organizationColorMap.entries());
  }, [organizationColorMap]);

  const formatSeatLabel = useCallback((name: string | null) => {
    if (!name) return t('seat.empty');
    const gender = genderByName.get(name) ?? 'unknown';
    const marker = gender === 'male' ? '♂️' : gender === 'female' ? '♀️' : '✨';
    const organization = organizationByName.get(name) ?? '未分单位';
    const organizationColorClass = organizationColorMap.get(organization) ?? 'text-foreground';

    // Name and marker are separate spans and the font shrinks for long names,
    // so a wrapped emoji never stacks on top of the name inside the 64px seat.
    const fontPx = seatLabelFontPx(name);
    if (genderMarkerStyle === 'badge') {
      return (
        <span className={`inline-flex items-center justify-center gap-0.5 w-full px-0.5 ${organizationColorClass}`} title={organization}>
          <span className="leading-tight whitespace-normal break-all text-center" style={{ fontSize: fontPx }}>{name}</span>
          <span className="inline-flex shrink-0 items-center justify-center rounded px-0.5 py-0.5 text-[9px] leading-none bg-muted border border-border/70 text-muted-foreground">
            {marker}
          </span>
        </span>
      );
    }

    return (
      <span
        className={`${organizationColorClass} block w-full px-0.5 text-center leading-tight whitespace-normal break-all`}
        style={{ fontSize: fontPx }}
        title={organization}
      >
        <span>{name}</span>
        <span className="whitespace-nowrap" style={{ fontSize: fontPx - 1 }}>{marker}</span>
      </span>
    );
  }, [genderByName, genderMarkerStyle, organizationByName, organizationColorMap, t]);

  const getGenderMarker = useCallback((name: string) => {
    const gender = genderByName.get(name) ?? 'unknown';
    return gender === 'male' ? '♂️' : gender === 'female' ? '♀️' : '✨';
  }, [genderByName]);

  const getGenderOrderedNames = useCallback(() => {
    if (genderSeatPolicy === 'none') return students.map(s => s.name);

    const male = students.filter(s => (s.gender ?? 'unknown') === 'male').map(s => s.name);
    const female = students.filter(s => (s.gender ?? 'unknown') === 'female').map(s => s.name);
    const unknown = students.filter(s => (s.gender ?? 'unknown') === 'unknown').map(s => s.name);

    if (genderSeatPolicy === 'cluster') {
      return genderFirst === 'male'
        ? [...male, ...female, ...unknown]
        : [...female, ...male, ...unknown];
    }

    const firstBucket = genderFirst === 'male' ? male : female;
    const secondBucket = genderFirst === 'male' ? female : male;
    const alternated: string[] = [];
    let firstIndex = 0;
    let secondIndex = 0;
    let pickFirst = true;

    while (firstIndex < firstBucket.length || secondIndex < secondBucket.length) {
      if (pickFirst && firstIndex < firstBucket.length) {
        alternated.push(firstBucket[firstIndex++]);
      } else if (!pickFirst && secondIndex < secondBucket.length) {
        alternated.push(secondBucket[secondIndex++]);
      } else if (firstIndex < firstBucket.length) {
        alternated.push(firstBucket[firstIndex++]);
      } else if (secondIndex < secondBucket.length) {
        alternated.push(secondBucket[secondIndex++]);
      }
      pickFirst = !pickFirst;
    }

    return [...alternated, ...unknown];
  }, [genderFirst, genderSeatPolicy, students]);

  const autoSeat = useCallback(() => {
    // Snapshot pre-mutation state so the user can undo the entire auto-seat.
    pushHistory();
    const grid = makeGrid();
    // Locked seats keep their student AND block placement for everyone else.
    const currentSeats = seatsRef.current;
    const lockedNamesSet = new Set<string>();
    for (const key of lockedSeats) {
      const [rs, cs] = key.split('-');
      const lr = Number(rs); const lc = Number(cs);
      if (Number.isFinite(lr) && Number.isFinite(lc) && currentSeats[lr]?.[lc]) {
        const name = currentSeats[lr][lc] as string;
        lockedNamesSet.add(name);
        if (lr < rows && lc < cols) grid[lr][lc] = name;
      }
    }
    // 跨班级接序排座：把当前已就座的人视为“已固定”，其座位不再参与本次排座
    const pinnedSeats = new Set<string>();
    if (crossClassSeating) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const name = currentSeats[r]?.[c];
          if (!name) continue;
          grid[r][c] = name;
          pinnedSeats.add(seatKey(r, c));
          lockedNamesSet.add(name);
        }
      }
    }
    const isAvailable = (r: number, c: number) =>
      !disabledSeats.has(seatKey(r, c)) && !lockedSeats.has(seatKey(r, c)) && !pinnedSeats.has(seatKey(r, c));
    // Student-number order must follow the roster's numbers, not gender buckets.
    const names = (mode === 'studentNo'
      ? sortStudentsByStudentNo(students).map(s => s.name)
      : getGenderOrderedNames())
      .filter(n => !lockedNamesSet.has(n));

    const colOrder = getColOrder();

    const normalizeBuckets = (buckets: string[][]) => {
      const validStudentNames = new Set(students.map(s => s.name));
      const used = new Set<string>();
      return buckets
        .map(bucket => bucket.filter(name => validStudentNames.has(name) && !used.has(name) && (used.add(name), true)))
        .filter(bucket => bucket.length > 0);
    };

    const resolvePersistedBuckets = (source: 'groups' | 'teams') => {
      const rawBuckets = source === 'groups'
        ? loadLastGroups().map(group => group.members.map(member => member.name))
        : loadLastTeams().map(team => team.members.map(member => member.name));
      return normalizeBuckets(rawBuckets);
    };

    const resolveGroupBuckets = () => {
      if (groupSource === 'groups') return resolvePersistedBuckets('groups');
      if (groupSource === 'teams') return resolvePersistedBuckets('teams');
      if (groupSource === 'count') return splitIntoGroups(names, groupCount);

      const fromGroups = resolvePersistedBuckets('groups');
      if (fromGroups.length > 0) return fromGroups;
      const fromTeams = resolvePersistedBuckets('teams');
      if (fromTeams.length > 0) return fromTeams;
      return splitIntoGroups(names, groupCount);
    };

    const getCenteredCols = (availableCols: number[], count: number) => {
      if (count >= availableCols.length) return availableCols;
      const sorted = [...availableCols].sort((a, b) => a - b);
      const start = Math.floor((sorted.length - count) / 2);
      return sorted.slice(start, start + count);
    };

    if (genderSeatPolicy === 'alternateRows' && mode !== 'studentNo') {
      const maleQueue = students.filter(s => (s.gender ?? 'unknown') === 'male').map(s => s.name);
      const femaleQueue = students.filter(s => (s.gender ?? 'unknown') === 'female').map(s => s.name);
      const unknownQueue = students.filter(s => (s.gender ?? 'unknown') === 'unknown').map(s => s.name);

      const takeFromQueue = (queue: string[], count: number) => {
        if (count <= 0) return [] as string[];
        return queue.splice(0, count);
      };

      for (let r = 0; r < rows; r++) {
        const rowAvailableCols = colOrder.filter(c => isAvailable(r, c));
        if (rowAvailableCols.length === 0) continue;

        const useMaleFirst = genderFirst === 'male';
        const primaryQueue = (r % 2 === 0)
          ? (useMaleFirst ? maleQueue : femaleQueue)
          : (useMaleFirst ? femaleQueue : maleQueue);
        const secondaryQueue = (r % 2 === 0)
          ? (useMaleFirst ? femaleQueue : maleQueue)
          : (useMaleFirst ? maleQueue : femaleQueue);

        const rowNames: string[] = [];
        const primarySlice = takeFromQueue(primaryQueue, rowAvailableCols.length);
        rowNames.push(...primarySlice);

        // Keep "alternate rows" visually clear: only backfill with another gender when primary queue is empty.
        if (primarySlice.length === 0 && rowNames.length < rowAvailableCols.length) {
          rowNames.push(...takeFromQueue(secondaryQueue, rowAvailableCols.length - rowNames.length));
        }
        if (rowNames.length < rowAvailableCols.length) {
          rowNames.push(...takeFromQueue(unknownQueue, rowAvailableCols.length - rowNames.length));
        }

        if (rowNames.length === 0) continue;
        const targetCols = centerRowsByGender
          ? getCenteredCols(rowAvailableCols, rowNames.length)
          : rowAvailableCols.slice(0, rowNames.length);

        for (let i = 0; i < rowNames.length; i++) {
          const c = targetCols[i];
          if (c !== undefined) grid[r][c] = rowNames[i];
        }
      }

      setSeats(grid);
      return;
    }

    switch (mode) {
      case 'verticalS': { let idx = 0; for (let ci = 0; ci < cols && idx < names.length; ci++) { const c = colOrder[ci]; for (let r = 0; r < rows && idx < names.length; r++) { const row = ci % 2 === 0 ? r : rows - 1 - r; if (isAvailable(row, c)) grid[row][c] = names[idx++]; } } break; }
      case 'studentNo': { let idx = 0; const ordered = names; for (let r = 0; r < rows && idx < ordered.length; r++) { for (let ci = 0; ci < cols && idx < ordered.length; ci++) { const c = colOrder[ci]; if (isAvailable(r, c)) grid[r][c] = ordered[idx++]; } } break; }
      case 'horizontalS': { let idx = 0; for (let r = 0; r < rows && idx < names.length; r++) { for (let ci = 0; ci < cols && idx < names.length; ci++) { const rawCol = r % 2 === 0 ? ci : cols - 1 - ci; const c = colOrder[rawCol]; if (isAvailable(r, c)) grid[r][c] = names[idx++]; } } break; }
      case 'exam': { let idx = 0; for (let ci = 0; ci < cols && idx < names.length; ci++) { const c = colOrder[ci]; if (examSkipCol && ci % 2 !== 0) continue; for (let r = 0; r < rows && idx < names.length; r++) { const row = ci % 2 === 0 ? r : rows - 1 - r; if (examSkipRow && row % 2 !== 0) continue; if (isAvailable(row, c)) grid[row][c] = names[idx++]; } } break; }
      case 'groupCol': { placeGroupsInLines(grid, resolveGroupBuckets().map(g => g.filter(n => !lockedNamesSet.has(n))), columnLines(rows, colOrder), isAvailable); break; }
      case 'groupRow': { placeGroupsInLines(grid, resolveGroupBuckets().map(g => g.filter(n => !lockedNamesSet.has(n))), rowLines(rows, colOrder), isAvailable); break; }
      case 'smartCluster': {
        if (smartClusterStrategy === 'orgFrontWeighted') {
          const orgByName = new Map(students.map(student => [student.name, (student.organization?.trim() || '未分单位')]));
          const orgQueues = new Map<string, string[]>();
          for (const name of names) {
            const org = orgByName.get(name) ?? '未分单位';
            const queue = orgQueues.get(org) ?? [];
            queue.push(name);
            orgQueues.set(org, queue);
          }

          const orgEntries = Array.from(orgQueues.entries())
            .filter(([, queue]) => queue.length > 0)
            .sort((a, b) => b[1].length - a[1].length);

          if (orgEntries.length === 0) break;

          const organizationCount = orgEntries.length;
          const totalCols = cols;
          const totalStudentsCount = orgEntries.reduce((sum, [, queue]) => sum + queue.length, 0);

          const quotas = orgEntries.map(([, queue]) => (queue.length / Math.max(1, totalStudentsCount)) * totalCols);
          const allocations = quotas.map(value => Math.floor(value));

          if (organizationCount <= totalCols) {
            for (let i = 0; i < allocations.length; i++) {
              if (allocations[i] === 0) allocations[i] = 1;
            }
          } else {
            for (let i = 0; i < allocations.length; i++) allocations[i] = 0;
            for (let i = 0; i < totalCols; i++) allocations[i] = 1;
          }

          let allocatedCols = allocations.reduce((sum, value) => sum + value, 0);
          if (allocatedCols < totalCols) {
            const remainders = quotas
              .map((value, index) => ({ index, remainder: value - allocations[index] }))
              .sort((a, b) => b.remainder - a.remainder);
            let cursor = 0;
            while (allocatedCols < totalCols && remainders.length > 0) {
              const target = remainders[cursor % remainders.length];
              allocations[target.index] += 1;
              allocatedCols += 1;
              cursor += 1;
            }
          } else if (allocatedCols > totalCols) {
            const reducible = quotas
              .map((value, index) => ({ index, remainder: value - allocations[index] }))
              .sort((a, b) => a.remainder - b.remainder);
            let cursor = 0;
            while (allocatedCols > totalCols && reducible.length > 0) {
              const target = reducible[cursor % reducible.length];
              const minKeep = organizationCount <= totalCols ? 1 : 0;
              if (allocations[target.index] > minKeep) {
                allocations[target.index] -= 1;
                allocatedCols -= 1;
              }
              cursor += 1;
              if (cursor > reducible.length * Math.max(2, totalCols)) break;
            }
          }

          const orgCols = new Map<string, number[]>();
          let colCursor = 0;
          for (let i = 0; i < orgEntries.length; i++) {
            const [org] = orgEntries[i];
            const count = allocations[i];
            const colsForOrg: number[] = [];
            for (let k = 0; k < count && colCursor < colOrder.length; k++) {
              colsForOrg.push(colOrder[colCursor]);
              colCursor += 1;
            }
            if (colsForOrg.length > 0) orgCols.set(org, colsForOrg);
          }

          for (let r = 0; r < rows; r++) {
            for (const [org] of orgEntries) {
              const queue = orgQueues.get(org);
              const colsForOrg = orgCols.get(org);
              if (!queue || queue.length === 0 || !colsForOrg || colsForOrg.length === 0) continue;
              for (const c of colsForOrg) {
                if (queue.length === 0) break;
                if (!isAvailable(r, c) || grid[r][c]) continue;
                const nextName = queue.shift();
                if (nextName) grid[r][c] = nextName;
              }
            }
          }

          const leftovers: string[] = [];
          for (const [, queue] of orgEntries) {
            while (queue.length > 0) {
              const nextName = queue.shift();
              if (nextName) leftovers.push(nextName);
            }
          }

          let leftoverIndex = 0;
          for (let r = 0; r < rows && leftoverIndex < leftovers.length; r++) {
            for (const c of colOrder) {
              if (leftoverIndex >= leftovers.length) break;
              if (!isAvailable(r, c) || grid[r][c]) continue;
              grid[r][c] = leftovers[leftoverIndex++];
            }
          }
          break;
        }

        const groups = resolveGroupBuckets();
        const clusterCount = Math.max(1, groups.length);
        const blocksPerRow = Math.ceil(Math.sqrt(clusterCount));
        const blockRows = Math.ceil(clusterCount / blocksPerRow);
        const blockH = Math.max(1, Math.floor(rows / blockRows));
        const blockW = Math.max(1, Math.floor(cols / blocksPerRow));
        groups.forEach((group, gi) => {
          const bRow = Math.floor(gi / blocksPerRow);
          const bCol = gi % blocksPerRow;
          const startR = bRow * blockH;
          const startC = bCol * blockW;
          let placed = 0;
          for (let mi = 0; placed < group.length; mi++) {
            const lr = mi % blockH;
            const lc = Math.floor(mi / blockH);
            const r = startR + lr;
            const c = startC + lc;
            if (r >= rows || c >= cols) break;
            if (isAvailable(r, c)) grid[r][c] = group[placed++];
          }
        });
        break;
      }
      case 'random': { const shuffled = [...names].sort(() => Math.random() - 0.5); let idx = 0; for (let r = 0; r < rows && idx < shuffled.length; r++) { for (let c = 0; c < cols && idx < shuffled.length; c++) { if (isAvailable(r, c)) grid[r][c] = shuffled[idx++]; } } break; }
    }
    setSeats(grid);
  }, [rows, cols, mode, groupCount, groupSource, smartClusterStrategy, disabledSeats, lockedSeats, examSkipRow, examSkipCol, getColOrder, getGenderOrderedNames, genderSeatPolicy, students, genderFirst, centerRowsByGender, pushHistory, crossClassSeating]);

  const handleDragStart = (r: number, c: number) => {
    if (!seats[r][c]) return;
    if (lockedRef.current.has(seatKey(r, c))) { toast.info('已锁定座位不可拖动，请先解锁'); return; }
    setDragFrom({ r, c });
  };
  const handleDragOver = (e: React.DragEvent, r: number, c: number) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDropTarget({ r, c }); };
  const handleDrop = (e: React.DragEvent, r: number, c: number) => {
    e.preventDefault(); if (!dragFrom) return;
    if (lockedRef.current.has(seatKey(r, c))) { toast.info('目标座位已锁定，无法放置'); setDragFrom(null); setDropTarget(null); return; }
    pushHistory();
    setSeats(prev => { const next = prev.map(row => [...row]); const temp = next[r][c]; next[r][c] = next[dragFrom.r][dragFrom.c]; next[dragFrom.r][dragFrom.c] = temp; return next; });
    setDragFrom(null); setDropTarget(null);
  };
  const handleDragEnd = () => { setDragFrom(null); setDropTarget(null); };

  const addColAisle = () => { const mid = Math.floor(cols / 2) - 1; const candidate = colAisles.includes(mid) ? findNextFree(mid, cols - 1, colAisles) : mid; if (candidate !== null) setColAisles(prev => [...prev, candidate].sort((a, b) => a - b)); };
  const addRowAisle = () => { const mid = Math.floor(rows / 2) - 1; const candidate = rowAisles.includes(mid) ? findNextFree(mid, rows - 1, rowAisles) : mid; if (candidate !== null) setRowAisles(prev => [...prev, candidate].sort((a, b) => a - b)); };
  const removeColAisle = (idx: number) => { setColAisles(prev => prev.filter(a => a !== idx)); };
  const removeRowAisle = (idx: number) => { setRowAisles(prev => prev.filter(a => a !== idx)); };

  // ---- Seat auto-alignment / even spacing (per row, per aisle segment) ----
  const alignSegments = useMemo(() => computeSegments(colAisles, cols), [colAisles, cols]);
  const getAlignment = useCallback((r: number, segIdx: number): SeatAlignment => seatAlignments[`${r}-${segIdx}`] || 'left', [seatAlignments]);
  const disabledColsForRow = useCallback((r: number) => {
    const set = new Set<number>();
    for (let c = 0; c < cols; c++) if (disabledSeats.has(seatKey(r, c))) set.add(c);
    return set;
  }, [cols, disabledSeats]);
  const applyAlignment = useCallback((alignFor: (r: number, segIdx: number) => SeatAlignment) => {
    if (alignSegments.length === 0) return;
    pushHistory();
    setSeats(prev => prev.map((row, r) => {
      const closed = disabledColsForRow(r);
      return alignSegments.reduce<(string | null)[]>(
        (acc, seg, si) => alignGridRows([acc], () => [seg], () => alignFor(r, si), () => closed)[0],
        [...row],
      );
    }));
  }, [alignSegments, disabledColsForRow, pushHistory]);
  const handleSetAlignment = useCallback((r: number, segIdx: number | 'all', value: SeatAlignment) => {
    setSeatAlignments(prev => {
      const next = { ...prev };
      if (segIdx === 'all') alignSegments.forEach((_, si) => { next[`${r}-${si}`] = value; });
      else next[`${r}-${segIdx}`] = value;
      return next;
    });
    applyAlignment((row, si) => {
      if (row !== r) return getAlignment(row, si);
      if (segIdx === 'all' || segIdx === si) return value;
      return getAlignment(row, si);
    });
  }, [alignSegments, applyAlignment, getAlignment]);
  const handleApplyAllAlignment = useCallback(() => applyAlignment(getAlignment), [applyAlignment, getAlignment]);


  const moveAisle = useCallback((type: 'row' | 'col', oldIndex: number, newIndex: number) => {
    if (oldIndex === newIndex) return;
    if (type === 'col') { setColAisles(prev => { const next = prev.filter(a => a !== oldIndex); if (!next.includes(newIndex)) next.push(newIndex); return next.sort((a, b) => a - b); }); return; }
    setRowAisles(prev => { const next = prev.filter(a => a !== oldIndex); if (!next.includes(newIndex)) next.push(newIndex); return next.sort((a, b) => a - b); });
  }, []);

  const pendingColAisleRef = useRef<number | null>(null);
  const pointerStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const clearPointerColAisleDrag = useCallback(() => { pendingColAisleRef.current = null; pointerStartPosRef.current = null; setPointerDraggingColAisle(null); setPointerColDropTarget(null); draggingAisleRef.current = null; setDraggingAisle(null); }, []);
  const activateColAislePointerDrag = useCallback((index: number) => { pendingColAisleRef.current = null; const payload = { type: 'col' as const, index }; draggingAisleRef.current = payload; setDraggingAisle(payload); setPointerDraggingColAisle(index); setPointerColDropTarget(index); }, []);
  const startColAislePointerDrag = (e: React.MouseEvent, index: number) => { e.preventDefault(); e.stopPropagation(); pendingColAisleRef.current = index; pointerStartPosRef.current = { x: e.clientX, y: e.clientY }; };
  const handleColAisleDoubleClick = (e: React.MouseEvent, aisleIndex: number) => { e.preventDefault(); e.stopPropagation(); pendingColAisleRef.current = null; pointerStartPosRef.current = null; clearPointerColAisleDrag(); removeColAisle(aisleIndex); };

  const finishColAislePointerDrag = useCallback((targetIndex?: number | null) => {
    if (pointerDraggingColAisle === null) { clearPointerColAisleDrag(); return; }
    const resolvedTarget = targetIndex ?? pointerColDropTarget;
    if (resolvedTarget !== null && resolvedTarget !== undefined) moveAisle('col', pointerDraggingColAisle, resolvedTarget);
    clearPointerColAisleDrag();
  }, [clearPointerColAisleDrag, moveAisle, pointerColDropTarget, pointerDraggingColAisle]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (pendingColAisleRef.current !== null && pointerStartPosRef.current && pointerDraggingColAisle === null) {
        const dx = Math.abs(e.clientX - pointerStartPosRef.current.x); const dy = Math.abs(e.clientY - pointerStartPosRef.current.y);
        if (dx > 4 || dy > 4) activateColAislePointerDrag(pendingColAisleRef.current);
      }
    };
    const handleMouseUp = () => { if (pendingColAisleRef.current !== null && pointerDraggingColAisle === null) { pendingColAisleRef.current = null; pointerStartPosRef.current = null; return; } if (pointerDraggingColAisle !== null) finishColAislePointerDrag(); };
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') clearPointerColAisleDrag(); };
    window.addEventListener('mousemove', handleMouseMove); window.addEventListener('mouseup', handleMouseUp); window.addEventListener('keydown', handleKeyDown);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); window.removeEventListener('keydown', handleKeyDown); };
  }, [activateColAislePointerDrag, clearPointerColAisleDrag, finishColAislePointerDrag, pointerDraggingColAisle]);

  const handleAisleDragStart = (e: React.DragEvent, type: 'row' | 'col', index: number) => { e.stopPropagation(); const payload = { type, index }; draggingAisleRef.current = payload; setDraggingAisle(payload); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${type}:${index}`); };
  const handleAisleDragOver = (e: React.DragEvent) => { if (draggingAisle || draggingAisleRef.current) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } };
  const handleAisleDropOnGap = (e: React.DragEvent, type: 'row' | 'col', newIndex: number) => {
    e.preventDefault(); e.stopPropagation();
    let current = draggingAisle ?? draggingAisleRef.current;
    if (!current) { const raw = e.dataTransfer.getData('text/plain'); const [dragType, dragIndex] = raw.split(':'); if ((dragType === 'row' || dragType === 'col') && dragIndex !== undefined) current = { type: dragType, index: Number(dragIndex) }; }
    if (!current || current.type !== type || Number.isNaN(current.index)) return;
    moveAisle(type, current.index, newIndex);
    draggingAisleRef.current = null; setDraggingAisle(null);
    if (type === 'col') { setPointerDraggingColAisle(null); setPointerColDropTarget(null); }
  };
  const handleAisleDragEnd = () => { setTimeout(() => { draggingAisleRef.current = null; setDraggingAisle(null); setPointerDraggingColAisle(null); setPointerColDropTarget(null); }, 0); };

  const needsGroupCount = ['groupCol', 'groupRow', 'smartCluster'].includes(mode);
  const isExamMode = mode === 'exam';
  const isClassroomScene = scene === 'classroom';
  const printRef = useRef<HTMLDivElement>(null);
  const seatScrollRef = useRef<HTMLDivElement>(null);
  const seatContentRef = useRef<HTMLDivElement>(null);
  const [seatScale, setSeatScale] = useState(1);
  const seatZoomIn = useCallback(() => setSeatScale(s => Math.min(2, Number((s + 0.1).toFixed(3)))), []);
  const seatZoomOut = useCallback(() => setSeatScale(s => Math.max(0.3, Number((s - 0.1).toFixed(3)))), []);
  const seatZoomReset = useCallback(() => setSeatScale(1), []);
  const seatZoomFit = useCallback(() => {
    const wrap = seatScrollRef.current;
    const content = seatContentRef.current;
    if (!wrap || !content) return;
    // get unscaled content size
    const baseW = content.scrollWidth / seatScale;
    const baseH = content.scrollHeight / seatScale;
    const cw = wrap.clientWidth - 16;
    const ch = wrap.clientHeight - 16;
    if (baseW <= 0 || baseH <= 0 || cw <= 0 || ch <= 0) return;
    const next = Math.min(cw / baseW, ch / baseH, 1);
    setSeatScale(Math.max(0.3, Math.min(2, Number(next.toFixed(3)))));
  }, [seatScale]);
  useZoomGestures({ setScale: setSeatScale, targetRef: seatScrollRef });
  const exportSceneConfig = { rows, cols, windowOnLeft, colAisles, rowAisles, entryDoorMode, frontDoorPosition, backDoorPosition, disabledSeats: Array.from(disabledSeats), zones: zones.map(({ name, className, rowStart, rowEnd, colStart, colEnd, added, removed }) => ({ name, className, rowStart, rowEnd, colStart, colEnd, added, removed })) };
  const seatReadiness = useMemo(() => evaluateSeatCheckinReadiness(seats), [seats]);
  // 签到名单：跨班级接序排座时，已就座的其他班级学生也必须纳入签到统计，
  // 否则签到码只覆盖当前左侧加载的班级名单。
  const leaveNames = useMemo(() => new Set(leavePool.map(x => x.name.trim())), [leavePool]);
  const checkinStudentNames = useMemo(() => seatedCheckinNames(seats, leaveNames), [seats, leaveNames]);

  // Roster edits flow into the seat chart: renames replace the name in place,
  // removed students free their seat (or leave the leave pool), and new
  // students wait in the "未就座" list until the teacher seats them.
  const syncedRosterRef = useRef<RosterRef[]>([]);
  useEffect(() => {
    // Retain metadata from earlier batches only while those students are seated.
    const seatedNames = new Set(seats.flat().filter((name): name is string => !!name));
    retainedSeatRosterRef.current = completeSeatRoster(
      seats,
      retainedSeatRosterRef.current.filter(student => seatedNames.has(student.name)),
      students,
    );
  }, [students, seats]);

  useEffect(() => {
    const prev = syncedRosterRef.current;
    const next = students.map(s => ({ id: s.id, name: s.name }));
    syncedRosterRef.current = next;
    if (seatsRef.current.length === 0) return;
    const diff = diffRoster(prev, next);
    if (diff.mismatched || (diff.renamed.length === 0 && diff.removed.length === 0)) return;
    const grid = seatsRef.current;
    const width = grid.map(row => row?.length ?? 0);
    const flat: (string | null)[] = grid.flatMap(row => row ?? []);
    const seatCount = flat.length;
    const pool = leavePoolRef.current;
    const res = applyRosterDiffToNames([...flat, ...pool.map(p => p.name)], diff, next);
    if (!res.changed) return;
    pushHistory();
    let k = 0;
    setSeats(width.map(w => { const row = res.cells.slice(k, k + w); k += w; return row; }));
    setLeavePool(pool
      .map((p, i) => ({ ...p, name: res.cells[seatCount + i] as string | null }))
      .filter((p): p is { name: string; r: number; c: number } => !!p.name));
    const summary = describeRosterSync(diff.renamed.length, res.cleared, res.cleared.length > 0 ? '对应座位已空出' : undefined);
    if (summary) toast.info(`名单变动已同步到座位图：${summary}`);
  }, [students, pushHistory]);

  const unseatedStudents = useMemo(() => {
    if (seats.length === 0) return [];
    return findUnseated(students, [...seats.flat(), ...leavePool.map(p => p.name)]);
  }, [students, seats, leavePool]);

  const fillUnseated = useCallback(() => {
    if (unseatedStudents.length === 0) return;
    const names = unseatedStudents.map(s => s.name);
    const { grid, placed } = fillEmptySeats(
      seatsRef.current,
      names,
      (r, c) => !disabledRef.current.has(seatKey(r, c)) && !lockedRef.current.has(seatKey(r, c)),
      getColOrder(),
    );
    if (placed === 0) { toast.error('没有空座位了，请先增加行或列'); return; }
    pushHistory();
    setSeats(grid);
    if (placed < names.length) toast.warning(`已安排 ${placed} 人，还有 ${names.length - placed} 人没有空位`);
    else toast.success(`已为 ${placed} 位新同学安排空座`);
  }, [unseatedStudents, getColOrder, pushHistory]);
  // Roster totals before name de-duplication so the check-in dialog can explain
  // why "656 seated" can become 654 check-in entries (duplicate names collapse).
  const checkinRosterStats = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (n?: string | null) => {
      const name = (n || '').trim();
      if (!name || leaveNames.has(name)) return;
      counts.set(name, (counts.get(name) || 0) + 1);
    };
    seats.forEach(row => row?.forEach(cell => bump(cell)));
    const duplicates = Array.from(counts.entries()).filter(([, c]) => c > 1).map(([n]) => n);
    let total = 0;
    counts.forEach(c => { total += c; });
    return { total, duplicates };
  }, [seats, leaveNames]);
  const { className: exportClassName, resolveQrCode, handleSessionCreated, reset: resetCheckinQr } = useSeatExportQr({
    seatData: seats,
    studentNames: checkinStudentNames,
    seatAssignmentReady: seatReadiness.ready,
    sceneConfig: exportSceneConfig,
    sceneType: 'classroom',
  });

  const sideIconClass = 'inline-flex items-center justify-center w-8 h-8 rounded-lg border border-primary/30 bg-primary/10 text-base leading-none shadow-xs';
  const sideMarkerIconClass = 'inline-flex items-center justify-center w-6 h-6 rounded-md border border-primary/30 bg-primary/10 text-sm leading-none';

  const recoverClassroomRoster = (snapshot: ClassroomHistoryItem['snapshot']) => {
    setZones(snapshot.zones || []);
    setZoneRosterNeedsReview(snapshot.zoneRosterNeedsReview === true);
    setExportZoneId('');
    const roster = completeSeatRoster(snapshot.seats || [], snapshot.roster, students);
    retainedSeatRosterRef.current = roster;
    restoredCrossClassRef.current = snapshot.crossClassSeating === true || snapshot.seats.flat().some(name => name && !snapshot.roster?.some(s => s.name === name));
    replaceStudents(restoreSeatRosterStudents(snapshot.seats || [], snapshot.roster, students));
    setLeavePool([]);
    // Restoring another arrangement starts a fresh check-in draft, never edits attendance history.
    setRestoredSeatVersion(version => version + 1);
    resetCheckinQr();
    // Reset the edit baseline: loading history is not deleting roster members.
    syncedRosterRef.current = [];
    return roster;
  };

  const activeZones = zones.length > 0 && !zoneRosterNeedsReview;
  const capacity = activeZones
    ? Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => !disabledSeats.has(seatKey(r, c)) && zones.some(zone => zoneContains(zone, r, c)) ? 1 : 0)).flat().reduce<number>((sum, n) => sum + n, 0)
    : classroomCapacity(rows, cols, disabledSeats, getColOrder(), mode === 'exam' && examSkipRow, mode === 'exam' && examSkipCol);
  const capacityHealth = seatHealth(students.map(student => student.name), seats.flatMap((row, r) => row.filter((_name, c) => !disabledSeats.has(seatKey(r, c)))), capacity);
  const expandedRows = classroomExpansion(rows, cols, students.length, disabledSeats, getColOrder(), mode === 'exam' && examSkipRow, mode === 'exam' && examSkipCol);
  const expandClassroom = () => {
    if (activeZones) { setZonesOpen(true); return; }
    if (expandedRows <= rows) return;
    pushHistory();
    setRows(expandedRows);
    if (seats.length) setSeats(prev => Array.from({ length: expandedRows }, (_, r) => Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? null)));
    toast.success(`已增加 ${expandedRows - rows} 排，原座次保持不变，请继续排座`);
  };

  const normalizeClassroomDimension = (value: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 2;
    return Math.max(2, Math.floor(parsed));
  };

  const buildClassroomSnapshot = () => ({
    zones,
    zoneRosterNeedsReview,
    workspaceRoster: toSnapshotRoster(students),
    rows,
    cols,
    mode,
    groupCount,
    groupSource,
    smartClusterStrategy,
    disabledSeats: Array.from(disabledSeats),
    lockedSeats: Array.from(lockedSeats),
    examSkipRow,
    examSkipCol,
    startFrom,
    windowOnLeft,
    colAisles,
    rowAisles,
    seats,
    roster: completeSeatRoster(seats, retainedSeatRosterRef.current, students),
    crossClassSeating: zones.length > 1 || crossClassSeating || restoredCrossClassRef.current || seats.flat().some(name => name && !students.some(s => s.name === name)),
    updatedAt: new Date().toISOString(),
  });

  const saveClassroomToHistory = async () => {
    if (seats.length === 0) {
      toast.error(t('seat.toolbar.saveBeforeArrange'));
      return;
    }
    const classLabel = getActiveClassName().trim();
    const name = recordName.trim() || `${classLabel ? `${classLabel}-` : '教室-'}${new Date().toLocaleString()}`;
    // 把当前班级写进快照，切换班级时可自动筛出对应的排座记录。
    const item = saveClassroomHistory(name, withActiveClassContext(buildClassroomSnapshot()) as any);
    let savedItem = item;
    const cloud = await saveCloudSeatHistory('classroom', name, item.snapshot);
    if (cloud) savedItem = { id: cloud.id, name: cloud.name, createdAt: cloud.createdAt, snapshot: cloud.snapshot } as any;
    const localSaved = replaceSeatHistoryLocal('classroom', [savedItem, ...loadClassroomHistory().filter(history => history.id !== item.id)]);
    const nextItems = [savedItem, ...historyItems].slice(0, 50);
    setHistoryItems(nextItems);
    setSelectedHistoryId(savedItem.id);
    setRecordName(name);
    saveClassroomSnapshot(item.snapshot);
    notifySeatHistorySaved(!!cloud, t('seat.toolbar.savedToHistoryCloud'), localSaved);
  };

  const restoreClassroomFromHistory = () => {
    const item = historyItems.find(history => history.id === selectedHistoryId);
    if (!item) {
      toast.error(t('seat.toolbar.selectToRestore'));
      return;
    }
    const snapshot = item.snapshot;
    const roster = recoverClassroomRoster(snapshot);
    const nextSeats = restoreSeatGrid(snapshot.seats || [], normalizeClassroomDimension(snapshot.rows), normalizeClassroomDimension(snapshot.cols));
    const nextRows = nextSeats.length;
    const nextCols = nextSeats[0]?.length ?? 2;
    const classContext = readSnapshotClassContext(snapshot);
    if (classContext) setActiveClassContext(classContext);

    setRows(nextRows);
    setCols(nextCols);
    setMode(snapshot.mode);
    setGroupCount(Math.max(2, Math.min(10, snapshot.groupCount)));
    setGroupSource(snapshot.groupSource ?? 'auto');
    setExamSkipRow(!!snapshot.examSkipRow);
    setExamSkipCol(!!snapshot.examSkipCol);
    setStartFrom(snapshot.startFrom === 'center' ? 'center' : snapshot.startFrom);
    setSmartClusterStrategy(snapshot.smartClusterStrategy ?? 'orgFrontWeighted');
    setWindowOnLeft(!!snapshot.windowOnLeft);
    setColAisles((snapshot.colAisles || []).filter(a => a >= 0 && a < nextCols - 1));
    setRowAisles((snapshot.rowAisles || []).filter(a => a >= 0 && a < nextRows - 1));
    setDisabledSeats(new Set((snapshot.disabledSeats || []).filter(key => {
      const [r, c] = key.split('-').map(Number);
      return Number.isFinite(r) && Number.isFinite(c) && r >= 0 && r < nextRows && c >= 0 && c < nextCols;
    })));
    setLockedSeats(new Set(((snapshot as any).lockedSeats || []).filter((key: string) => {
      const [r, c] = key.split('-').map(Number);
      return Number.isFinite(r) && Number.isFinite(c) && r >= 0 && r < nextRows && c >= 0 && c < nextCols;
    })));
    setSeats(nextSeats);
    setUndoStack([]); setRedoStack([]);
    setRecordName(item.name);

    saveClassroomSnapshot({
      ...snapshot,
      rows: nextRows,
      cols: nextCols,
      seats: nextSeats,
      roster,
      workspaceRoster: roster,
    });
    toast.success(t('seat.toolbar.restored'));
  };

  // 切换班级时同步上下文，让排座历史自动匹配当前班级。
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setActiveClassContextState(getActiveClassContext());
    window.addEventListener(ACTIVE_CLASS_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener(ACTIVE_CLASS_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const visibleHistoryItems = useMemo(
    () => (showAllHistoryClasses ? historyItems : filterHistoryByClass(historyItems as any, activeClassContext)) as ClassroomHistoryItem[],
    [historyItems, activeClassContext, showAllHistoryClasses],
  );

  useEffect(() => {
    if (selectedHistoryId && !visibleHistoryItems.some(item => item.id === selectedHistoryId)) {
      setSelectedHistoryId('');
    }
  }, [visibleHistoryItems, selectedHistoryId]);

  useEffect(() => {
    if (restoredClassroomRef.current) return;
    const snapshot = loadClassroomSnapshot();
    if (!snapshot) {
      restoredClassroomRef.current = true;
      return;
    }

    // Startup never replaces the workspace. Only an explicit history restore may do so.
    const savedRoster = snapshot.workspaceRoster ?? completeSeatRoster(snapshot.seats || [], snapshot.roster);
    const matches = classroomDraftRosterMatches(savedRoster, students);
    const restoredSeats = restoreSeatGrid(snapshot.seats || [], normalizeClassroomDimension(snapshot.rows), normalizeClassroomDimension(snapshot.cols));
    const nextSeats = matches ? restoredSeats : restoredSeats.map(row => row.map(() => null));
    setZones(snapshot.zones || []);
    // Keep bindings available for deliberate zone seating, but never let the
    // generic auto-seat button silently revive a previous class after a switch.
    setZoneRosterNeedsReview(!matches || snapshot.zoneRosterNeedsReview === true);
    setExportZoneId('');
    retainedSeatRosterRef.current = matches ? completeSeatRoster(nextSeats, snapshot.roster, students) : [];
    restoredCrossClassRef.current = matches && snapshot.crossClassSeating === true;
    syncedRosterRef.current = students.map(student => ({ id: student.id, name: student.name }));
    setLeavePool([]);
    setRestoredSeatVersion(version => version + 1);
    resetCheckinQr();
    if (!matches && restoredSeats.flat().some(Boolean)) {
      toast.info('已保留当前名单和教室布局，旧名单座位已清空');
    }
    const nextRows = nextSeats.length;
    const nextCols = nextSeats[0]?.length ?? 2;

    setRows(nextRows);
    setCols(nextCols);
    setMode(snapshot.mode);
    setGroupCount(Math.max(2, Math.min(10, snapshot.groupCount)));
    setGroupSource(snapshot.groupSource ?? 'auto');
    setExamSkipRow(!!snapshot.examSkipRow);
    setExamSkipCol(!!snapshot.examSkipCol);
    setStartFrom(snapshot.startFrom === 'center' ? 'center' : snapshot.startFrom);
    setSmartClusterStrategy(snapshot.smartClusterStrategy ?? 'orgFrontWeighted');
    setWindowOnLeft(!!snapshot.windowOnLeft);
    setColAisles((snapshot.colAisles || []).filter(a => a >= 0 && a < nextCols - 1));
    setRowAisles((snapshot.rowAisles || []).filter(a => a >= 0 && a < nextRows - 1));
    setDisabledSeats(new Set((snapshot.disabledSeats || []).filter(key => {
      const [r, c] = key.split('-').map(Number);
      return Number.isFinite(r) && Number.isFinite(c) && r >= 0 && r < nextRows && c >= 0 && c < nextCols;
    })));
    setLockedSeats(new Set(((snapshot as any).lockedSeats || []).filter((key: string) => {
      const [r, c] = key.split('-').map(Number);
      return Number.isFinite(r) && Number.isFinite(c) && r >= 0 && r < nextRows && c >= 0 && c < nextCols;
    })));
    setSeats(nextSeats);
    restoredClassroomRef.current = true;
  }, [students]);

  useEffect(() => {
    if (!restoredClassroomRef.current) return;
    saveClassroomSnapshot(buildClassroomSnapshot());
  }, [rows, cols, mode, groupCount, groupSource, smartClusterStrategy, disabledSeats, lockedSeats, examSkipRow, examSkipCol, startFrom, windowOnLeft, colAisles, rowAisles, seats, zones, students, zoneRosterNeedsReview]);

  const applyZoneSeating = () => {
    const result = arrangeSeatZones({ zones, rows, cols, seats, closed: disabledSeats, locked: lockedSeats, doorOnRight: windowOnLeft });
    if (result.errors.length) { toast.error(result.errors.join('；')); return; }
    if (seats.flat().some(Boolean) && !window.confirm('按区域重新安排绑定班级；区域内未锁定座位将重排，区域外其他人员和锁位保留。确定继续？')) return;
    pushHistory();
    const members = zones.flatMap(z => z.students);
    const roster = completeSeatRoster(result.seats, members, students);
    retainedSeatRosterRef.current = roster;
    syncedRosterRef.current = [];
    replaceStudents(restoreSeatRosterStudents(result.seats, roster, students));
    setSeats(result.seats);
    setLeavePool([]);
    setCrossClassSeating(true);
    setZoneRosterNeedsReview(false);
    setRestoredSeatVersion(v => v + 1);
    resetCheckinQr();
    toast.success(`分区排座完成：${result.seats.flat().filter(Boolean).length}人已就座`);
  };

  const classroomIndex = () => {
    const numbers = new Map([...retainedSeatRosterRef.current, ...students].map(s => [s.name, s.studentNumber]));
    const entries = buildClassroomSeatIndex(seats, disabledSeats, windowOnLeft, numbers, indexLabelMode);
    const selectedZone = zones.find(z => z.id === exportZoneId);
    return withSeatIndexZones(selectedZone ? entries.filter(e => zoneAt([selectedZone], e.row - 1, windowOnLeft ? cols - e.col : e.col - 1)) : entries, zones, windowOnLeft, cols);
  };

  // Keyboard shortcuts: Ctrl/Cmd+Z = undo, Ctrl/Cmd+Shift+Z or Ctrl+Y = redo.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  const buildVisualGrid = () => {
    if (seats.length === 0) return null;
    const elements: React.ReactNode[] = [];
    const totalVisualCols = cols + colAisles.length;
    const doorOnRight = windowOnLeft;
    const seatAreaStartCol = doorOnRight ? 1 : 2;
    const rowLabelCol = doorOnRight ? totalVisualCols + 1 : 1;
    const seatAreaStartRow = 2;

    const realToVisualCol = (realCol: number) => { let offset = 0; for (const a of colAisles) { if (realCol > a) offset++; } return realCol + offset; };
    const toGridCol = (visualCol: number) => seatAreaStartCol + visualCol;

    for (let ci = 0; ci < cols; ci++) {
      const visualCol = realToVisualCol(ci);
      const displayCol = doorOnRight ? cols - ci : ci + 1;
      const colDisabled = isColFullyDisabled(ci);
      elements.push(
        <div key={`col-label-${ci}`} style={{ gridRow: 1, gridColumn: toGridCol(visualCol) }} className="w-16 h-12 flex items-center justify-center">
          <button type="button" onClick={() => toggleColDisabled(ci)}
            className={`inline-flex items-center justify-center h-5 px-2 rounded-full text-[10px] leading-none whitespace-nowrap select-none border shadow-xs transition-colors ${colDisabled ? 'bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/20' : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/15'}`}
            title={colDisabled ? t('seat.enableCol') : t('seat.disableCol')}
          >
            {t('seat.colLabel').replace('{0}', String(displayCol))}
          </button>
        </div>
      );
    }

    for (let ri = 0; ri < rows; ri++) {
      for (let ci = 0; ci < cols; ci++) {
        const visualCol = realToVisualCol(ci);
        const name = seats[ri]?.[ci] ?? null;
        const isDragging = dragFrom?.r === ri && dragFrom?.c === ci;
        const isOver = dropTarget?.r === ri && dropTarget?.c === ci;
        const isDisabled = disabledSeats.has(seatKey(ri, ci));
        const isLocked = lockedSeats.has(seatKey(ri, ci));
        const seatZone = zoneAt(zones, ri, ci);
        const zoneIdx = seatZone ? zones.indexOf(seatZone) : -1;
        const zoneColor = zoneIdx >= 0 ? zoneColorVar(zoneIdx) : undefined;
        const inDraft = !!canvasZone && zoneContains(canvasZone.draft, ri, ci);
        const dimmed = !!focusZoneId && zones.some(z => z.id === focusZoneId) && seatZone?.id !== focusZoneId;

        elements.push(
          <div key={`seat-${ri}-${ci}`} draggable={!canvasZone && !!name && !isDisabled && !isLocked}
            data-seat={`${ri}-${ci}`}
            data-seat-name={name || undefined}
            data-seat-zone={seatZone?.name}
            data-seat-locked={isLocked ? 'true' : undefined}
            data-disabled-seat={isDisabled ? 'true' : undefined}
            onDragStart={() => handleDragStart(ri, ci)}
            onDragOver={e => { if (isDisabled) return; const raw = e.dataTransfer.getData('text/plain'); const isStudentDrag = raw.startsWith('student:') || e.dataTransfer.types.includes('application/x-student-name'); if (isStudentDrag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDropTarget({ r: ri, c: ci }); showStudentDropHint(e, { occupant: name || undefined }); return; } const isAisleDrag = !!draggingAisle || !!draggingAisleRef.current || raw.startsWith('col:') || raw.startsWith('row:'); if (isAisleDrag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; return; } handleDragOver(e, ri, ci); }}
            onDragLeave={handleStudentDragLeave}
            onDrop={e => { clearStudentDropHint(e); if (isDisabled) return; const raw = e.dataTransfer.getData('text/plain'); const studentName = raw.startsWith('student:') ? raw.slice('student:'.length) : e.dataTransfer.getData('application/x-student-name'); if (studentName) { e.preventDefault(); setSeats(prev => { const next = prev.map(row => [...row]); let existingR = -1, existingC = -1; for (let r = 0; r < next.length; r++) { for (let c = 0; c < (next[r]?.length || 0); c++) { if (next[r][c] === studentName) { existingR = r; existingC = c; break; } } if (existingR >= 0) break; } const targetName = next[ri]?.[ci] ?? null; if (existingR >= 0) { next[existingR][existingC] = targetName; } next[ri][ci] = studentName; return next; }); setLeavePool(p => p.filter(x => x.name !== studentName)); setDragFrom(null); setDropTarget(null); return; } const [dragType, dragIndex] = raw.split(':'); const parsedIndex = Number(dragIndex); const currentAisle = draggingAisle ?? draggingAisleRef.current; const isColAisleDrag = currentAisle?.type === 'col' || (dragType === 'col' && Number.isFinite(parsedIndex)); const isAnyAisleDrag = !!currentAisle || dragType === 'col' || dragType === 'row'; if (isColAisleDrag) { const targetIndex = Math.min(ci, cols - 2); handleAisleDropOnGap(e, 'col', targetIndex); return; } if (isAnyAisleDrag) { e.preventDefault(); return; } handleDrop(e, ri, ci); }}
            onDragEnd={handleDragEnd}
            onClick={e => {
              if (canvasZone) return;
              // Shift+click on a seated student toggles a lock; plain click on an empty seat disables it.
              if (e.shiftKey && name) { toggleLocked(ri, ci); return; }
              if (e.shiftKey && isLocked) { toggleLocked(ri, ci); return; }
              if (!name) toggleDisabled(ri, ci);
            }}
            onDoubleClick={() => { if (name && !isDisabled) moveToLeavePool(ri, ci, name); }}
            title={isLocked ? '已锁定（Shift+点击解锁，自动排座时保持不动）' : name ? 'Shift+点击锁定该学生位置 · 双击移入请假池' : undefined}
            style={{ gridRow: getVisualRow(ri, rowAisles) + seatAreaStartRow, gridColumn: toGridCol(visualCol), ...(zoneColor && !isDisabled && !isLocked ? { backgroundColor: `hsl(${zoneColor} / ${name ? 0.14 : 0.08})` } : {}), ...(dimmed ? { opacity: 0.25 } : {}) }}
            className={`relative overflow-hidden w-16 h-12 ${inDraft ? 'outline-2 outline-offset-1 outline-primary' : ''} rounded-lg border text-xs flex items-center justify-center transition-all select-none
              ${isDisabled ? 'bg-destructive/10 border-destructive/30 text-destructive cursor-pointer'
                : isLocked ? `bg-amber-50 dark:bg-amber-950/40 border-amber-400/70 text-foreground shadow-card cursor-not-allowed ring-1 ring-amber-300/60`
                : name ? `bg-card border-border text-foreground shadow-card cursor-grab active:cursor-grabbing hover:border-primary/40 ${isDragging ? 'opacity-30 scale-90' : ''} ${isOver ? 'ring-2 ring-primary/40 border-primary/40 scale-105' : ''}`
                : `bg-muted/50 border-dashed border-border text-muted-foreground cursor-pointer hover:border-destructive/40 ${isOver && dragFrom ? 'ring-2 ring-primary/30 border-primary/30' : ''}`}`}
          >
            {isDisabled ? <X className="w-4 h-4" /> : formatSeatLabel(name)}
            {zoneColor && !isDisabled && <span aria-hidden="true" data-zone-band className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: `hsl(${zoneColor})` }} />}
            {zoneColor && !isDisabled && !isLocked && <span aria-hidden="true" className="absolute top-[3px] right-[3px] text-[8px] font-semibold leading-none" style={{ color: `hsl(${zoneColor})` }}>{zoneLetter(zoneIdx)}</span>}
            {isLocked && !isDisabled && (
              <Lock className="absolute top-[2px] right-[2px] w-2.5 h-2.5 text-amber-600 dark:text-amber-400" aria-label="locked" />
            )}
          </div>
        );
      }

      const rowDisabled = isRowFullyDisabled(ri);
      elements.push(
        <div key={`row-label-${ri}`} style={{ gridRow: getVisualRow(ri, rowAisles) + seatAreaStartRow, gridColumn: rowLabelCol }} className="w-16 h-12 flex items-center justify-center">
          <button type="button" onClick={() => toggleRowDisabled(ri)}
            className={`inline-flex items-center justify-center h-5 px-2 rounded-full text-[10px] leading-none whitespace-nowrap select-none border shadow-xs transition-colors ${rowDisabled ? 'bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/20' : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/15'}`}
            title={rowDisabled ? t('seat.enableRow') : t('seat.disableRow')}
          >
            {t('seat.rowLabel').replace('{0}', String(ri + 1))}
          </button>
        </div>
      );

      for (const aisleAfterCol of colAisles) {
        const visualCol = aisleAfterCol + colAisles.filter(a => a < aisleAfterCol).length + 1;
        const isPointerDraggingThis = pointerDraggingColAisle === aisleAfterCol;
        elements.push(
          <div key={`col-aisle-${ri}-${aisleAfterCol}`} onMouseDown={e => startColAislePointerDrag(e, aisleAfterCol)}
            style={{ gridRow: getVisualRow(ri, rowAisles) + seatAreaStartRow, gridColumn: toGridCol(visualCol) }}
            className={`w-16 h-12 flex items-center justify-center transition-colors ${isPointerDraggingThis ? 'cursor-grabbing' : 'cursor-grab'} group`}
            title={t('seat.dragAisle')} onDoubleClick={e => handleColAisleDoubleClick(e, aisleAfterCol)}>
            <div className={`w-0.5 h-8 rounded transition-colors ${isPointerDraggingThis ? 'bg-primary' : 'bg-border group-hover:bg-primary/40'}`} />
          </div>
        );
      }

      if (rowAisles.includes(ri)) {
        const aisleVisualRow = getVisualRow(ri, rowAisles) + seatAreaStartRow + 1;
        for (let ci = 0; ci < totalVisualCols; ci++) {
          elements.push(
            <div key={`row-aisle-${ri}-${ci}`} draggable={ci === 0}
              onDragStart={ci === 0 ? (e => handleAisleDragStart(e, 'row', ri)) : undefined}
              onDragEnd={ci === 0 ? handleAisleDragEnd : undefined}
              style={{ gridRow: aisleVisualRow, gridColumn: toGridCol(ci) }}
              className={`w-16 h-12 flex items-center justify-center ${ci === 0 ? 'cursor-grab active:cursor-grabbing' : ''} group`}
              title={ci === 0 ? t('seat.dragAisleRow') : undefined}
              onDoubleClick={ci === 0 ? () => removeRowAisle(ri) : undefined}>
              <div className="w-8 h-0.5 bg-border group-hover:bg-primary/40 rounded transition-colors" />
            </div>
          );
        }
      }
    }

    if (draggingAisle?.type === 'col') {
      for (let ci = 0; ci < cols - 1; ci++) {
        if (colAisles.includes(ci) && ci !== draggingAisle.index) continue;
        const visualCol = realToVisualCol(ci);
        const isPointerTarget = pointerDraggingColAisle !== null && pointerColDropTarget === ci;
        elements.push(
          <div key={`col-drop-${ci}`} onDragOver={handleAisleDragOver} onDrop={e => handleAisleDropOnGap(e, 'col', ci)}
            onMouseEnter={() => { if (pointerDraggingColAisle !== null) setPointerColDropTarget(ci); }}
            onMouseUp={e => { if (pointerDraggingColAisle === null) return; e.preventDefault(); finishColAislePointerDrag(ci); }}
            style={{ gridRow: `${seatAreaStartRow} / -1`, gridColumn: toGridCol(colAisles.includes(ci) ? visualCol + 1 : visualCol), pointerEvents: 'all' }}
            className={`w-16 z-10 relative ${isPointerTarget ? 'bg-primary/20 border-2 border-dashed border-primary/60 rounded-lg' : ci === draggingAisle.index ? '' : 'bg-primary/10 border-2 border-dashed border-primary/30 rounded-lg'}`}
          />
        );
      }
    }

    if (draggingAisle?.type === 'row') {
      for (let ri = 0; ri < rows - 1; ri++) {
        if (rowAisles.includes(ri) && ri !== draggingAisle.index) continue;
        const visualRow = getVisualRow(ri, rowAisles);
        elements.push(
          <div key={`row-drop-${ri}`} onDragOver={handleAisleDragOver} onDrop={e => handleAisleDropOnGap(e, 'row', ri)}
            style={{ gridRow: visualRow + seatAreaStartRow, gridColumn: `${seatAreaStartCol} / ${seatAreaStartCol + totalVisualCols}`, pointerEvents: 'all' }}
            className={`h-12 z-10 relative ${ri === draggingAisle.index ? '' : 'bg-primary/10 border-2 border-dashed border-primary/30 rounded-lg'}`}
          />
        );
      }
    }

    const totalVisualRows = rows + rowAisles.length + 1;

    zones.forEach((zone, index) => {
      if (zone.rowStart < 0 || zone.colStart < 0 || zone.rowEnd >= rows || zone.colEnd >= cols) return;
      if (zone.added?.length || zone.removed?.length) {
        // Irregular zone after Ctrl/⌘-click adjustments: outline each seat instead of one rectangle.
        zoneCells(zone, new Set()).forEach(({ r, c }, i) => {
          if (r >= rows || c >= cols) return;
          const vr = getVisualRow(r, rowAisles) + seatAreaStartRow;
          const gc = toGridCol(realToVisualCol(c));
          elements.push(<div key={`zone-cell-${zone.id}-${r}-${c}`} aria-hidden="true" className="pointer-events-none z-10 border-2 border-dashed rounded-md relative" style={{ gridRow: `${vr} / ${vr + 1}`, gridColumn: `${gc} / ${gc + 1}`, borderColor: `hsl(${zoneColorVar(index)})`, opacity: focusZoneId && focusZoneId !== zone.id ? 0.3 : 1 }}>
            {i === 0 && <span className="absolute top-0 left-0 bg-background text-[9px] font-semibold leading-none px-0.5" style={{ color: `hsl(${zoneColorVar(index)})` }}>{zoneLetter(index)}</span>}
          </div>);
        });
        return;
      }
      const firstRow = getVisualRow(zone.rowStart, rowAisles) + seatAreaStartRow;
      const lastRow = getVisualRow(zone.rowEnd, rowAisles) + seatAreaStartRow;
      elements.push(<div key={`zone-outline-${zone.id}`} aria-hidden="true" className="pointer-events-none z-10 border-2 border-dashed rounded-md relative"
        style={{ gridRow: `${firstRow} / ${lastRow + 1}`, gridColumn: `${toGridCol(realToVisualCol(zone.colStart))} / ${toGridCol(realToVisualCol(zone.colEnd)) + 1}`, borderColor: `hsl(${zoneColorVar(index)})`, opacity: focusZoneId && focusZoneId !== zone.id ? 0.3 : 1 }}>
        <span className="absolute -top-2 left-1 bg-background rounded-sm text-[10px] font-semibold leading-none px-1 py-0.5" style={{ color: `hsl(${zoneColorVar(index)})` }}>{zoneLetter(index)} · {zone.name}</span>
      </div>);
    });

    return (
      <div className={`inline-grid gap-1.5 relative shrink-0 ${canvasZone ? 'touch-none select-none cursor-crosshair' : ''}`}
        onPointerDown={canvasZone ? e => {
          const el = (e.target as HTMLElement).closest<HTMLElement>('[data-seat]'); if (!el) return;
          const [r, c] = (el.dataset['seat'] || '').split('-').map(Number);
          canvasZone.begin(r ?? 0, c ?? 0, e.ctrlKey || e.metaKey);
          if (!(e.ctrlKey || e.metaKey)) e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
        } : undefined}
        onPointerMove={canvasZone ? e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-seat]'); if (!el) return;
          const [r, c] = (el.dataset['seat'] || '').split('-').map(Number);
          canvasZone.move(r ?? 0, c ?? 0);
        } : undefined}
        onPointerUp={canvasZone ? () => canvasZone.end() : undefined}
        onPointerCancel={canvasZone ? () => canvasZone.end() : undefined}
        style={{ gridTemplateColumns: `repeat(${totalVisualCols + 1}, 4rem)`, gridTemplateRows: `repeat(${totalVisualRows}, 3rem)` }}>
        {elements}
      </div>
    );
  };

  return (
    <div data-testid="seat-chart-panel" className="flex-1 p-4 sm:p-8 pb-[max(1rem,env(safe-area-inset-bottom))] overflow-auto">
      <div className="mx-auto w-full max-w-[1600px]">
        {/* 1. 教室类型选择 */}
        <div className="flex flex-wrap gap-2 mb-5 pb-1">
          {SCENES.map(s => (
            <button key={s.id} onClick={() => setScene(s.id)}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-all border ${scene === s.id ? 'bg-primary text-primary-foreground border-primary shadow-soft' : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted'}`}
              title={s.desc}>{s.label}</button>
          ))}
        </div>

        {isClassroomScene && (
          <>
            <SeatCapacityBanner health={capacityHealth} onExpand={expandClassroom} expandLabel={zones.length && !zoneRosterNeedsReview ? '调整分区容量' : `一键扩容 · 增加 ${expandedRows - rows} 排`} hint={zones.length && !zoneRosterNeedsReview ? '分区排座按各区容量校验；增加全场席位不会扩大已有分区，请检查分区与班级人数。' : undefined} />
            <SeatParametersPanel sceneLabel={SCENES.find(s => s.id === scene)?.label}>
            <div className="space-y-4">
            {/* 2. 教室结构设置卡片（可折叠） */}
            <div className="mb-4 p-0 rounded-xl border border-border/60 bg-muted/10 overflow-hidden">
              <button
                className="w-full flex items-center justify-between px-4 py-2 font-semibold text-base focus:outline-hidden select-none hover:bg-muted/30 transition-colors"
                onClick={() => setStructureOpen(v => !v)}
                aria-expanded={structureOpen}
                type="button"
              >
                <span>教室结构设置</span>
                <span className={`transition-transform ${structureOpen ? '' : 'rotate-90'}`}>▼</span>
              </button>
              {structureOpen && (
                <div className="px-4 pb-4 pt-2">
                  <div className="flex flex-wrap gap-4 items-center mb-2">
                    <label className="flex items-center gap-1 text-sm">
                      前门位置：
                      <select
                        value={frontDoorPosition}
                        onChange={e => setFrontDoorPosition(e.target.value as DoorPosition)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                      >
                        <option value="top">上方</option>
                        <option value="bottom">下方</option>
                        <option value="left">左侧</option>
                        <option value="right">右侧</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1 text-sm">
                      后门位置：
                      <select
                        value={backDoorPosition}
                        onChange={e => setBackDoorPosition(e.target.value as DoorPosition)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                      >
                        <option value="top">上方</option>
                        <option value="bottom">下方</option>
                        <option value="left">左侧</option>
                        <option value="right">右侧</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1 text-sm">
                      学生入场门：
                      <select
                        value={entryDoorMode}
                        onChange={e => setEntryDoorMode(e.target.value as EntryDoorMode)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                      >
                        <option value="front">仅前门</option>
                        <option value="back">仅后门</option>
                        <option value="both">前后门都可</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      {t('seat.rows')}
                      <Input type="number" min={2} value={rows} onChange={e => setRows(normalizeClassroomDimension(Number(e.target.value)))} className="w-14 h-8 text-center" />
                    </label>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      {t('seat.cols')}
                      <Input type="number" min={2} value={cols} onChange={e => setCols(normalizeClassroomDimension(Number(e.target.value)))} className="w-14 h-8 text-center" />
                    </label>
                    <Button variant="outline" size="sm" onClick={addColAisle} className="gap-1 text-xs h-8" title={t('seat.colAisle')}>
                      <Plus className="w-3 h-3" /> {t('seat.colAisle')}
                    </Button>
                    <Button variant="outline" size="sm" onClick={addRowAisle} className="gap-1 text-xs h-8" title={t('seat.rowAisle')}>
                      <Plus className="w-3 h-3" /> {t('seat.rowAisle')}
                    </Button>
                    <button
                      onClick={() => {
                        setWindowOnLeft(prev => !prev);
                        const flipLR = (p: DoorPosition): DoorPosition =>
                          p === 'left' ? 'right' : p === 'right' ? 'left' : p;
                        setFrontDoorPosition(prev => flipLR(prev));
                        setBackDoorPosition(prev => flipLR(prev));
                      }}
                      className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title={t('seat.swapDoorWindow')}
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                    </button>
                  </div>
                  {(colAisles.length > 0 || rowAisles.length > 0) && (
                    <div className="flex flex-wrap gap-2 mb-2">
                      {colAisles.map(a => (
                        <span key={`ca-${a}`} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-muted text-xs text-muted-foreground">
                          {t('seat.colAisleAfter').replace('{0}', String(a + 1))}
                          <button onClick={() => removeColAisle(a)} className="hover:text-destructive"><X className="w-3 h-3" /></button>
                        </span>
                      ))}
                      {rowAisles.map(a => (
                        <span key={`ra-${a}`} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-muted text-xs text-muted-foreground">
                          {t('seat.rowAisleAfter').replace('{0}', String(a + 1))}
                          <button onClick={() => removeRowAisle(a)} className="hover:text-destructive"><X className="w-3 h-3" /></button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. 排座策略设置卡片（可折叠） */}
            <div className="mb-4 p-0 rounded-xl border border-border/60 bg-muted/10 overflow-hidden">
              <button
                className="w-full flex items-center justify-between px-4 py-2 font-semibold text-base focus:outline-hidden select-none hover:bg-muted/30 transition-colors"
                onClick={() => setStrategyOpen(v => !v)}
                aria-expanded={strategyOpen}
                type="button"
              >
                <span>排座策略设置</span>
                <span className={`transition-transform ${strategyOpen ? '' : 'rotate-90'}`}>▼</span>
              </button>
              {strategyOpen && (
                <div className="px-4 pb-4 pt-2">
                  <div className="flex flex-wrap gap-3 items-center">
                    <label
                      className="flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg border border-border bg-card cursor-pointer"
                      title="勾选后，再次排座会保留已就座学生，只把新加载的班级名单排入剩余空位（可反复加载新班级接序排座）"
                    >
                      <input
                        type="checkbox"
                        checked={crossClassSeating}
                        onChange={e => setCrossClassSeating(e.target.checked)}
                      />
                      <span className={crossClassSeating ? 'text-foreground font-medium' : 'text-muted-foreground'}>跨班级接序排座</span>
                    </label>
                    {MODES.map(m => (
                      <button key={m.id} onClick={() => setMode(m.id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${mode === m.id ? 'bg-primary text-primary-foreground border-primary shadow-soft' : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted'}`}
                        title={m.desc}>{m.icon}{m.label}</button>
                    ))}
                    {needsGroupCount && (
                      <>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          分组来源
                          <select
                            value={groupSource}
                            onChange={e => setGroupSource(e.target.value as SeatGroupSource)}
                            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                          >
                            <option value="auto">自动（优先分组，其次建队）</option>
                            <option value="groups">已分组结果</option>
                            <option value="teams">已建队结果</option>
                            <option value="count">按组数临时分组</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          {t('seat.groups')}
                          <Input type="number" min={2} max={10} value={groupCount} onChange={e => setGroupCount(Math.max(2, Math.min(10, Number(e.target.value))))} className="w-14 h-8 text-center" />
                        </label>
                      </>
                    )}
                    {isExamMode && (
                      <>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={examSkipRow} onChange={e => setExamSkipRow(e.target.checked)} className="accent-primary" />
                          {t('seat.skipRow')}
                        </label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={examSkipCol} onChange={e => setExamSkipCol(e.target.checked)} className="accent-primary" />
                          {t('seat.skipCol')}
                        </label>
                      </>
                    )}
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      {t('seat.startFrom')}
                      <select value={startFrom} onChange={e => setStartFrom(e.target.value as StartFrom)} className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm">
                        <option value="door">{t('seat.fromDoor')}</option>
                        <option value="window">{t('seat.fromWindow')}</option>
                        <option value="center">居中开始</option>
                      </select>
                    </label>
                    {mode === 'smartCluster' && (
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        智慧集中策略
                        <select
                          value={smartClusterStrategy}
                          onChange={e => setSmartClusterStrategy(e.target.value as SmartClusterStrategy)}
                          className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                        >
                          <option value="orgFrontWeighted">策略1：前排优先 + 按单位人数分列</option>
                          <option value="classic">经典聚类</option>
                        </select>
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      性别排座
                      <select
                        value={genderSeatPolicy}
                        onChange={e => setGenderSeatPolicy(e.target.value as GenderSeatPolicy)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                      >
                        <option value="none">不限制</option>
                        <option value="alternate">男女间隔</option>
                        <option value="cluster">男女集中</option>
                        <option value="alternateRows">男女隔行</option>
                      </select>
                    </label>
                    {genderSeatPolicy !== 'none' && (
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        起始性别
                        <select
                          value={genderFirst}
                          onChange={e => setGenderFirst(e.target.value as GenderFirst)}
                          className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                        >
                          <option value="male">男生在前</option>
                          <option value="female">女生在前</option>
                        </select>
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      性别标识
                      <select
                        value={genderMarkerStyle}
                        onChange={e => setGenderMarkerStyle(e.target.value as GenderMarkerStyle)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
                      >
                        <option value="suffix">后缀样式</option>
                        <option value="badge">徽章样式</option>
                      </select>
                    </label>
                    {genderSeatPolicy === 'alternateRows' && (
                      <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={centerRowsByGender}
                          onChange={e => setCenterRowsByGender(e.target.checked)}
                          className="accent-primary"
                        />
                        居中排列
                      </label>
                    )}
                    {genderSeatPolicy !== 'none' && (
                      <div className="text-xs text-muted-foreground rounded-md border border-border/60 px-2 py-1 bg-background/70">
                        男 {genderStats.male} / 女 {genderStats.female} / 未知 {genderStats.unknown}
                      </div>
                    )}
                  </div>
                  {mode === 'studentNo' && <StudentNoPreview students={students} />}
                  <SeatRuleComposer

                    state={{
                      mode,
                      genderPolicy: genderSeatPolicy,
                      smartClusterStrategy,
                      groupSource,
                      startFrom,
                      examSkipRow,
                      examSkipCol,
                    }}
                    onQuickFix={(loserId) => {
                      if (loserId.startsWith('gender:')) setGenderSeatPolicy('none');
                      else if (loserId.startsWith('group:')) setGroupSource('auto');
                      else if (loserId.startsWith('mode:')) setMode('verticalS');
                    }}
                  />
                </div>
              )}
            </div>


            </div>
            </SeatParametersPanel>

            <SeatActionBar
              edit={<>
              <Button onClick={zones.length && !zoneRosterNeedsReview ? applyZoneSeating : autoSeat} className="gap-2">
                <LayoutGrid className="w-4 h-4" /> {t('seat.autoSeat')}
              </Button>
              <Button
                variant="outline"
                className="gap-2"
                onClick={undo}
                disabled={undoStack.length === 0}
                title={t('seat.toolbar.undoTip')}
              >
                <Undo2 className="w-4 h-4" /> {t('seat.toolbar.undo')}{undoStack.length > 0 ? `（${undoStack.length}）` : ''}
              </Button>
              <Button
                variant="outline"
                className="gap-2"
                onClick={redo}
                disabled={redoStack.length === 0}
                title={t('seat.toolbar.redoTip')}
              >
                <Redo2 className="w-4 h-4" /> {t('seat.toolbar.redo')}{redoStack.length > 0 ? `（${redoStack.length}）` : ''}
              </Button>
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => {
                  if (lockedRef.current.size > 0) {
                    if (!window.confirm(t('seat.toolbar.clearLockedConfirm'))) return;
                  }
                  pushHistory();
                  setSeats(Array.from({ length: rows }, () => Array.from({ length: cols }, () => null)));
                  setLockedSeats(new Set());
                }}
                title={t('seat.toolbar.clearTip')}
              >
                <X className="w-4 h-4" /> {t('seat.toolbar.clear')}
              </Button>
              <Button variant="outline" onClick={() => setRosterLoaderOpen(true)} className="gap-2">
                <Users className="w-4 h-4" /> {t('seat.roster.title')}
              </Button>
              <Button variant={zonesOpen ? 'secondary' : 'outline'} aria-expanded={zonesOpen} onClick={() => setZonesOpen(v => !v)} className="gap-2"><LayoutGrid className="w-4 h-4" />会场分区{zones.length ? `（${zones.length}）` : ''}</Button>
</>}
              manage={<>
              <div className="flex w-full sm:w-auto min-w-0 items-center gap-2">
                <Input
                  type="text"
                  aria-label="座位方案名称"
                  value={recordName}
                  onChange={e => setRecordName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    void saveClassroomToHistory();
                  }}
                  placeholder="输入方案名称（用于保存/导出）"
                  className="h-9 min-w-0 flex-1 sm:w-56 sm:flex-none"
                />
                <Button variant="outline" onClick={saveClassroomToHistory} className="shrink-0 gap-2" disabled={seats.length === 0}>
                  <Save className="w-4 h-4" /> {t('seat.toolbar.saveHistory')}
                </Button>
              </div>
              <SeatHistorySelect
                items={visibleHistoryItems}
                value={selectedHistoryId}
                onChange={setSelectedHistoryId}
                placeholder={t('seat.toolbar.selectHistory')}
                showAllClasses={showAllHistoryClasses}
                onShowAllClasses={setShowAllHistoryClasses}
                className="h-8 min-w-0 max-w-60 px-2 rounded-md border border-input bg-background text-foreground text-sm"
              />
              <Button variant="outline" onClick={restoreClassroomFromHistory} disabled={!selectedHistoryId} className="gap-2">
                <RotateCcw className="w-4 h-4" /> {t('seat.toolbar.restoreHistory')}
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!selectedHistoryId}
                title={t('seat.toolbar.renameTip')}
                onClick={async () => {
                  const id = selectedHistoryId;
                  const current = historyItems.find(h => h.id === id);
                  if (!id || !current) return;
                  const next = window.prompt(t('seat.toolbar.renamePrompt'), current.name)?.trim();
                  if (!next || next === current.name) return;
                  await renameCloudSeatHistory(id, next);
                  renameSeatHistoryLocal('classroom', id, next);
                  setHistoryItems(prev => prev.map(h => (h.id === id ? { ...h, name: next } : h)));
                  toast.success(t('seat.toolbar.renamed'));
                }}
              >
                <Pencil className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                disabled={!selectedHistoryId}
                title={t('seat.toolbar.deleteTip')}
                onClick={async () => {
                  const id = selectedHistoryId;
                  if (!id) return;
                  if (!window.confirm(t('seat.toolbar.deleteConfirm'))) return;
                  await deleteCloudSeatHistory(id);
                  deleteSeatHistoryLocal('classroom', id);
                  setHistoryItems(prev => prev.filter(h => h.id !== id));
                  setSelectedHistoryId('');
                  toast.success(t('seat.toolbar.deleted'));
                }}
              >
                <Trash2 className="w-4 h-4" />
              </Button>

</>}
              delivery={<><SeatCheckinAction onClick={() => { if (!students.length && !checkinStudentNames.length) { toast.info(workflow.prepare); return; } setCheckinOpen(true); }} />
              {seats.length > 0 && (
                <SeatShareQR
                  classLabel={activeClassContext.label}
                  recordName={recordName}
                  signature={JSON.stringify([seats, Array.from(disabledSeats), windowOnLeft, indexLabelMode, colAisles, rowAisles, zones])}
                  buildPayload={() => {
                    const payload = buildSeatLookupPayload({
                      seats, disabledSeats, doorOnRight: windowOnLeft, colAisles, rowAisles,
                      labels: buildClassroomSeatIndex(seats, disabledSeats, windowOnLeft, undefined, indexLabelMode),
                      zones,
                    });
                    const seated = payload.entries.map(e => e.name);
                    let groups = buildSeatLookupGroups(loadLastGroups().map(g => ({ name: g.name, members: g.members.map(m => ({ name: m.name, leader: m.isLeader })) })), seated);
                    let groupKind: 'group' | 'team' = 'group';
                    if (groups.length === 0) {
                      groups = buildSeatLookupGroups(loadLastTeams().map(t => ({ name: t.name, members: t.members.map(m => ({ name: m.name, leader: m.isCaptain })) })), seated);
                      groupKind = 'team';
                    }
                    return groups.length ? { ...payload, groups, groupKind } : payload;
                  }}
                />
              )}<SeatChartExport>
              {seats.length > 0 && (
                <div
                  className="flex items-center gap-1 rounded-md border border-border bg-card px-1.5 py-1 text-xs"
                  title="导出 PDF 时，第二页「学生座位快速索引表」里座位的写法"
                >
                  <span className="text-muted-foreground">索引表：</span>
                  {([
                    { value: 'rowcol', label: '第几行第几列' },
                    { value: 'rowno', label: '第几排第几号' },
                  ] as const).map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={indexLabelMode === opt.value}
                      onClick={() => {
                        setIndexLabelMode(opt.value);
                        try { localStorage.setItem(INDEX_LABEL_MODE_KEY, opt.value); } catch { /* ignore */ }
                      }}
                      className={`px-2 py-0.5 rounded-full border transition-colors ${
                        indexLabelMode === opt.value
                          ? 'border-primary/50 bg-primary/10 text-primary'
                          : 'border-transparent text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              {seats.length > 0 && (
                <ExportButtons
                  targetRef={printRef}
                  filename={recordName.trim() || t('seat.exportName')}
                  resolveQrCode={resolveQrCode}
                  titleValue={recordName}
                  onTitleChange={setRecordName}
                  hideTitleInput
                  getSeatIndex={classroomIndex}
                  seatIndexNote={`${CLASSROOM_INDEX_NOTES[indexLabelMode]}${exportZoneId ? ` · ${zones.find(z => z.id === exportZoneId)?.name || '全场'}` : ''}`}
                />
              )}
              {zones.length > 0 && <label className="flex items-center gap-2 text-sm">打印名单范围<select aria-label="打印名单范围" className="h-8 max-w-48 min-w-0 border border-input bg-background rounded-md px-2" value={exportZoneId} onChange={e => setExportZoneId(e.target.value)}><option value="">全场总索引</option>{zones.map(z => <option key={z.id} value={z.id}>{z.name} · {z.className}</option>)}</select></label>}

              {zones.length > 0 && seats.length > 0 && <SeatZoneExport zones={zones} seats={seats} closed={disabledSeats} rows={rows} cols={cols} doorOnRight={windowOnLeft} title={recordName} students={students} labelMode={indexLabelMode} />}</SeatChartExport></>}
            />

            {zonesOpen && <SeatZonePanel rows={rows} cols={cols} doorOnRight={windowOnLeft} disabled={disabledSeats} zones={zones} students={students} onChange={setZones} onArrange={applyZoneSeating} onCanvasSelect={setCanvasZone} />}

            {seats.length > 0 && (
              <div className="mb-3 rounded-md border border-border/60 bg-muted/10 px-2 py-2">
                <button
                  type="button"
                  onClick={() => setAlignPanelOpen(o => !o)}
                  className="flex items-center gap-1 text-xs font-medium text-foreground/80"
                >
                  <span>{t('seat.custom.alignmentTitle') || '座椅自动对齐与等间距'}</span>
                  <span>{alignPanelOpen ? '▲' : '▼'}</span>
                </button>
                {alignPanelOpen && (
                  <SeatAlignmentPanel
                    className="mt-2"
                    rows={rows}
                    segments={alignSegments}
                    getAlign={getAlignment}
                    onSetAlign={handleSetAlignment}
                    onApplyAll={handleApplyAllAlignment}
                  />
                )}
              </div>
            )}



            {/* 5. 组织图例 */}
            {organizationLegend.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3 rounded-md border border-border/60 bg-muted/20 px-2 py-2">
                {organizationLegend.map(([organization, colorClass]) => (
                  <span key={organization} className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-background border border-border/60 text-xs">
                    <span className={`inline-block w-2 h-2 rounded-full bg-current ${colorClass}`} />
                    <span className={colorClass}>{organization}</span>
                  </span>
                ))}
              </div>
            )}

            {/* 6. 座位可视化与主内容区 */}
            {canvasZone && <div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-sm text-foreground">正在座位图上框选「{canvasZone.draft.name}」：拖动框选矩形；按住 Ctrl（Mac 按 ⌘）单击增选或移除单个座位 · 已选 {zoneCells(canvasZone.draft, disabledSeats).length} 座<Button size="sm" variant="outline" className="ml-auto" onClick={() => canvasZone.exit()}>完成框选</Button></div>}
            <div ref={printRef}>
              {zones.length > 0 && <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-foreground" data-zone-legend>{zones.map((z, i) => <button type="button" key={z.id} aria-pressed={focusZoneId === z.id} title={focusZoneId === z.id ? '再次点击取消聚焦' : '点击聚焦该区域'} onClick={() => setFocusZoneId(v => v === z.id ? null : z.id)} className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-left transition-colors ${focusZoneId === z.id ? 'border-foreground/40 bg-muted' : 'border-transparent hover:bg-muted/60'} ${focusZoneId && focusZoneId !== z.id ? 'opacity-50' : ''}`}><span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: `hsl(${zoneColorVar(i)})` }} />{zoneLetter(i)}. {z.name} · {z.className}（第{z.rowStart + 1}–{z.rowEnd + 1}行，第{Math.min(windowOnLeft ? cols - z.colStart : z.colStart + 1, windowOnLeft ? cols - z.colEnd : z.colEnd + 1)}–{Math.max(windowOnLeft ? cols - z.colStart : z.colStart + 1, windowOnLeft ? cols - z.colEnd : z.colEnd + 1)}列{z.added?.length ? ` +${z.added.length}座` : ''}{z.removed?.length ? ` −${z.removed.length}座` : ''}）</button>)}</div>}
              <div className="mb-4 flex items-center justify-center gap-3">
                <div className="cursor-default select-none" title={windowOnLeft ? t('seat.window') : t('seat.door')}>
                  {windowOnLeft ? <span className={sideIconClass}>🪟</span> : <span className={sideIconClass}>🚪</span>}
                </div>
                <div className="bg-primary/10 text-primary px-8 py-2 rounded-lg text-sm font-medium border border-primary/20">
                  {t('seat.podium')}
                </div>
                <div className="cursor-default select-none" title={windowOnLeft ? t('seat.door') : t('seat.window')}>
                  {windowOnLeft ? <span className={sideIconClass}>🚪</span> : <span className={sideIconClass}>🪟</span>}
                </div>
              </div>
              {seats.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex justify-end">
                    <ZoomControls scale={seatScale} onZoomIn={seatZoomIn} onZoomOut={seatZoomOut} onFit={seatZoomFit} onReset={seatZoomReset} />
                  </div>
                  <div ref={seatScrollRef} className="overflow-auto pb-2 max-h-[75vh]">
                    <div ref={seatContentRef} data-export-unscale className="mx-auto w-fit" style={{ transform: `scale(${seatScale})`, transformOrigin: 'top left' }}>
                      <div className="inline-flex items-stretch gap-2 min-w-max min-h-max">
                        <div className="flex items-center shrink-0">
                          <div className="flex flex-col items-center gap-1 text-[11px] text-muted-foreground">
                            <span className={sideMarkerIconClass}>{windowOnLeft ? '🪟' : '🚪'}</span>
                            <span className="writing-vertical tracking-widest">{windowOnLeft ? t('seat.windowSide') : t('seat.doorSide')}</span>
                          </div>
                        </div>
                        <div className="shrink-0">{buildVisualGrid()}</div>
                        <div className="flex items-center shrink-0">
                          <div className="flex flex-col items-center gap-1 text-[11px] text-muted-foreground">
                            <span className={sideMarkerIconClass}>{windowOnLeft ? '🚪' : '🪟'}</span>
                            <span className="writing-vertical tracking-widest">{windowOnLeft ? t('seat.doorSide') : t('seat.windowSide')}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-20 text-muted-foreground">
                  <p className="text-lg mb-2">{t('seat.emptyTitle')}</p>
                  <p className="text-sm">{t('seat.emptyDesc')}</p>
                </div>
              )}
              {/* Printed copy of the unit color legend: hidden on screen (the
                  live legend sits above the toolbar), revealed by export. */}
              {seats.length > 0 && organizationLegend.length > 0 && (
                <div data-export-only className="hidden mt-4 flex-wrap justify-center gap-x-2 gap-y-1.5 rounded-md border border-border/60 px-3 py-2">
                  <span className="text-[11px] font-medium text-muted-foreground">单位配色：</span>
                  {organizationLegend.map(([organization, colorClass]) => (
                    <span key={organization} className="inline-flex items-center gap-1 text-[11px] leading-normal">
                      {/* A text dot: html2canvas cannot paint bg-current (currentColor) fills. */}
                      <span className={`text-[10px] ${colorClass}`}>●</span>
                      <span className={colorClass}>{organization}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 未就座：名单里新增、还没有座位的学生（不自动安排） */}
            {seats.length > 0 && (
              <div className="mt-4">
                <PendingMembersPanel
                  title={`有 ${unseatedStudents.length} 位同学未就座`}
                  hint="可点击「一键补座」按前排优先补到空座位，或把名字拖到某个座位"
                  fillLabel="一键补座"
                  people={unseatedStudents}
                  onFill={fillUnseated}
                  onChipDragStart={(i, e) => {
                    const name = unseatedStudents[i]?.name;
                    if (!name) return;
                    e.dataTransfer.setData('text/plain', `student:${name}`);
                    e.dataTransfer.setData('application/x-student-name', name);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                />
              </div>
            )}

            {/* 请假池：双击座位移入，双击/拖出恢复 */}
            {seats.length > 0 && (
              <div
                className="mt-4 rounded-xl border border-dashed border-amber-400/60 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2.5"
                onDragOver={e => {
                  const types = Array.from(e.dataTransfer.types || []);
                  if (types.includes('application/x-student-name') || types.includes('text/plain')) e.preventDefault();
                }}
                onDrop={e => {
                  e.preventDefault();
                  const raw = e.dataTransfer.getData('text/plain');
                  const name = raw.startsWith('student:') ? raw.slice('student:'.length) : e.dataTransfer.getData('application/x-student-name');
                  if (!name) return;
                  const found = { r: -1, c: -1 };
                  seatsRef.current.forEach((row, r) => row?.forEach((cell, c) => { if (found.r < 0 && cell === name) { found.r = r; found.c = c; } }));
                  if (found.r >= 0) moveToLeavePool(found.r, found.c, name);
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    请假池（{leavePool.length} 人）
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    双击座位移入请假池 · 双击或拖回座位恢复
                  </span>
                </div>
                {leavePool.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">暂无请假学生。双击座位上的姓名即可请假，其座位空出且不计入签到名单。</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {leavePool.map(entry => (
                      <button
                        key={`${entry.name}-${entry.r}-${entry.c}`}
                        type="button"
                        data-leave-chip={entry.name}
                        draggable
                        onDragStart={e => {
                          e.dataTransfer.setData('text/plain', `student:${entry.name}`);
                          e.dataTransfer.setData('application/x-student-name', entry.name);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDoubleClick={() => restoreFromLeavePool(entry)}
                        title={`原座位：${entry.r + 1}排${entry.c + 1}列 · 双击或拖到座位恢复`}
                        className="px-2.5 py-1 rounded-md border border-amber-400/60 bg-background text-xs text-foreground shadow-xs cursor-grab active:cursor-grabbing hover:border-primary/60"
                      >
                        {entry.name}
                        <span className="ml-1 text-[10px] text-muted-foreground">{entry.r + 1}-{entry.c + 1}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {seats.length > 0 && (
              <p className="text-center text-xs text-muted-foreground mt-4">
                {t('seat.legend')}
                <span className="ml-1">· Shift+点击学生座位可锁定（自动排座时保持不动），再次 Shift+点击解锁。· 双击学生座位可移入下方请假池。</span>
              </p>
            )}
            <MultiClassRosterLoader open={rosterLoaderOpen} onOpenChange={setRosterLoaderOpen} />
            <SeatCheckinDialog key={restoredSeatVersion} open={checkinOpen} onOpenChange={setCheckinOpen} seatData={seats} studentNames={checkinStudentNames} rosterTotal={checkinRosterStats.total} duplicateRosterNames={checkinRosterStats.duplicates} seatAssignmentReady={seatReadiness.ready} seatAssignedCount={seatReadiness.assignedCount} sceneType="classroom"
              sceneConfig={exportSceneConfig} className={recordName.trim()} pngFileName={recordName.trim() || t('seat.exportName')} onSessionCreated={({ checkinUrl }) => handleSessionCreated(checkinUrl)}
              onMergeGuests={(guests) => {
                // Update local seat grid in-place
                setSeats(prev => {
                  const next = prev.map(row => [...row]);
                  for (const g of guests) {
                    if (!g.assignedKey) continue;
                    const [rs, cs] = g.assignedKey.split('-');
                    const r = Number(rs); const c = Number(cs);
                    if (Number.isFinite(r) && Number.isFinite(c) && next[r] && next[r][c] === null) {
                      next[r][c] = g.name;
                    }
                  }
                  return next;
                });
                // Add to official roster (skip duplicates)
                const existing = new Set(students.map(s => s.name));
                for (const g of guests) {
                  if (!existing.has(g.name)) addStudent(g.name);
                }
              }}
            />
          </>
        )}

        {/* 7. 其它场景渲染 */}
        {scene === 'smartClassroom' && (
          <SmartClassroom
            students={students}
            frontDoorPosition={frontDoorPosition}
            backDoorPosition={backDoorPosition}
            entryDoorMode={entryDoorMode}
          />
        )}
        {scene === 'conference' && <ConferenceRoom students={students} />}
        {scene === 'concertHall' && <ConcertHall students={students} />}
        {scene === 'banquet' && <BanquetHall students={students} />}
        {scene === 'computerLab' && <ComputerLab students={students} />}
        {scene === 'artStudio' && <ArtStudio students={students} />}
        {scene === 'customLayout' && <CustomLayout students={students} />}
      </div>
    </div>
  );
}

const getVisualRow = getVisualRowUtil;
