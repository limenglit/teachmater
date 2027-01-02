import { SeatActionBar, SeatCapacityBanner, SeatChartExport, SeatCheckinAction, useSeatWorkflowCopy } from './SeatWorkflow';
import { labCapacity, labExpansion, seatHealth, type LabSide } from '@/lib/seat-capacity';
import { evaluateSeatCheckinReadiness } from '@/lib/seat-checkin-policy';
import { remainingNamesAfterTables } from '@/lib/smart-extra-seats';
import { useState, useRef, useEffect, useMemo, type MouseEvent as ReactMouseEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LayoutGrid, Shuffle, Save, RotateCcw, Trash2, Pencil } from 'lucide-react';
import ExportButtons from '@/components/ExportButtons';
import { buildLabSeatIndex } from '@/lib/seat-index';
import SeatCheckinDialog from '@/components/SeatCheckinDialog';
import { useSeatExportQr } from './useSeatExportQr';
import { acceptStudentDragOver, readDraggedStudentName, handleStudentDragLeave, clearStudentDropHint } from '@/lib/seat-name-drop';
import ZoomControls, { useSceneZoom, useZoomGestures } from './ZoomControls';
import LeavePoolPanel from './LeavePoolPanel';
import type { LeavePoolEntry } from '@/lib/seat-leave-pool';
import { computeLabRoomSize } from '@/lib/computer-lab-room';

import { toast } from 'sonner';
import {
  loadComputerLabSnapshot,
  saveComputerLabSnapshot,
  loadComputerLabHistory,
  saveComputerLabHistory,
  type ComputerLabHistoryItem,
  type ComputerLabRowAssignment,
  deleteSeatHistoryLocal,
  renameSeatHistoryLocal,
} from '@/lib/teamwork-local';
import { saveCloudSeatHistory, deleteCloudSeatHistory, renameCloudSeatHistory, notifySeatHistorySaved } from '@/lib/seat-history-cloud';
import { replaceSeatHistoryLocal } from '@/lib/teamwork-local';
import { defaultSeatHistoryName, withActiveClassContext } from '@/lib/seat-history-class';
import { restoreSeatHistoryClassRoster } from '@/lib/seat-history-restore';
import { useStudents } from '@/contexts/StudentContext';
import { useSeatHistoryCloud } from './useSeatHistoryCloud';
import { useSeatHistoryClassFilter } from './useSeatHistoryClassFilter';
import SeatHistorySelect from './SeatHistorySelect';
import SeatParametersPanel from './SeatParametersPanel';
import { useLanguage, tFormat } from '@/contexts/LanguageContext';

interface Props {
  students: { id: string; name: string; studentNumber?: string }[];
}

type LabSeatMode = 'balanced' | 'groupRow' | 'verticalS' | 'horizontalS';
type LabSeatSide = 'top' | 'bottom' | 'both';
type RefKey = 'window' | 'door' | 'blackboard';
type RefPositions = Record<RefKey, { x: number; y: number }>;
type RefVisible = Record<RefKey, boolean>;
const REF_BLACKBOARD_TOP = 12;

function getAutoRowCount(totalStudents: number, seatsPerSide: number, tableCols: number = 1, seatSide: LabSeatSide = 'both') {
  const sidesCount = seatSide === 'both' ? 2 : 1;
  const capacityPerRow = Math.max(1, seatsPerSide * sidesCount) * tableCols;
  return Math.max(1, Math.ceil(totalStudents / capacityPerRow));
}

function buildDefaultRefPositions(roomWidth: number, roomHeight: number): RefPositions {
  const badgeW = 90;
  const rightX = Math.max(24, roomWidth - badgeW - 24);
  const midY = Math.max(20, Math.round((roomHeight - 32) / 2));
  const centerX = Math.max(24, Math.round((roomWidth - badgeW) / 2));
  return {
    blackboard: { x: centerX, y: REF_BLACKBOARD_TOP },
    window: { x: 24, y: midY },
    door: { x: rightX, y: Math.max(140, roomHeight - 64) },
  };
}

export default function ComputerLab({ students }: Props) {
  const { t } = useLanguage();
  const workflow = useSeatWorkflowCopy();
  const [tableCols, setTableCols] = useState(1);
  const [rowCount, setRowCount] = useState(() => getAutoRowCount(students.length, 8, 1));
  const [seatsPerSide, setSeatsPerSide] = useState(8);
  const [groupCount, setGroupCount] = useState(4);
  const [mode, setMode] = useState<LabSeatMode>('balanced');
  const [seatSide, setSeatSide] = useState<LabSeatSide>('both');
  const [autoRowCount, setAutoRowCount] = useState(true);
  const [tableGap, setTableGap] = useState(80);
  const [assignment, setAssignment] = useState<ComputerLabRowAssignment[]>([]);
  const [closedSeats, setClosedSeats] = useState<Set<string>>(new Set());
  const [recordName, setRecordName] = useState('');
  const [historyItems, setHistoryItems] = useState<ComputerLabHistoryItem[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState('');
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [rowTransforms, setRowTransforms] = useState<{ x: number; y: number; rotation: number }[]>([]);
  const [seated, setSeated] = useState(false);
  const [checkinOpen, setCheckinOpen] = useState(false);

  const [refVisible, setRefVisible] = useState<RefVisible>({
    blackboard: true,
    window: true,
    door: true,
  });
  const [refLocked, setRefLocked] = useState(false);
  const [sceneLocked, setSceneLocked] = useState(false);
  const { replaceStudents } = useStudents();
  const { showAllClasses, setShowAllClasses, visibleHistoryItems } = useSeatHistoryClassFilter(historyItems, selectedHistoryId, setSelectedHistoryId);
  useSeatHistoryCloud('computer_lab', setHistoryItems);

  const printRef = useRef<HTMLDivElement>(null);
  const refDraggingRef = useRef<{ key: RefKey; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const rowDraggingRef = useRef<{ row: number; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const seatDraggingRef = useRef(false);
  const restoredOnceRef = useRef(false);

  const seatW = 56;
  const seatH = 36;
  const gap = 4;
  
  const tableW = seatsPerSide * (seatW + gap) + gap;

  const colGap = 40;
  const allTableW = tableW * tableCols + colGap * (tableCols - 1);

  const dualSide = seatSide === 'both';
  const showTop = seatSide === 'top' || seatSide === 'both';
  const showBottom = seatSide === 'bottom' || seatSide === 'both';
  const minRowGap = dualSide ? 128 : 188;
  const rowGap = Math.max(tableGap, minRowGap);
  const maxRows = rowCount;
  const totalSeatsPerSide = seatsPerSide * tableCols;

  // The chart always matches the current lab; people outside it count as unseated.
  const shapeRows = (rows: ComputerLabRowAssignment[]): ComputerLabRowAssignment[] =>
    Array.from({ length: rowCount }, (_, rowIndex) => (['top', 'bottom'] as const).map(side => {
      const shown = side === 'top' ? showTop : showBottom;
      const row = shown ? rows.find(item => item.rowIndex === rowIndex && item.side === side) : undefined;
      return { rowIndex, side, students: Array.from({ length: totalSeatsPerSide }, (_, c) => row?.students?.[c] || '') };
    })).flat();
  const seats = useMemo(() => shapeRows(assignment), [assignment, rowCount, totalSeatsPerSide, showTop, showBottom]);
  const updateSeats = (update: (prev: ComputerLabRowAssignment[]) => ComputerLabRowAssignment[]) => {
    setAssignment(prev => update(shapeRows(prev)));
    setSeated(true);
  };

  const [refPositions, setRefPositions] = useState<RefPositions>(() => buildDefaultRefPositions(980, 760));

  /**
   * Auto-fit canvas: measure the real bounding box of every row (including its
   * drag offset and rotation) plus the visible reference badges, so the room
   * shrinks/grows with the actual layout instead of a fixed 980x760 block.
   */
  const { roomWidth, roomHeight } = useMemo(
    () => computeLabRoomSize({
      allTableW, maxRows, rowGap, rowTransforms, dualSide, showTop, showBottom, seatH, sceneLocked, refPositions, refVisible,
    }),
    [allTableW, maxRows, rowGap, rowTransforms, dualSide, showTop, showBottom, seatH, sceneLocked, refPositions, refVisible],
  );


  const zoom = useSceneZoom({ contentWidth: roomWidth, contentHeight: roomHeight, autoFitWidth: allTableW });
  useZoomGestures({ setScale: zoom.setScale, targetRef: zoom.containerRef });
  const defaultRefPositions = useMemo(() => buildDefaultRefPositions(roomWidth, roomHeight), [roomWidth, roomHeight]);


  // Determine door position quadrant for student navigation
  const doorQuadrant = useMemo(() => {
    const doorPos = refPositions.door;
    const midX = roomWidth / 2;
    const midY = roomHeight / 2;
    const vPos = doorPos.y < midY ? 'top' : 'bottom';
    const hPos = doorPos.x < midX ? 'left' : 'right';
    return `${vPos}-${hPos}`;
  }, [refPositions.door, roomWidth, roomHeight]);

  const exportSceneConfig = {
    rowCount, seatsPerSide, dualSide, seatSide, tableCols,
    doorPosition: doorQuadrant,
    rowTransforms: rowTransforms.map(t => ({ x: t?.x ?? 0, y: t?.y ?? 0, rotation: t?.rotation ?? 0 })),
    rowGap,
    sceneLocked,
    // Full teacher-side geometry so the mobile check-in view can reproduce the
    // exported PNG 1:1 (same coordinate space, same seat slots).
    maxRows,
    roomWidth,
    roomHeight,
    seatW,
    seatH,
    seatGap: gap,
    colGap,
    tableW,
    allTableW,
    closedSeats: Array.from(closedSeats),
    refPositions,
    refVisible,
  };
  const seatReadiness = useMemo(() => evaluateSeatCheckinReadiness(seats), [seats]);
  const { className: exportClassName, resolveQrCode, handleSessionCreated } = useSeatExportQr({
    seatData: seats,
    studentNames: students.map(s => s.name),
    seatAssignmentReady: seatReadiness.ready,
    sceneConfig: exportSceneConfig,
    sceneType: 'computerLab',
  });

  const refBadgeClass = 'absolute h-8 pl-2 pr-2.5 rounded-lg border border-primary/30 bg-primary/10 text-primary shadow-xs cursor-move select-none inline-flex items-center gap-1.5';
  const refIconClass = 'inline-flex items-center justify-center w-5 h-5 rounded-md border border-primary/30 bg-background/80 text-[11px] leading-none';
  const refTextClass = 'text-[11px] font-medium leading-none tracking-wide';

  const seatKey = (row: number, side: 'top' | 'bottom', col: number) => `${row}-${side}-${col}`;

  // 请假池：双击座位移入，双击/拖回座位恢复（i = assignment 下标，j = 座位列）
  const [leavePool, setLeavePool] = useState<LeavePoolEntry[]>([]);
  const assignmentRef = useRef(seats);
  useEffect(() => { assignmentRef.current = seats; }, [seats]);

  const labSeatLabel = (groupIdx: number, col: number) => {
    const g = assignmentRef.current[groupIdx];
    if (!g) return `${col + 1}号`;
    return `${g.rowIndex + 1}排${g.side === 'top' ? '上' : '下'}${col + 1}号`;
  };

  const moveToLeave = (groupIdx: number, col: number, name: string) => {
    const clean = (name || '').trim();
    if (!clean) return;
    const label = labSeatLabel(groupIdx, col);
    updateSeats(prev => prev.map((g, gi) => (gi === groupIdx
      ? { ...g, students: (g.students ?? []).map((v, ci) => (ci === col ? '' : v)) }
      : g)));
    setLeavePool(prev => (prev.some(x => x.name === clean) ? prev : [...prev, { name: clean, i: groupIdx, j: col, label }]));
    toast.success(`${clean} 已请假，座位已空出`);
  };

  const dropToLeave = (name: string) => {
    const clean = (name || '').trim();
    const groups = assignmentRef.current;
    for (let gi = 0; gi < groups.length; gi++) {
      const idx = (groups[gi].students ?? []).findIndex(v => (v || '').trim() === clean);
      if (idx >= 0) { moveToLeave(gi, idx, clean); return; }
    }
  };

  const restoreFromLeave = (entry: LeavePoolEntry) => {
    const groups = assignmentRef.current;
    const free = (gi: number, ci: number) => {
      const g = groups[gi];
      if (!g) return false;
      if (ci >= totalSeatsPerSide) return false;
      if ((g.students?.[ci] || '').trim()) return false;
      return !closedSeats.has(seatKey(g.rowIndex, g.side, ci));
    };
    let target: { gi: number; ci: number } | null = free(entry.i, entry.j) ? { gi: entry.i, ci: entry.j } : null;
    if (!target) {
      outer: for (let gi = 0; gi < groups.length; gi++) {
        for (let ci = 0; ci < totalSeatsPerSide; ci++) {
          if (free(gi, ci)) { target = { gi, ci }; break outer; }
        }
      }
    }
    if (!target) { toast.error('没有空位可以恢复，请先增加座位'); return; }
    const dest = target;
    updateSeats(prev => prev.map((g, gi) => {
      if (gi !== dest.gi) return g;
      const students = [...(g.students ?? [])];
      while (students.length <= dest.ci) students.push('');
      students[dest.ci] = entry.name;
      return { ...g, students };
    }));
    setLeavePool(prev => prev.filter(x => x.name !== entry.name));
    const backToOrigin = dest.gi === entry.i && dest.ci === entry.j;
    toast.success(backToOrigin ? `${entry.name} 已恢复原位` : `${entry.name} 原位已被占用，已安排到 ${labSeatLabel(dest.gi, dest.ci)}`);
  };

  const sides: LabSide[] = seatSide === 'both' ? ['top', 'bottom'] : [seatSide];
  const capacityHealth = seatHealth(
    students.map(s => s.name),
    seats.flatMap(row => row.students.filter((_, c) => !closedSeats.has(seatKey(row.rowIndex, row.side, c)))),
    labCapacity(rowCount, totalSeatsPerSide, sides, closedSeats),
  );
  const expansion = capacityHealth.shortage > 0 ? labExpansion(rowCount, totalSeatsPerSide, sides, students.length, closedSeats) : null;
  const expandRoom = () => {
    if (!expansion) return;
    setAutoRowCount(false);
    setRowCount(expansion.rows);
    toast.success(tFormat(workflow.expanded, expansion.added));
  };

  const toggleSeatOpen = (row: number, side: 'top' | 'bottom', col: number) => {
    const key = seatKey(row, side, col);
    setClosedSeats(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const splitIntoGroups = (names: string[], count: number) => {
    const groups: string[][] = Array.from({ length: count }, () => []);
    names.forEach((n, i) => groups[i % count].push(n));
    return groups;
  };

  const getSeatOrder = (seatMode: LabSeatMode) => {
    const slots: { row: number; side: 'top' | 'bottom'; col: number }[] = [];

    const pushSide = (row: number, side: 'top' | 'bottom', col: number) => {
      if (side === 'top' && !showTop) return;
      if (side === 'bottom' && !showBottom) return;
      slots.push({ row, side, col });
    };

    if (seatMode === 'verticalS') {
      for (let c = 0; c < totalSeatsPerSide; c++) {
        for (let ri = 0; ri < rowCount; ri++) {
          const row = c % 2 === 0 ? ri : rowCount - 1 - ri;
          if ((row + c) % 2 === 0) {
            pushSide(row, 'top', c);
            pushSide(row, 'bottom', c);
          } else {
            pushSide(row, 'bottom', c);
            pushSide(row, 'top', c);
          }
        }
      }
      return slots;
    }

    if (seatMode === 'horizontalS') {
      for (let r = 0; r < rowCount; r++) {
        if (showTop) {
          for (let ci = 0; ci < totalSeatsPerSide; ci++) {
            const c = r % 2 === 0 ? ci : totalSeatsPerSide - 1 - ci;
            slots.push({ row: r, side: 'top', col: c });
          }
        }
        if (showBottom) {
          for (let ci = 0; ci < totalSeatsPerSide; ci++) {
            const c = r % 2 === 0 ? totalSeatsPerSide - 1 - ci : ci;
            slots.push({ row: r, side: 'bottom', col: c });
          }
        }
      }
      return slots;
    }

    for (let r = 0; r < rowCount; r++) {
      if (showTop) for (let c = 0; c < totalSeatsPerSide; c++) slots.push({ row: r, side: 'top', col: c });
      if (showBottom) for (let c = 0; c < totalSeatsPerSide; c++) slots.push({ row: r, side: 'bottom', col: c });
    }
    return slots;
  };

  const autoSeat = (shuffle = false) => {
    const names = shuffle
      ? [...students.map(s => s.name)].sort(() => Math.random() - 0.5)
      : students.map(s => s.name);

    const result: typeof assignment = [];
    const matrix = Array.from({ length: rowCount }, (_, rowIndex) => ({
      rowIndex,
      top: Array.from({ length: totalSeatsPerSide }, () => ''),
      bottom: Array.from({ length: totalSeatsPerSide }, () => ''),
    }));

    if (mode === 'groupRow') {
      const groups = splitIntoGroups(names, Math.max(1, groupCount));
      groups.forEach((group, gi) => {
        const row = gi % rowCount;
        const rowSlots: { side: 'top' | 'bottom'; col: number }[] = [];
        if (showTop) {
          for (let c = 0; c < totalSeatsPerSide; c++) {
            if (!closedSeats.has(seatKey(row, 'top', c))) rowSlots.push({ side: 'top', col: c });
          }
        }
        if (showBottom) {
          for (let c = 0; c < totalSeatsPerSide; c++) {
            if (!closedSeats.has(seatKey(row, 'bottom', c))) rowSlots.push({ side: 'bottom', col: c });
          }
        }

        group.forEach(n => {
          const slot = rowSlots.shift();
          if (!slot) return;
          if (slot.side === 'top') matrix[row].top[slot.col] = n;
          else matrix[row].bottom[slot.col] = n;
        });
      });
      // A group larger than its row continues in the next free seats.
      const leftover = remainingNamesAfterTables(names, matrix.flatMap(row => [row.top, row.bottom]));
      for (const slot of getSeatOrder('balanced')) {
        if (leftover.length === 0) break;
        const target = matrix[slot.row][slot.side];
        if (!target[slot.col] && !closedSeats.has(seatKey(slot.row, slot.side, slot.col))) target[slot.col] = leftover.shift() ?? '';
      }
    } else {
      const slots = getSeatOrder(mode).filter(slot => !closedSeats.has(seatKey(slot.row, slot.side, slot.col)));
      names.slice(0, slots.length).forEach((n, i) => {
        const slot = slots[i];
        if (slot.side === 'top') matrix[slot.row].top[slot.col] = n;
        else matrix[slot.row].bottom[slot.col] = n;
      });
    }

    matrix.forEach(row => {
      result.push({ rowIndex: row.rowIndex, side: 'top', students: row.top });
      result.push({ rowIndex: row.rowIndex, side: 'bottom', students: row.bottom });
    });

    setAssignment(result);
    setSeated(true);
  };

  const buildSnapshot = () => ({
    rowCount,
    seatsPerSide,
    tableCols,
    autoRowCount,
    groupCount,
    mode,
    dualSide,
    seatSide,
    tableGap,
    assignment: seated ? seats : assignment,
    closedSeats: Array.from(closedSeats),
    rowTransforms,
    seated,
    updatedAt: new Date().toISOString(),
  });

  const sanitizeAssignment = (rawAssignment: ComputerLabRowAssignment[], nextRows: number, nextSeatsPerSide: number, roster = students) => {
    const validNames = new Set(roster.map(s => s.name));
    const output: ComputerLabRowAssignment[] = [];

    for (let row = 0; row < nextRows; row++) {
      const topRow = rawAssignment.find(item => item.rowIndex === row && item.side === 'top');
      const bottomRow = rawAssignment.find(item => item.rowIndex === row && item.side === 'bottom');
      output.push({
        rowIndex: row,
        side: 'top',
        students: Array.from({ length: nextSeatsPerSide }, (_, i) => {
          const name = topRow?.students?.[i] || '';
          return validNames.has(name) ? name : '';
        }),
      });
      output.push({
        rowIndex: row,
        side: 'bottom',
        students: Array.from({ length: nextSeatsPerSide }, (_, i) => {
          const name = bottomRow?.students?.[i] || '';
          return validNames.has(name) ? name : '';
        }),
      });
    }

    return output;
  };

  const saveToHistory = async () => {
    if (!seated) {
      toast.error(t('seat.editor.common.noSeatsToSave'));
      return;
    }
    const name = recordName.trim() || defaultSeatHistoryName(t('seat.editor.scene.lab'));
    const item = saveComputerLabHistory(name, withActiveClassContext(buildSnapshot()));
    let savedItem: ComputerLabHistoryItem = item;
    const cloud = await saveCloudSeatHistory('computer_lab', name, item.snapshot);
    if (cloud) savedItem = { id: cloud.id, name: cloud.name, createdAt: cloud.createdAt, snapshot: cloud.snapshot } as ComputerLabHistoryItem;
    const localSaved = replaceSeatHistoryLocal('computer_lab', [savedItem, ...loadComputerLabHistory().filter(history => history.id !== item.id)]);
    const nextItems = [savedItem, ...historyItems].slice(0, 50);
    setHistoryItems(nextItems);
    setSelectedHistoryId(savedItem.id);
    setRecordName(name);
    saveComputerLabSnapshot(item.snapshot);
    notifySeatHistorySaved(!!cloud, t('seat.editor.common.savedHistoryCloud'), localSaved);
  };

  const restoreFromHistory = async () => {
    const item = historyItems.find(history => history.id === selectedHistoryId);
    if (!item) {
      toast.error(t('seat.editor.common.noHistorySelected'));
      return;
    }

    const snapshot = item.snapshot;
    let restoredStudents = students;
    try {
      restoredStudents = await restoreSeatHistoryClassRoster(snapshot, students, replaceStudents);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '班级名单读取失败，已取消恢复');
      return;
    }
    const nextSeatsPerSide = Math.max(3, Math.min(16, snapshot.seatsPerSide));
    const nextRowCount = Math.max(1, snapshot.rowCount);
    const nextTableCols = Math.max(1, Math.min(6, snapshot.tableCols || 1));

    setSeatsPerSide(nextSeatsPerSide);
    setRowCount(nextRowCount);
    setTableCols(nextTableCols);
    setAutoRowCount(snapshot.autoRowCount !== false);
    setGroupCount(Math.max(2, Math.min(20, snapshot.groupCount)));
    setMode(snapshot.mode);
    setSeatSide(snapshot.seatSide || (snapshot.dualSide !== false ? 'both' : 'both'));
    setTableGap(Math.max(80, Math.min(260, snapshot.tableGap)));
    setSeated(!!snapshot.seated);
    setRecordName(item.name);

    const nextAssignment = sanitizeAssignment(snapshot.assignment || [], nextRowCount, nextSeatsPerSide * nextTableCols, restoredStudents);
    setAssignment(nextAssignment);
    setClosedSeats(new Set(snapshot.closedSeats || []));
    setRowTransforms(
      Array.from({ length: nextRowCount }, (_, i) => snapshot.rowTransforms?.[i] || { x: 0, y: 0, rotation: 0 })
    );

    saveComputerLabSnapshot({
      ...snapshot,
      assignment: nextAssignment,
      rowTransforms: Array.from({ length: nextRowCount }, (_, i) => snapshot.rowTransforms?.[i] || { x: 0, y: 0, rotation: 0 }),
      closedSeats: snapshot.closedSeats || [],
    });
    toast.success(t('seat.editor.common.restoredHistory'));
  };

  useEffect(() => {
    if (!autoRowCount) return;
    const nextRows = getAutoRowCount(students.length, seatsPerSide, tableCols, seatSide);
    setRowCount(prev => (prev === nextRows ? prev : nextRows));
  }, [students.length, seatsPerSide, tableCols, autoRowCount, seatSide]);

  useEffect(() => {
    if (restoredOnceRef.current) return;
    const snapshot = loadComputerLabSnapshot();
    if (!snapshot) {
      restoredOnceRef.current = true;
      return;
    }

    const nextSeatsPerSide = Math.max(3, Math.min(16, snapshot.seatsPerSide));
    const nextRowCount = Math.max(1, snapshot.rowCount);
    const nextTableCols = Math.max(1, Math.min(6, snapshot.tableCols || 1));

    setSeatsPerSide(nextSeatsPerSide);
    setRowCount(nextRowCount);
    setTableCols(nextTableCols);
    setAutoRowCount(snapshot.autoRowCount !== false);
    setGroupCount(Math.max(2, Math.min(20, snapshot.groupCount)));
    setMode(snapshot.mode);
    setSeatSide(snapshot.seatSide || (snapshot.dualSide !== false ? 'both' : 'both'));
    setTableGap(Math.max(80, Math.min(260, snapshot.tableGap)));
    setSeated(!!snapshot.seated);

    const nextAssignment = sanitizeAssignment(snapshot.assignment || [], nextRowCount, nextSeatsPerSide * nextTableCols);
    setAssignment(nextAssignment);
    setClosedSeats(new Set(snapshot.closedSeats || []));
    setRowTransforms(
      Array.from({ length: nextRowCount }, (_, i) => snapshot.rowTransforms?.[i] || { x: 0, y: 0, rotation: 0 })
    );
    restoredOnceRef.current = true;
  }, [students]);

  useEffect(() => {
    if (!restoredOnceRef.current) return;
    saveComputerLabSnapshot(buildSnapshot());
  }, [assignment, rowCount, seatsPerSide, tableCols, autoRowCount, groupCount, mode, seatSide, tableGap, closedSeats, rowTransforms, seated]);

  useEffect(() => {
    setRefPositions(defaultRefPositions);
  }, [defaultRefPositions]);

  useEffect(() => {
    setClosedSeats(prev => {
      const next = new Set<string>();
      prev.forEach(key => {
        const [rowStr, side, colStr] = key.split('-');
        const row = Number(rowStr);
        const col = Number(colStr);
        if (row < rowCount && (side === 'top' || side === 'bottom') && col < totalSeatsPerSide) next.add(key);
      });
      return next;
    });
  }, [rowCount, seatsPerSide]);

  useEffect(() => {
    setRowTransforms(prev =>
      Array.from({ length: rowCount }, (_, i) => prev[i] || { x: 0, y: 0, rotation: 0 })
    );
  }, [rowCount]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      try {
        const refDrag = refDraggingRef.current;
        if (refDrag) {
          const dx = (e.clientX - refDrag.startX) / zoom.scaleRef.current;
          const dy = (e.clientY - refDrag.startY) / zoom.scaleRef.current;
          const key = refDrag.key;
          const nx = refDrag.origX + dx;
          const ny = key === 'blackboard' ? REF_BLACKBOARD_TOP : refDrag.origY + dy;
          setRefPositions(prev => ({
            ...prev,
            [key]: { x: nx, y: ny },
          }));
        }

        const rowDrag = rowDraggingRef.current;
        if (rowDrag) {
          const dx = (e.clientX - rowDrag.startX) / zoom.scaleRef.current;
          const dy = (e.clientY - rowDrag.startY) / zoom.scaleRef.current;
          const row = rowDrag.row;
          if (!Number.isFinite(row) || row < 0) return;
          const nx = rowDrag.origX + dx;
          const ny = rowDrag.origY + dy;
          setRowTransforms(prev => {
            const next = prev.slice();
            while (next.length <= row) next.push({ x: 0, y: 0, rotation: 0 });
            const existing = next[row] ?? { x: 0, y: 0, rotation: 0 };
            next[row] = { ...existing, x: nx, y: ny };
            return next;
          });
        }
      } catch (err) {
        console.error('[ComputerLab] mousemove handler error', err);
        refDraggingRef.current = null;
        rowDraggingRef.current = null;
        seatDraggingRef.current = false;
      }
    };

    const handleMouseUp = () => {
      refDraggingRef.current = null;
      rowDraggingRef.current = null;
      seatDraggingRef.current = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const toggleRefVisible = (key: RefKey) => {
    setRefVisible(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const startRefDrag = (e: ReactMouseEvent, key: RefKey) => {
    if (refLocked || sceneLocked) return;
    e.preventDefault();
    e.stopPropagation();
    refDraggingRef.current = {
      key,
      startX: e.clientX,
      startY: e.clientY,
      origX: refPositions[key].x,
      origY: refPositions[key].y,
    };
  };

  const startRowDrag = (e: ReactMouseEvent, row: number) => {
    if (sceneLocked) return;
    if (seatDraggingRef.current) return;
    if (!Number.isFinite(row) || row < 0) return;
    e.stopPropagation();
    const current = rowTransforms[row] ?? { x: 0, y: 0, rotation: 0 };
    rowDraggingRef.current = {
      row,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x ?? 0,
      origY: current.y ?? 0,
    };
  };

  const rotateRow = (row: number) => {
    if (sceneLocked) return;
    setRowTransforms(prev => prev.map((t, i) =>
      i === row ? { ...t, rotation: ((t.rotation + 90) % 360 + 360) % 360 } : t
    ));
  };

  const resetRowTransforms = () => {
    if (sceneLocked) return;
    setRowTransforms(Array.from({ length: rowCount }, () => ({ x: 0, y: 0, rotation: 0 })));
  };

  const renderSeat = (x: number, y: number, name: string, slot: string) => {
    const isClosed = closedSeats.has(slot);
    const isDragging = dragFrom === slot;
    const isOver = dropTarget === slot;
    return (
      <g
        key={slot}
        data-testid={`computerlab-seat-${slot}`}
        data-seat-name={name}
        data-seat-closed={isClosed ? 'true' : 'false'}
        style={{ cursor: name && !isClosed ? 'grab' : 'pointer', touchAction: 'none' }}
        onDragOver={(e) => acceptStudentDragOver(e, { disabled: isClosed, occupant: name })}
        onDragLeave={handleStudentDragLeave}
        onDrop={(e) => {
          clearStudentDropHint(e);
          if (isClosed) return;
          const dropped = readDraggedStudentName(e);
          if (!dropped) return;
          e.preventDefault();
          e.stopPropagation();
          const [tr, ts, tc] = slot.split('-');
          const toRow = Number(tr);
          const toCol = Number(tc);
          if (!Number.isFinite(toRow) || !Number.isFinite(toCol)) return;
          if (ts !== 'top' && ts !== 'bottom') return;
          updateSeats(prev => {
            const next = prev.map(g => ({ ...g, students: [...(g.students ?? [])] }));
            // Locate any existing seat that holds this student
            let fromGroup: typeof next[number] | undefined;
            let fromCol = -1;
            for (const g of next) {
              const idx = (g.students ?? []).indexOf(dropped);
              if (idx >= 0) { fromGroup = g; fromCol = idx; break; }
            }
            const toGroup = next.find(g => g.rowIndex === toRow && g.side === ts);
            if (!toGroup) return prev;
            while (toGroup.students.length <= toCol) toGroup.students.push('');
            const targetPrev = toGroup.students[toCol] || '';
            toGroup.students[toCol] = dropped;
            if (fromGroup && !(fromGroup === toGroup && fromCol === toCol)) {
              fromGroup.students[fromCol] = targetPrev;
            }
            return next;
          });
        }}
        onMouseDown={name && !isClosed ? (e) => { e.stopPropagation(); } : undefined}
        onPointerDown={name && !isClosed ? (e) => {
          e.stopPropagation();
          (e.nativeEvent as Event).stopPropagation?.();
          seatDraggingRef.current = true;
          try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch {}
          setDragFrom(slot);
          setDropTarget(slot);
        } : undefined}
        onPointerEnter={() => { if (dragFrom && !isClosed) setDropTarget(slot); }}
        onPointerUp={() => {
          if (!dragFrom || !dropTarget) return;
          const from = dragFrom;
          const to = dropTarget;
          if (from === to || closedSeats.has(from) || closedSeats.has(to)) {
            setDragFrom(null);
            setDropTarget(null);
            return;
          }

          updateSeats(prev => {
            try {
              const next = prev.map(group => ({ ...group, students: [...(group.students ?? [])] }));
              const [fr, fs, fc] = from.split('-');
              const [tr, ts, tc] = to.split('-');
              const fromRow = Number(fr);
              const toRow = Number(tr);
              const fromCol = Number(fc);
              const toCol = Number(tc);
              if (!Number.isFinite(fromRow) || !Number.isFinite(toRow) || !Number.isFinite(fromCol) || !Number.isFinite(toCol)) return prev;
              if (fs !== 'top' && fs !== 'bottom') return prev;
              if (ts !== 'top' && ts !== 'bottom') return prev;

              const fromGroup = next.find(g => g.rowIndex === fromRow && g.side === fs);
              const toGroup = next.find(g => g.rowIndex === toRow && g.side === ts);
              if (!fromGroup || !toGroup) return prev;
              if (fromCol < 0 || toCol < 0) return prev;
              while (fromGroup.students.length <= fromCol) fromGroup.students.push('');
              while (toGroup.students.length <= toCol) toGroup.students.push('');

              const temp = fromGroup.students[fromCol] || '';
              fromGroup.students[fromCol] = toGroup.students[toCol] || '';
              toGroup.students[toCol] = temp;
              return next;
            } catch (err) {
              console.error('[ComputerLab] seat swap error', err);
              return prev;
            }
          });

          setDragFrom(null);
          setDropTarget(null);
        }}
        onClick={() => {
          if (!name) {
            const [rStr, side, cStr] = slot.split('-');
            toggleSeatOpen(Number(rStr), side as 'top' | 'bottom', Number(cStr));
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!name || isClosed) return;
          const [rStr, side, cStr] = slot.split('-');
          const gi = assignmentRef.current.findIndex(g => g.rowIndex === Number(rStr) && g.side === side);
          if (gi >= 0) moveToLeave(gi, Number(cStr), name);
        }}
      >
        <rect x={x} y={y} width={seatW} height={seatH} rx={4}
          className={
            isClosed ? 'fill-muted stroke-destructive/60' :
            isDragging ? 'fill-primary/20 stroke-primary' :
            isOver ? 'fill-accent stroke-primary' :
            name ? 'fill-card stroke-border' : 'fill-muted/50 stroke-border/50'
          }
          strokeWidth={isOver ? 2.5 : 1.5}
        />
        {isClosed && (
          <text x={x + seatW / 2} y={y + seatH / 2 + 1} textAnchor="middle" dominantBaseline="middle" className="fill-destructive text-xs">
            {t('seat.editor.common.off')}
          </text>
        )}
        {name && !isDragging && (
          <text x={x + seatW / 2} y={y + seatH / 2 + 1} textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-xs">
            {name.length > 3 ? name.slice(0, 3) : name}
          </text>
        )}
      </g>
    );
  };

  return (
    <div onPointerUp={() => { setDragFrom(null); setDropTarget(null); }} onPointerCancel={() => { setDragFrom(null); setDropTarget(null); }} onMouseLeave={() => { setDragFrom(null); setDropTarget(null); }}>
      <SeatCapacityBanner
        health={capacityHealth}
        {...(expansion ? { onExpand: expandRoom, expandLabel: tFormat(workflow.expandBy, expansion.added) } : {})}
        {...(capacityHealth.shortage && !expansion ? { hint: workflow.limit } : {})}
      />
      <SeatParametersPanel sceneLabel={t('seat.editor.scene.lab')}>
      <div className="flex flex-wrap items-start gap-2 sm:items-center sm:gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.rows')}
          <Input type="number" min={1} max={30} value={rowCount}
            onChange={e => { setRowCount(Math.max(1, Math.min(30, Number(e.target.value)))); setAutoRowCount(false); }}
            className="w-14 h-8 text-center" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.lab.colsTableGroups')}
          <Input type="number" min={1} max={6} value={tableCols}
            onChange={e => setTableCols(Math.max(1, Math.min(6, Number(e.target.value))))}
            className="w-14 h-8 text-center" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.lab.seatsPerTable')}
          <Input type="number" min={3} max={16} value={seatsPerSide}
            onChange={e => setSeatsPerSide(Math.max(3, Math.min(16, Number(e.target.value))))} className="w-14 h-8 text-center" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.mode')}
          <select
            value={mode}
            onChange={e => setMode(e.target.value as LabSeatMode)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="balanced">{t('seat.editor.lab.modeBalanced')}</option>
            <option value="groupRow">{t('seat.editor.lab.modeGroupRow')}</option>
            <option value="verticalS">{t('seat.editor.lab.modeVerticalS')}</option>
            <option value="horizontalS">{t('seat.editor.lab.modeHorizontalS')}</option>
          </select>
        </label>
        {mode === 'groupRow' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {t('seat.editor.common.groupCount')}
            <Input type="number" min={2} max={20} value={groupCount}
              onChange={e => setGroupCount(Math.max(2, Math.min(20, Number(e.target.value))))} className="w-14 h-8 text-center" />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.lab.rowSpacing')}
          <Input type="number" min={80} max={260} value={tableGap}
            onChange={e => setTableGap(Math.max(80, Math.min(260, Number(e.target.value))))} className="w-14 h-8 text-center" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.lab.studentPos')}
          <select
            value={seatSide}
            onChange={e => setSeatSide(e.target.value as LabSeatSide)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="both">{t('seat.editor.lab.sideBoth')}</option>
            <option value="top">{t('seat.editor.lab.sideTopOnly')}</option>
            <option value="bottom">{t('seat.editor.lab.sideBottomOnly')}</option>
          </select>
        </label>
        <Button variant="outline" onClick={() => setRefPositions(defaultRefPositions)}>
          {t('seat.editor.common.resetReferences')}
        </Button>
        <Button variant="outline" onClick={resetRowTransforms}>
          {t('seat.editor.lab.resetTablePos')}
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.blackboard} onChange={() => toggleRefVisible('blackboard')} className="accent-primary" /> {t('seat.editor.lab.frontBoard')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.window} onChange={() => toggleRefVisible('window')} className="accent-primary" /> {t('seat.editor.common.window')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.door} onChange={() => toggleRefVisible('door')} className="accent-primary" /> {t('seat.editor.lab.door')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refLocked} onChange={e => setRefLocked(e.target.checked)} className="accent-primary" /> {t('seat.editor.common.lockReferences')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={sceneLocked} onChange={e => setSceneLocked(e.target.checked)} className="accent-primary" data-testid="computerlab-scene-lock" /> {t('seat.editor.lab.lockScene')}
          </label>
        </div>
      </div>
      </SeatParametersPanel>

      <SeatActionBar
        edit={<div className="flex flex-wrap gap-2">
          <Button onClick={() => autoSeat(false)} className="gap-2">
            <LayoutGrid className="w-4 h-4" /> {t('seat.editor.common.autoSeat')}
          </Button>
          <Button variant="outline" onClick={() => autoSeat(true)} className="gap-2">
            <Shuffle className="w-4 h-4" /> {t('seat.editor.common.randomSeat')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (!window.confirm(t('seat.editor.common.clearConfirm'))) return;
              const blank: typeof assignment = [];
              for (let r = 0; r < rowCount; r++) {
                blank.push({ rowIndex: r, side: 'top', students: Array.from({ length: totalSeatsPerSide }, () => '') });
                blank.push({ rowIndex: r, side: 'bottom', students: Array.from({ length: totalSeatsPerSide }, () => '') });
              }
              setAssignment(blank);
              setSeated(true);
            }}
            className="gap-2"
            title={t('seat.editor.common.clearTitle')}
          >
            <Trash2 className="w-4 h-4" /> {t('seat.editor.common.clear')}
          </Button>
        </div>}
        manage={<>
        <label className="flex w-full sm:w-auto items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.name')}
          <Input
            type="text"
            value={recordName}
            onChange={e => setRecordName(e.target.value)}
            placeholder={t('seat.editor.common.namePlaceholder')}
            className="h-8 w-full sm:w-72"
          />
        </label>
        <div className="flex min-w-0 w-full flex-wrap items-center gap-2 rounded-md border border-border/60 bg-background/80 px-2 py-1">
          <Button variant="outline" onClick={saveToHistory} className="gap-2 h-8" disabled={!seated}>
            <Save className="w-4 h-4" /> {t('seat.editor.common.saveHistory')}
          </Button>
          <SeatHistorySelect
            items={visibleHistoryItems}
            value={selectedHistoryId}
            onChange={setSelectedHistoryId}
            placeholder={t('seat.editor.common.selectHistory')}
            showAllClasses={showAllClasses}
            onShowAllClasses={setShowAllClasses}
          />
          <Button variant="outline" onClick={restoreFromHistory} disabled={!selectedHistoryId} className="gap-2 h-8">
            <RotateCcw className="w-4 h-4" /> {t('seat.editor.common.restoreHistory')}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={!selectedHistoryId}
            title={t('seat.editor.common.renameTitle')}
            onClick={async () => {
              const id = selectedHistoryId;
              const current = historyItems.find(h => h.id === id);
              if (!id || !current) return;
              const next = window.prompt(t('seat.editor.common.renamePrompt'), current.name)?.trim();
              if (!next || next === current.name) return;
              await renameCloudSeatHistory(id, next);
              renameSeatHistoryLocal('computer_lab', id, next);
              setHistoryItems(prev => prev.map(h => (h.id === id ? { ...h, name: next } : h)));
              toast.success(t('seat.editor.common.renamed'));
            }}
          >
            <Pencil className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive"
            disabled={!selectedHistoryId}
            title={t('seat.editor.common.deleteTitle')}
            onClick={async () => {
              const id = selectedHistoryId;
              if (!id) return;
              if (!window.confirm(t('seat.editor.common.deleteConfirm'))) return;
              await deleteCloudSeatHistory(id);
              deleteSeatHistoryLocal('computer_lab', id);
              setHistoryItems(prev => prev.filter(h => h.id !== id));
              setSelectedHistoryId('');
              toast.success(t('seat.editor.common.deleted'));
            }}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
        </>}
        delivery={<>
          <SeatCheckinAction onClick={() => { if (!students.length) { toast.info(workflow.prepare); return; } setCheckinOpen(true); }} />
          <SeatChartExport>
          <ExportButtons
            targetRef={printRef}
            filename={recordName.trim() || t('seat.editor.scene.labFile')}
            resolveQrCode={resolveQrCode}
            titleValue={recordName}
            onTitleChange={setRecordName}
            hideTitleInput
            getSeatIndex={() => buildLabSeatIndex(seats, closedSeats, { seatsPerRow: totalSeatsPerSide, showTop, showBottom }, new Map(students.map(s => [s.name, s.studentNumber])))}
            seatIndexNote={dualSide ? '第1排靠前方屏幕 · 上/下为长桌两侧 · 座号从左往右数' : '第1排靠前方屏幕 · 座号从左往右数'}
          />
          </SeatChartExport>
        </>}
      />

      <div ref={printRef}>
          <div className="space-y-2">
            <div className="flex justify-end">
              <ZoomControls scale={zoom.scale} onZoomIn={zoom.zoomIn} onZoomOut={zoom.zoomOut} onFit={zoom.fitToScreen} onReset={zoom.reset} />
            </div>
            <div ref={zoom.containerRef} className="overflow-auto pb-[max(0.5rem,env(safe-area-inset-bottom))] max-h-[80vh]">
              <div className="mx-auto" data-zoom-frame="true" style={{ width: roomWidth * zoom.scale, height: roomHeight * zoom.scale }}>
                <div className="relative rounded-xl border border-border bg-card/40" style={{ width: roomWidth, height: roomHeight, transform: `scale(${zoom.scale})`, transformOrigin: 'top left' }}>
              {refVisible.blackboard && (
                <div className={refBadgeClass} style={{ left: refPositions.blackboard.x, top: refPositions.blackboard.y }} onMouseDown={e => startRefDrag(e, 'blackboard')}>
                  <span className={refIconClass}>🖥️</span>
                  <span className={refTextClass}>{t('seat.editor.lab.frontBoard')}</span>
                </div>
              )}
              {refVisible.window && (
                <div className={refBadgeClass} style={{ left: refPositions.window.x, top: refPositions.window.y }} onMouseDown={e => startRefDrag(e, 'window')}>
                  <span className={refIconClass}>🪟</span>
                  <span className={refTextClass}>{t('seat.editor.common.window')}</span>
                </div>
              )}
              {refVisible.door && (
                <div className={refBadgeClass} style={{ left: refPositions.door.x, top: refPositions.door.y }} onMouseDown={e => startRefDrag(e, 'door')}>
                  <span className={refIconClass}>🚪</span>
                  <span className={refTextClass}>{t('seat.editor.lab.door')}</span>
                </div>
              )}

              <svg data-testid="computerlab-svg" width={roomWidth} height={roomHeight} viewBox={`0 0 ${roomWidth} ${roomHeight}`} className="font-sans" style={{ fontFamily: 'var(--font-family)' }}>
                {Array.from({ length: maxRows }).map((_, rowIdx) => {
                  const baseY = 120 + rowIdx * rowGap;
                  const centerX = roomWidth / 2;
                  const allTableStartX = (roomWidth - allTableW) / 2;
                  const transform = rowTransforms[rowIdx] || { x: 0, y: 0, rotation: 0 };
                  const rowCenterY = dualSide ? baseY + 20 : baseY + 52;

                  const topGroup = seats.find(a => a.rowIndex === rowIdx && a.side === 'top');
                  const bottomGroup = seats.find(a => a.rowIndex === rowIdx && a.side === 'bottom');

                  return (
                    <g
                      key={`row-${rowIdx}`}
                      data-testid={`computerlab-row-${rowIdx}`}
                      data-row-x={transform.x}
                      data-row-y={transform.y}
                      data-row-rotation={transform.rotation}
                      transform={`translate(${transform.x} ${transform.y})`}
                      onMouseDown={e => startRowDrag(e, rowIdx)}
                      style={{ cursor: sceneLocked ? 'default' : 'move' }}
                    >
                      <g transform={`rotate(${transform.rotation} ${centerX} ${rowCenterY})`}>
                      {Array.from({ length: tableCols }).map((_, tci) => {
                        const tableX = allTableStartX + tci * (tableW + colGap);
                        const seatOffset = tci * seatsPerSide;
                        return (
                          <g key={`tc-${tci}`}>
                            {/* Table bar */}
                            <rect x={tableX} y={baseY} width={tableW} height={24} rx={6}
                              className="fill-primary/10 stroke-primary/30" strokeWidth={1.5} />
                            <text x={tableX + tableW / 2} y={baseY + 12} textAnchor="middle" dominantBaseline="middle" className="fill-primary/50 text-[10px]">
                              {/* Row number on the first bar lets the PDF index (第N排…) be matched on the chart. */}
                              {tci === 0 ? `${tFormat(t('seat.editor.lab.rowNum'), rowIdx + 1)} · ` : ''}
                              {tableCols > 1 ? tFormat(t('seat.editor.lab.longTableNumbered'), tci + 1) : t('seat.editor.lab.longTable')}
                            </text>

                            {/* Top seats */}
                            {showTop && topGroup && Array.from({ length: seatsPerSide }).map((_, ci) => {
                              const x = tableX + gap + ci * (seatW + gap);
                              const y = baseY - seatH - 8;
                              const globalCol = seatOffset + ci;
                              const name = topGroup.students[globalCol] || '';
                              return renderSeat(x, y, name, seatKey(rowIdx, 'top', globalCol));
                            })}

                            {/* Bottom seats */}
                            {showBottom && bottomGroup && (
                              <>
                                {Array.from({ length: seatsPerSide }).map((_, ci) => {
                                  const x = tableX + gap + ci * (seatW + gap);
                                  const y = dualSide ? baseY + 28 : baseY + 24 + 8;
                                  const globalCol = seatOffset + ci;
                                  const name = bottomGroup.students[globalCol] || '';
                                  return renderSeat(x, y, name, seatKey(rowIdx, 'bottom', globalCol));
                                })}
                              </>
                            )}
                          </g>
                        );
                      })}

                      {!sceneLocked && (
                      <g onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); rotateRow(rowIdx); }} style={{ cursor: 'pointer' }}>
                        <rect x={allTableStartX + allTableW + 12} y={baseY + 2} width={30} height={20} rx={5} className="fill-card stroke-border hover:stroke-primary/60" strokeWidth={1.2} />
                        <text x={allTableStartX + allTableW + 27} y={baseY + 12} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">90°</text>
                      </g>
                      )}
                      </g>
                    </g>
                  );
                })}
              </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {(seatReadiness.ready || leavePool.length > 0) && (
        <LeavePoolPanel entries={leavePool} onRestore={restoreFromLeave} onDropName={dropToLeave} />
      )}
      <p className="text-center text-xs text-muted-foreground mt-4">
        {t('seat.editor.lab.dragHint')}
      </p>
      <SeatCheckinDialog
        open={checkinOpen}
        onOpenChange={setCheckinOpen}
        seatData={seats}
        studentNames={students.map(s => s.name)}
        seatAssignmentReady={seatReadiness.ready}
        seatAssignedCount={seatReadiness.assignedCount}
        sceneType="computerLab"
        sceneConfig={exportSceneConfig}
        className={recordName.trim()}
        pngFileName={recordName.trim() || t('seat.editor.scene.labFile')}
        onSessionCreated={({ checkinUrl }) => handleSessionCreated(checkinUrl)}
      />
    </div>
  );
}
