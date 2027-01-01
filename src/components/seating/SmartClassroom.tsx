import { seatHealth, smartChairExpansion } from '@/lib/seat-capacity';
import { SeatActionBar, SeatCapacityBanner, SeatChartExport, SeatCheckinAction, useSeatWorkflowCopy } from './SeatWorkflow';
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowRightLeft } from 'lucide-react';
import { LayoutGrid, Shuffle, QrCode, Save, RotateCcw, Users, Trash2, Pencil } from 'lucide-react';
import ExportButtons from '@/components/ExportButtons';
import { buildTableSeatIndex } from '@/lib/seat-index';
import SeatCheckinDialog from '@/components/SeatCheckinDialog';
import TitleRankConfigDialog from './TitleRankConfigDialog';
import { useRoundTableDrag } from './useRoundTableDrag';
import { useSeatExportQr } from './useSeatExportQr';
import { evaluateSeatCheckinReadiness } from '@/lib/seat-checkin-policy';
import { acceptStudentDragOver, readDraggedStudentName, applyStudentDropToGrid, handleStudentDragLeave, clearStudentDropHint } from '@/lib/seat-name-drop';
import { getTableGeometry } from '@/lib/table-shape';
import {
  EMPTY_SMART_EXTRA_SEATS,
  SMART_EXTRA_SEAT_SIDES,
  buildSmartExtraSeatIndex,
  fillSmartExtraSeats,
  layoutSmartExtraSeats,
  normalizeSmartExtraSeats,
  normalizeSmartExtraSeatGrids,
  type SmartExtraSeatGrids,
  normalizeSmartExtraSeatPositions,
  moveSmartExtraSeat,
  type SmartExtraSeatPositions,
  remainingNamesAfterTables,
  resizeSmartExtraSeatGrid,
  smartExtraSeatCapacity,
  smartExtraSeatKey,
  smartExtraSeatLabel,
  type SmartExtraSeatAssignment,
  type SmartExtraSeatSide,
} from '@/lib/smart-extra-seats';

import ZoomControls, { useSceneZoom, useZoomGestures } from './ZoomControls';
import LeavePoolPanel from './LeavePoolPanel';
import { useGridLeavePool } from './useGridLeavePool';
import { toast } from 'sonner';
import { buildOrganizationColorResolver } from '@/lib/org-color';
import { buildTitleScorer, loadTitleRankRuleText, saveTitleRankRuleText } from '@/lib/title-rank';
import {
  loadLastGroups,
  saveLastGroups,
  loadSmartClassroomSnapshot,
  saveSmartClassroomSnapshot,
  groupsFromSeatAssignment,
  loadSmartClassroomHistory,
  saveSmartClassroomHistory,
  SmartClassroomHistoryItem,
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
  students: { id: string; name: string; studentNumber?: string; organization?: string; title?: string }[];
  frontDoorPosition?: 'top' | 'bottom' | 'left' | 'right';
  backDoorPosition?: 'top' | 'bottom' | 'left' | 'right';
  entryDoorMode?: 'front' | 'back' | 'both';
}

type SmartSeatMode = 'tableRoundRobin' | 'tableGrouped' | 'verticalS' | 'horizontalS' | 'orgTablePodium';
type TableShape = 'round' | 'square' | 'rect' | 'custom';
type RefKey = 'screen' | 'podium' | 'frontDoor' | 'backDoor' | 'window';
type RefPositions = Record<RefKey, { x: number; y: number }>;
type RefVisible = Record<RefKey, boolean>;

/** Compute seat centre positions around a table body (square/rect), starting
 *  top-left and going clockwise. Delegates to the shared geometry module so the
 *  student check-in view stays pixel-consistent with this editor. */
function getSeatPositions(
  shape: Exclude<TableShape, 'round'>,
  cx: number,
  cy: number,
  sidePeople: 1 | 2,
  customLong = 3,
  customShort = 2,
): { positions: { x: number; y: number }[]; body: { x: number; y: number; w: number; h: number }; seat?: { w: number; h: number } } {
  const geo = getTableGeometry(shape, cx, cy, {
    seatsPerTable: 0,
    squareSidePeople: sidePeople,
    customLongPeople: customLong,
    customShortPeople: customShort,
  });
  const body = geo.body.kind === 'rect'
    ? { x: geo.body.x, y: geo.body.y, w: geo.body.w, h: geo.body.h }
    : { x: cx - geo.body.r, y: cy - geo.body.r, w: geo.body.r * 2, h: geo.body.r * 2 };
  return geo.seat ? { positions: geo.positions, body, seat: { w: geo.seat.w, h: geo.seat.h } } : { positions: geo.positions, body };
}

/** Return the minimum horizontal/vertical gap (in px) between adjacent tables
 *  so that seat circles and name labels of neighbours don't collide, based on
 *  the table shape and side-people counts. The SVG viewbox is 160×160 with the
 *  table centred at (80,80); anything beyond ±80 spills into the neighbour. */
function getMinTableGaps(
  shape: TableShape,
  squareSidePeople: 1 | 2,
  customLong: number,
  customShort: number,
): { col: number; row: number } {
  const seatOffset = 20;
  const seatRadius = 16;
  const breathing = 8; // extra room so names never touch the neighbour
  const base = 12; // never go below this even for tiny round tables
  if (shape === 'round') {
    // seats sit on r=52 with radius 16 → extent ≈ 68 from centre, fits in 80.
    return { col: base + 8, row: base + 8 };
  }
  if (shape === 'square' && squareSidePeople === 2) {
    // capsule seats: extentX 84, extentY 74 from centre (tile half = 80)
    const g = Math.max(base + 8, (84 - 80) * 2 + breathing + 8);
    return { col: g, row: g };
  }
  if (shape === 'square') {
    const halfBody = 32;
    const extent = halfBody + seatOffset + seatRadius; // ≈ 68
    const spill = Math.max(0, extent - 80);
    const g = Math.max(base + 8, spill * 2 + breathing);
    return { col: g, row: g };
  }
  if (shape === 'custom') {
    const hw = Math.max(28, Math.max(1, Math.floor(customLong)) * 14);
    const hh = Math.max(20, Math.max(1, Math.floor(customShort)) * 14);
    const extentX = hw + seatOffset + seatRadius;
    const extentY = hh + seatOffset + seatRadius;
    const col = Math.max(base, (extentX - 80) * 2 + breathing);
    const row = Math.max(base, (extentY - 80) * 2 + breathing);
    return { col, row };
  }
  // rect
  const extentX = 42 + seatOffset + seatRadius; // 78
  const extentY = 25 + seatOffset + seatRadius; // 61
  const col = Math.max(base, (extentX - 80) * 2 + breathing);
  const row = Math.max(base, (extentY - 80) * 2 + breathing);
  return { col, row };
}

function getDefaultRefPositions(roomWidth: number, roomHeight: number): RefPositions {
  const badgeW = 94;
  const centeredX = Math.round((roomWidth - badgeW) / 2);
  const leftX = 8;
  const centerY = Math.max(20, Math.round((roomHeight - 32) / 2));
  const rightX = Math.max(24, roomWidth - badgeW - 24);
  return {
    screen: { x: centeredX, y: 22 },
    podium: { x: centeredX, y: 74 },
    frontDoor: { x: leftX, y: centerY - 48 },
    backDoor: { x: rightX, y: Math.max(160, roomHeight - 56) },
    window: { x: 24, y: centerY },
  };
}

export default function SmartClassroom({
  students,
  frontDoorPosition = 'right',
  backDoorPosition = 'left',
  entryDoorMode = 'front',
}: Props) {
  const { t } = useLanguage();
  const workflow = useSeatWorkflowCopy();
  // 门窗位置状态
  const [frontDoor, setFrontDoor] = useState<'top' | 'bottom' | 'left' | 'right'>(frontDoorPosition);
  // 保证后门与前门不重叠
  const [backDoor, setBackDoor] = useState<'top' | 'bottom' | 'left' | 'right'>(backDoorPosition === frontDoorPosition ? (backDoorPosition === 'right' ? 'left' : 'right') : backDoorPosition);
  // 窗户自动避开门
  const [windowPos, setWindowPos] = useState<'left' | 'right'>(frontDoorPosition === 'left' ? 'right' : 'left');
  const [entryDoor, setEntryDoor] = useState<'front' | 'back' | 'both'>(entryDoorMode);
  // 讲台彻底移除
  // const [showPodium, setShowPodium] = useState(false);
  const initialTableCount = Math.max(1, Math.ceil(students.length / 6));
  const initialTableCols = Math.max(1, Math.ceil(Math.sqrt(initialTableCount)));
  const initialTableRows = Math.max(1, Math.ceil(initialTableCount / initialTableCols));

  const [seatsPerTable, setSeatsPerTable] = useState(6);
  const [tableShape, setTableShape] = useState<TableShape>('round');
  const [squareSidePeople, setSquareSidePeople] = useState<1 | 2>(2);
  const [customLongPeople, setCustomLongPeople] = useState<number>(3);
  const [customShortPeople, setCustomShortPeople] = useState<number>(2);
  const [tableCols, setTableCols] = useState(initialTableCols);
  const [tableRows, setTableRows] = useState(initialTableRows);
  const [tableCount, setTableCount] = useState(initialTableCount);
  const [groupCount, setGroupCount] = useState(4);
  const [mode, setMode] = useState<SmartSeatMode>('orgTablePodium');
  const [assignment, setAssignment] = useState<string[][]>([]);
  const [extraSeats, setExtraSeats] = useState<SmartExtraSeatAssignment>(EMPTY_SMART_EXTRA_SEATS);
  const [extraGridSettings, setExtraGridSettings] = useState<SmartExtraSeatGrids>(() => normalizeSmartExtraSeatGrids(undefined, EMPTY_SMART_EXTRA_SEATS));
  const extraSeatGrids = useMemo(() => normalizeSmartExtraSeatGrids(extraGridSettings, extraSeats), [extraGridSettings, extraSeats]);
  const [extraSeatPositions, setExtraSeatPositions] = useState<SmartExtraSeatPositions>({});
  const chairDragRef = useRef<{ key: string; x: number; y: number; startX: number; startY: number } | null>(null);
  const [closedSeats, setClosedSeats] = useState<Set<string>>(new Set());
  const [reservedTables, setReservedTables] = useState<Set<number>>(new Set());
  const [tableGap, setTableGap] = useState(20);
  const [tableGapRow, setTableGapRow] = useState(20);
  // Auto-bump spacing to a shape-aware minimum so names never overlap the neighbour.
  useEffect(() => {
    const { col, row } = getMinTableGaps(tableShape, squareSidePeople, customLongPeople, customShortPeople);
    setTableGap(prev => (prev < col ? Math.ceil(col) : prev));
    setTableGapRow(prev => (prev < row ? Math.ceil(row) : prev));
  }, [tableShape, squareSidePeople, customLongPeople, customShortPeople]);
  const [tablePositions, setTablePositions] = useState<{ x: number; y: number }[]>([]);
  const [refPositions, setRefPositions] = useState<RefPositions>(() => getDefaultRefPositions(920, 640));
  const [refVisible, setRefVisible] = useState<RefVisible>({
    screen: true,
    podium: true,
    frontDoor: true,
    backDoor: true,
    window: true,
  });
  const [refLocked, setRefLocked] = useState(false);
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [linkedGroupNames, setLinkedGroupNames] = useState<string[]>([]);
  const [recordName, setRecordName] = useState('');
  const [historyItems, setHistoryItems] = useState<SmartClassroomHistoryItem[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState('');
  const [titleRankRuleText, setTitleRankRuleText] = useState(() => loadTitleRankRuleText('smartClassroom'));
  const [showOrgColorMark, setShowOrgColorMark] = useState(true);
  const { replaceStudents } = useStudents();
  const { showAllClasses, setShowAllClasses, visibleHistoryItems } = useSeatHistoryClassFilter(historyItems, selectedHistoryId, setSelectedHistoryId);
  useSeatHistoryCloud('smart_classroom', setHistoryItems);

  const printRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ index: number; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const refDraggingRef = useRef<{ key: RefKey; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const seatDraggingRef = useRef(false);
  const restoredOnceRef = useRef(false);

  const combinedAssignment = useMemo(
    () => [...assignment, ...SMART_EXTRA_SEAT_SIDES.map(side => extraSeats[side])],
    [assignment, extraSeats],
  );
  const combinedRef = useRef(combinedAssignment);
  combinedRef.current = combinedAssignment;
  const extraRowIndex = useCallback((side: SmartExtraSeatSide) => tableCount + SMART_EXTRA_SEAT_SIDES.indexOf(side), [tableCount]);
  const combinedSeatKey = useCallback((row: number, seat: number) => {
    if (row < tableCount) return `${row}-${seat}`;
    const side = SMART_EXTRA_SEAT_SIDES[row - tableCount];
    return side ? smartExtraSeatKey(side, seat) : `extra-unknown-${row}-${seat}`;
  }, [tableCount]);
  const combinedSeatLabel = useCallback((row: number, seat: number) => {
    if (row < tableCount) return `${row + 1}桌${seat + 1}号`;
    const side = SMART_EXTRA_SEAT_SIDES[row - tableCount];
    return side ? smartExtraSeatLabel(side, seat) : '独立椅';
  }, [tableCount]);
  const setCombinedAssignment = useCallback<React.Dispatch<React.SetStateAction<string[][]>>>((update) => {
    const current = combinedRef.current;
    const next = typeof update === 'function' ? update(current) : update;
    combinedRef.current = next;
    setAssignment(Array.from({ length: tableCount }, (_, index) => [...(next[index] ?? [])]));
    setExtraSeats({
      left: [...(next[tableCount] ?? [])],
      right: [...(next[tableCount + 1] ?? [])],
      rear: [...(next[tableCount + 2] ?? [])],
    });
  }, [tableCount]);

  const { dragFrom, dropTarget, handleDragStart, handleDragOver, handleDrop, handleDragEnd } = useRoundTableDrag(combinedAssignment, setCombinedAssignment);

  const seatKey = (tableIndex: number, seatIndex: number) => `${tableIndex}-${seatIndex}`;

  // 请假池把正桌与独立椅视为同一座位空间，可跨区恢复。
  const { leavePool, moveToLeave, restore: restoreFromLeave, dropName: dropToLeave } = useGridLeavePool({
    assignment: combinedAssignment,
    setAssignment: setCombinedAssignment,
    isClosed: (i, j) => closedSeats.has(combinedSeatKey(i, j)),
    labelOf: combinedSeatLabel,
  });

  const toggleSeatOpen = (tableIndex: number, seatIndex: number) => {
    const key = seatKey(tableIndex, seatIndex);
    setClosedSeats(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleTableReserved = (tableIndex: number) => {
    setReservedTables(prev => {
      const next = new Set(prev);
      if (next.has(tableIndex)) {
        next.delete(tableIndex);
      } else {
        next.add(tableIndex);
        setAssignment(current => {
          const copied = current.map(row => [...row]);
          if (!copied[tableIndex]) return copied;
          copied[tableIndex] = copied[tableIndex].map(() => '');
          return copied;
        });
      }
      return next;
    });
  };

  const toggleRefVisible = (key: RefKey) => {
    setRefVisible(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const placeName = (tables: string[][], preferred: number, name: string) => {
    const order = [preferred, ...Array.from({ length: tableCount }, (_, i) => i).filter(i => i !== preferred)]
      .filter(tableIdx => !reservedTables.has(tableIdx));
    for (const tableIdx of order) {
      for (let seatIdx = 0; seatIdx < seatsPerTable; seatIdx++) {
        if (closedSeats.has(seatKey(tableIdx, seatIdx))) continue;
        if (!tables[tableIdx][seatIdx]) {
          tables[tableIdx][seatIdx] = name;
          return;
        }
      }
    }
  };

  const splitIntoGroups = (names: string[], count: number) => {
    const groups: string[][] = Array.from({ length: count }, () => []);
    names.forEach((n, i) => groups[i % count].push(n));
    return groups;
  };

  const scoreTitle = useMemo(() => buildTitleScorer(titleRankRuleText), [titleRankRuleText]);

  const orgByName = useMemo(() => {
    const map = new Map<string, string>();
    students.forEach(student => {
      const org = student.organization?.trim();
      if (org) map.set(student.name, org);
    });
    return map;
  }, [students]);

  const resolveOrgColor = useMemo(() => buildOrganizationColorResolver(Array.from(orgByName.values())), [orgByName]);

  const getNameColor = (name: string) => {
    if (!showOrgColorMark) return undefined;
    const org = orgByName.get(name);
    if (!org) return undefined;
    return resolveOrgColor(org);
  };

  /** Return distance of a table to the "front" side based on frontDoor direction */
  const tableDistToFront = (tableIndex: number) => {
    const row = Math.floor(tableIndex / tableCols);
    const col = tableIndex % tableCols;
    if (frontDoor === 'top') return row;           // row 0 nearest
    if (frontDoor === 'bottom') return tableRows - 1 - row; // last row nearest
    if (frontDoor === 'left') return col;           // col 0 nearest
    /* right */ return tableCols - 1 - col;         // last col nearest
  };

  /** Return "lateral" position of a table (perpendicular to front direction) */
  const tableLateral = (tableIndex: number) => {
    const row = Math.floor(tableIndex / tableCols);
    const col = tableIndex % tableCols;
    // For top/bottom front, lateral = column; for left/right front, lateral = row
    return (frontDoor === 'top' || frontDoor === 'bottom') ? col : row;
  };

  const lateralCount = (frontDoor === 'top' || frontDoor === 'bottom') ? tableCols : tableRows;

  const getPodiumPriorityTableOrder = () => {
    const center = (lateralCount - 1) / 2;
    return Array.from({ length: tableCount }, (_, i) => i)
      .filter(index => !reservedTables.has(index))
      .sort((a, b) => {
        const distA = tableDistToFront(a);
        const distB = tableDistToFront(b);
        if (distA !== distB) return distA - distB;
        const latA = tableLateral(a);
        const latB = tableLateral(b);
        const centerDistA = Math.abs(latA - center);
        const centerDistB = Math.abs(latB - center);
        if (centerDistA !== centerDistB) return centerDistA - centerDistB;
        return latA - latB;
      });
  };

  const getSeatOrderNearPodium = () => {
    const radius = 52;
    return Array.from({ length: seatsPerTable }, (_, i) => i)
      .sort((a, b) => {
        const angleA = (2 * Math.PI * a) / seatsPerTable - Math.PI / 2;
        const angleB = (2 * Math.PI * b) / seatsPerTable - Math.PI / 2;
        // Determine which axis points toward the front
        let valA: number, valB: number;
        if (frontDoor === 'top') { valA = radius * Math.sin(angleA); valB = radius * Math.sin(angleB); } // top = smaller y
        else if (frontDoor === 'bottom') { valA = -radius * Math.sin(angleA); valB = -radius * Math.sin(angleB); }
        else if (frontDoor === 'left') { valA = radius * Math.cos(angleA); valB = radius * Math.cos(angleB); } // left = smaller x (cos < 0)
        else { valA = -radius * Math.cos(angleA); valB = -radius * Math.cos(angleB); } // right
        if (valA !== valB) return valA - valB;
        return Math.abs(Math.cos(angleA)) - Math.abs(Math.cos(angleB));
      });
  };

  const getColumnPriority = () => {
    const center = (lateralCount - 1) / 2;
    return Array.from({ length: lateralCount }, (_, i) => i)
      .sort((a, b) => {
        const da = Math.abs(a - center);
        const db = Math.abs(b - center);
        if (da !== db) return da - db;
        return a - b;
      });
  };

  const getColumnTablesNearPodium = () => {
    const map = new Map<number, number[]>();
    for (let lat = 0; lat < lateralCount; lat++) {
      const tablesInLane = Array.from({ length: tableCount }, (_, i) => i)
        .filter(index => !reservedTables.has(index) && tableLateral(index) === lat)
        .sort((a, b) => tableDistToFront(a) - tableDistToFront(b));
      map.set(lat, tablesInLane);
    }
    return map;
  };

  const toPositiveInt = (value: number, fallback = 1) => {
    if (!Number.isFinite(value)) return fallback;
    const normalized = Math.floor(value);
    return normalized > 0 ? normalized : fallback;
  };

  const applyGridSize = (nextRows: number, nextCols: number) => {
    setTableRows(nextRows);
    setTableCols(nextCols);
    setTableCount(nextRows * nextCols);
  };

  const handleRowsChange = (raw: string) => {
    const nextRows = toPositiveInt(Number(raw), tableRows);
    applyGridSize(nextRows, tableCols);
  };

  const handleColsChange = (raw: string) => {
    const nextCols = toPositiveInt(Number(raw), tableCols);
    applyGridSize(tableRows, nextCols);
  };

  const handleTableCountChange = (raw: string) => {
    const nextCount = toPositiveInt(Number(raw), tableCount);
    setTableCount(nextCount);
    setTableRows(Math.max(1, Math.ceil(nextCount / tableCols)));
  };

  const commitAutoAssignment = (
    tables: string[][],
    sourceNames: string[],
    extraBase: SmartExtraSeatAssignment = extraSeats,
    closedOverride: Iterable<string> = closedSeats,
  ) => {
    setAssignment(tables);
    const overflow = remainingNamesAfterTables(sourceNames, tables);
    setExtraSeats(fillSmartExtraSeats(extraBase, overflow, closedOverride));
  };

  const applyGroupsToSeat = (fromGroups: ReturnType<typeof loadLastGroups>) => {
    const availableNames = new Set(students.map(s => s.name));
    const filteredGroups = fromGroups
      .map(group => ({
        ...group,
        members: group.members.filter(member => availableNames.has(member.name)),
      }))
      .filter(group => group.members.length > 0);

    if (filteredGroups.length === 0) {
      toast.error(t('seat.editor.common.noGroupsFound'));
      return false;
    }

    const nextTableCount = filteredGroups.length;
    const maxGroupSize = Math.max(...filteredGroups.map(group => group.members.length));
    const nextSeatsPerTable = Math.max(6, maxGroupSize);
    const nextTableCols = Math.max(1, Math.min(tableCols, nextTableCount));
    const nextTableRows = Math.max(1, Math.ceil(nextTableCount / nextTableCols));
    const nextAssignment = Array.from({ length: nextTableCount }, (_, index) => {
      const row = filteredGroups[index]?.members.map(member => member.name) ?? [];
      if (row.length >= nextSeatsPerTable) return row.slice(0, nextSeatsPerTable);
      return [...row, ...Array.from({ length: nextSeatsPerTable - row.length }, () => '')];
    });

    setSeatsPerTable(nextSeatsPerTable);
    setTableCount(nextTableCount);
    setTableCols(nextTableCols);
    setTableRows(nextTableRows);
    setGroupCount(nextTableCount);
    setMode('tableGrouped');
    setLinkedGroupNames(filteredGroups.map(group => group.name));
    commitAutoAssignment(nextAssignment, filteredGroups.flatMap(group => group.members.map(member => member.name)), extraSeats, new Set());
    setClosedSeats(new Set());
    setReservedTables(new Set());
    return true;
  };

  const getTableOrder = (seatMode: SmartSeatMode) => {
    const cols = tableCols;
    const rows = tableRows;
    const order: number[] = [];

    if (seatMode === 'verticalS') {
      for (let c = 0; c < cols; c++) {
        for (let ri = 0; ri < rows; ri++) {
          const r = c % 2 === 0 ? ri : rows - 1 - ri;
          const idx = r * cols + c;
          if (idx < tableCount) order.push(idx);
        }
      }
      return order;
    }

    if (seatMode === 'horizontalS') {
      for (let r = 0; r < rows; r++) {
        for (let ci = 0; ci < cols; ci++) {
          const c = r % 2 === 0 ? ci : cols - 1 - ci;
          const idx = r * cols + c;
          if (idx < tableCount) order.push(idx);
        }
      }
      return order;
    }

    return Array.from({ length: tableCount }, (_, i) => i);
  };

  const autoSeat = (shuffle = false, extraBase: SmartExtraSeatAssignment = extraSeats) => {
    const names = shuffle
      ? [...students.map(s => s.name)].sort(() => Math.random() - 0.5)
      : students.map(s => s.name);
    const tables: string[][] = Array.from({ length: tableCount }, () => Array.from({ length: seatsPerTable }, () => ''));

    if (mode === 'orgTablePodium' && !shuffle) {
      const seatOrder = getSeatOrderNearPodium();
      const columnPriority = getColumnPriority();
      const columnTables = getColumnTablesNearPodium();

      const groupsMap = new Map<string, Array<{ name: string; score: number }>>();
      students.forEach(student => {
        const org = student.organization?.trim() || t('seat.editor.common.unassignedOrg');
        const item = { name: student.name, score: scoreTitle(student.title) };
        const bucket = groupsMap.get(org);
        if (bucket) bucket.push(item);
        else groupsMap.set(org, [item]);
      });

      const groups = Array.from(groupsMap.values())
        .map(group => group.sort((a, b) => b.score - a.score))
        .sort((a, b) => {
          const topScoreDiff = (b[0]?.score ?? 0) - (a[0]?.score ?? 0);
          if (topScoreDiff !== 0) return topScoreDiff;
          return b.length - a.length;
        });

      const getColumnRemain = (col: number) => {
        const tablesInCol = columnTables.get(col) || [];
        let remain = 0;
        for (const tableIndex of tablesInCol) {
          for (const seatIndex of seatOrder) {
            if (closedSeats.has(seatKey(tableIndex, seatIndex))) continue;
            if (!tables[tableIndex][seatIndex]) remain++;
          }
        }
        return remain;
      };

      const placeIntoColumn = (col: number, group: Array<{ name: string; score: number }>, startCursor: number) => {
        const tablesInCol = columnTables.get(col) || [];
        let cursor = startCursor;
        for (const tableIndex of tablesInCol) {
          for (const seatIndex of seatOrder) {
            if (cursor >= group.length) return cursor;
            if (closedSeats.has(seatKey(tableIndex, seatIndex))) continue;
            if (tables[tableIndex][seatIndex]) continue;
            tables[tableIndex][seatIndex] = group[cursor].name;
            cursor++;
          }
        }
        return cursor;
      };

      groups.forEach(group => {
        let cursor = 0;

        // First pass: keep the unit in one column as much as possible.
        let primaryCol = columnPriority[0];
        let bestRemain = -1;
        columnPriority.forEach(col => {
          const remain = getColumnRemain(col);
          if (remain > bestRemain) {
            bestRemain = remain;
            primaryCol = col;
          }
        });

        cursor = placeIntoColumn(primaryCol, group, cursor);

        // Second pass: if overflow, spill to other columns in priority order.
        if (cursor < group.length) {
          columnPriority
            .filter(col => col !== primaryCol)
            .forEach(col => {
              if (cursor >= group.length) return;
              cursor = placeIntoColumn(col, group, cursor);
            });
        }
      });

      commitAutoAssignment(tables, names, extraBase);
      return;
    }

    if (mode === 'tableGrouped') {
      const cachedGroups = loadLastGroups();
      if (cachedGroups.length > 0 && !shuffle) {
        const ok = applyGroupsToSeat(cachedGroups);
        if (ok) return;
      }

      const groups = splitIntoGroups(names, Math.max(1, groupCount));
      groups.forEach((group, gi) => {
        group.forEach(n => placeName(tables, gi % tableCount, n));
      });
      commitAutoAssignment(tables, names, extraBase);
      return;
    }

    const order = getTableOrder(mode);
    names.forEach((n, i) => placeName(tables, order[i % order.length], n));
    commitAutoAssignment(tables, names, extraBase);
  };

  const buildSnapshot = () => ({
    seatsPerTable,
    tableCount,
    tableCols,
    tableRows,
    groupCount,
    mode,
    tableGap,
    tableGapRow,
    assignment,
    closedSeats: Array.from(closedSeats),
    reservedTables: Array.from(reservedTables),
    tableShape,
    squareSidePeople,
    customLongPeople,
    customShortPeople,
    extraSeats,
    extraSeatGrids,
    extraSeatPositions,
    updatedAt: new Date().toISOString(),
  });

  const saveToHistory = async () => {
    if (assignment.length === 0) {
      toast.error(t('seat.editor.common.noSeatsToSave'));
      return;
    }
    const name = recordName.trim() || defaultSeatHistoryName(t('seat.editor.scene.classroom'));
    const item = saveSmartClassroomHistory(name, withActiveClassContext(buildSnapshot()));
    let savedItem: SmartClassroomHistoryItem = item;
    const cloud = await saveCloudSeatHistory('smart_classroom', name, item.snapshot);
    if (cloud) savedItem = { id: cloud.id, name: cloud.name, createdAt: cloud.createdAt, snapshot: cloud.snapshot } as SmartClassroomHistoryItem;
    const localSaved = replaceSeatHistoryLocal('smart_classroom', [savedItem, ...loadSmartClassroomHistory().filter(history => history.id !== item.id)]);
    const nextItems = [savedItem, ...historyItems].slice(0, 50);
    setHistoryItems(nextItems);
    setSelectedHistoryId(savedItem.id);
    setRecordName(name);
    saveSmartClassroomSnapshot(item.snapshot);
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
    const validStudentNames = new Set(restoredStudents.map(s => s.name));
    const sanitizedAssignment = snapshot.assignment.map(table =>
      table.map(name => (validStudentNames.has(name) ? name : ''))
    );
    const sanitizedExtraSeats = normalizeSmartExtraSeats(snapshot.extraSeats);
    SMART_EXTRA_SEAT_SIDES.forEach(side => {
      sanitizedExtraSeats[side] = sanitizedExtraSeats[side].map(name => validStudentNames.has(name) ? name : '');
    });

    setSeatsPerTable(Math.max(3, snapshot.seatsPerTable));
    setTableCount(Math.max(1, snapshot.tableCount));
    setTableCols(Math.max(1, snapshot.tableCols));
    setTableRows(Math.max(1, snapshot.tableRows));
    setGroupCount(Math.max(1, snapshot.groupCount));
    setMode(snapshot.mode);
    setTableGap(Math.max(0, snapshot.tableGap));
    setTableGapRow(Math.max(0, snapshot.tableGapRow ?? snapshot.tableGap));
    setAssignment(sanitizedAssignment);
    setExtraSeats(sanitizedExtraSeats);
    setExtraGridSettings(normalizeSmartExtraSeatGrids(snapshot.extraSeatGrids, sanitizedExtraSeats));
    setExtraSeatPositions(normalizeSmartExtraSeatPositions(snapshot.extraSeatPositions));
    setClosedSeats(new Set(snapshot.closedSeats || []));
    setReservedTables(new Set(snapshot.reservedTables || []));
    if (snapshot.tableShape) setTableShape(snapshot.tableShape);
    if (snapshot.squareSidePeople === 1 || snapshot.squareSidePeople === 2) {
      setSquareSidePeople(snapshot.squareSidePeople);
    }
    if (typeof snapshot.customLongPeople === 'number' && snapshot.customLongPeople > 0) {
      setCustomLongPeople(Math.floor(snapshot.customLongPeople));
    }
    if (typeof snapshot.customShortPeople === 'number' && snapshot.customShortPeople > 0) {
      setCustomShortPeople(Math.floor(snapshot.customShortPeople));
    }
    setRecordName(item.name);
    saveSmartClassroomSnapshot({ ...snapshot, assignment: sanitizedAssignment, extraSeats: sanitizedExtraSeats });
    toast.success(t('seat.editor.common.restoredHistory'));
  };

  const seatByLastGroups = () => {
    const cachedGroups = loadLastGroups();
    if (cachedGroups.length === 0) {
      toast.error(t('seat.editor.common.noGroups'));
      return;
    }
    const ok = applyGroupsToSeat(cachedGroups);
    if (ok) {
      toast.success(t('seat.editor.common.byGroupOneTableDone'));
    }
  };

  const tableGridWidth = tableCols * 160 + Math.max(0, tableCols - 1) * tableGap;
  const tableGridHeight = tableRows * 160 + Math.max(0, tableRows - 1) * tableGapRow;
  const leftMargin = extraSeats.left.length > 0 ? 100 + (extraSeatGrids.left.cols - 1) * 54 : 0;
  const rightMargin = extraSeats.right.length > 0 ? 100 + (extraSeatGrids.right.cols - 1) * 54 : 0;
  const rearMargin = extraSeats.rear.length > 0 ? 100 + (extraSeatGrids.rear.rows - 1) * 46 : 0;
  const rearDoorMargin = extraSeats.rear.length > 0 && (frontDoor === 'bottom' || backDoor === 'bottom') ? 160 : 0;
  const coreRoomHeight = Math.max(640, tableGridHeight + 240);
  const roomWidth = Math.max(
    920 + 2 * Math.max(leftMargin, rightMargin) + rearDoorMargin,
    tableGridWidth + 220 + 2 * Math.max(leftMargin, rightMargin) + rearDoorMargin,
    extraSeatGrids.rear.cols * 54 + 420 + rearDoorMargin,
  );
  const roomHeight = Math.max(
    coreRoomHeight + rearMargin,
    142 + Math.max(extraSeatGrids.left.rows, extraSeatGrids.right.rows) * 46 + 380 + rearMargin,
  );
  const tableGridLeft = (roomWidth - tableGridWidth) / 2;
  const tableGridTop = (coreRoomHeight - tableGridHeight) / 2;
  const extraSeatPoints = {
    left: layoutSmartExtraSeats('left', extraSeats.left.length, roomWidth, roomHeight, { frontDoor, backDoor, windowPos }, { left: tableGridLeft, right: tableGridLeft + tableGridWidth }, extraSeatGrids.left),
    right: layoutSmartExtraSeats('right', extraSeats.right.length, roomWidth, roomHeight, { frontDoor, backDoor, windowPos }, { left: tableGridLeft, right: tableGridLeft + tableGridWidth }, extraSeatGrids.right),
    rear: layoutSmartExtraSeats('rear', extraSeats.rear.length, roomWidth, roomHeight, { frontDoor, backDoor, windowPos }, { left: tableGridLeft, right: tableGridLeft + tableGridWidth }, extraSeatGrids.rear),
  };
  for (const side of SMART_EXTRA_SEAT_SIDES) {
    extraSeatPoints[side] = extraSeatPoints[side].map((point, index) => {
      const saved = extraSeatPositions[smartExtraSeatKey(side, index)];
      return saved ? { x: saved.x * roomWidth, y: saved.y * roomHeight } : point;
    });
  }
  const resolvedExtraSeatPositions: SmartExtraSeatPositions = {};
  for (const side of SMART_EXTRA_SEAT_SIDES) {
    extraSeatPoints[side].forEach((point, index) => {
      resolvedExtraSeatPositions[smartExtraSeatKey(side, index)] = { x: point.x / roomWidth, y: point.y / roomHeight };
    });
  }
  const zoom = useSceneZoom({ contentWidth: roomWidth, contentHeight: roomHeight });
  useZoomGestures({ setScale: zoom.setScale, targetRef: zoom.containerRef });
  const exportSceneConfig = {
    seatsPerTable, tableCount, tableCols, tableRows,
    frontDoorPosition: frontDoor,
    backDoorPosition: backDoor,
    entryDoorMode: entryDoor,
    // Table geometry must travel with the session so the student check-in view
    // renders the same shape / seat order as the teacher editor.
    tableShape,
    squareSidePeople,
    customLongPeople,
    customShortPeople,
    tableGap,
    tableGapRow,
    closedSeats: Array.from(closedSeats),
    reservedTables: Array.from(reservedTables),
    extraSeats,
    extraSeatGrids,
    extraSeatPositions: resolvedExtraSeatPositions,
    tableCenters: assignment.map((_, index) => ({
      x: (tableGridLeft + (index % tableCols) * (160 + tableGap) + 80 + (tablePositions[index]?.x ?? 0)) / roomWidth,
      y: (tableGridTop + Math.floor(index / tableCols) * (160 + tableGapRow) + 80 + (tablePositions[index]?.y ?? 0)) / roomHeight,
    })),
    roomWidth,
    roomHeight,
  };
  const seatReadiness = useMemo(() => evaluateSeatCheckinReadiness(combinedAssignment), [combinedAssignment]);
  const seatAssignmentReady = seatReadiness.ready;
  const { className: exportClassName, resolveQrCode, handleSessionCreated } = useSeatExportQr({
    seatData: assignment,
    studentNames: students.map(s => s.name),
    seatAssignmentReady,
    sceneConfig: exportSceneConfig,
    sceneType: 'smartClassroom',
  });

  const defaultRefPositions = useMemo(() => getDefaultRefPositions(roomWidth, roomHeight), [roomWidth, roomHeight]);
  const refBadgeClass = 'absolute h-8 pl-2 pr-2.5 rounded-lg border border-primary/30 bg-primary/10 text-primary shadow-xs cursor-move select-none inline-flex items-center gap-1.5';
  const refIconClass = 'inline-flex items-center justify-center w-5 h-5 rounded-md border border-primary/30 bg-background/80 text-[11px] leading-none';
  const refTextClass = 'text-[11px] font-medium leading-none tracking-wide';

  useEffect(() => {
    const extraCapacity = smartExtraSeatCapacity(extraSeats, closedSeats);
    const requiredTableCount = Math.max(1, Math.ceil(Math.max(0, students.length - extraCapacity) / Math.max(1, seatsPerTable)));
    if (requiredTableCount <= tableCount) return;
    setTableCount(requiredTableCount);
    setTableRows(Math.max(1, Math.ceil(requiredTableCount / tableCols)));
  }, [students.length, seatsPerTable, tableCols, tableCount, extraSeats, closedSeats]);

  // Non-round tables have a fixed seat count derived from their geometry.
  useEffect(() => {
    if (tableShape === 'square') setSeatsPerTable(4 * squareSidePeople);
    else if (tableShape === 'rect') setSeatsPerTable(6);
    else if (tableShape === 'custom') setSeatsPerTable(2 * (customLongPeople + customShortPeople));
  }, [tableShape, squareSidePeople, customLongPeople, customShortPeople]);

  useEffect(() => {
    setRefPositions(defaultRefPositions);
  }, [defaultRefPositions]);

  useEffect(() => {
    setTablePositions(Array(tableCount).fill({ x: 0, y: 0 }));
  }, [tableCount]);

  useEffect(() => {
    setClosedSeats(prev => {
      const next = new Set<string>();
      prev.forEach(key => {
        if (key.startsWith('extra-')) {
          const [, side, seatStr] = key.split('-');
          const seat = Number(seatStr);
          if ((side === 'left' || side === 'right' || side === 'rear') && seat >= 0 && seat < extraSeats[side].length) next.add(key);
          return;
        }
        const [tableStr, seatStr] = key.split('-');
        const t = Number(tableStr);
        const s = Number(seatStr);
        if (t < tableCount && s < seatsPerTable) next.add(key);
      });
      return next;
    });
  }, [tableCount, seatsPerTable, extraSeats.left.length, extraSeats.right.length, extraSeats.rear.length]);

  useEffect(() => {
    setReservedTables(prev => {
      const next = new Set<number>();
      prev.forEach(index => {
        if (index < tableCount) next.add(index);
      });
      return next;
    });
  }, [tableCount]);

  useEffect(() => {
    if (restoredOnceRef.current) return;
    const snapshot = loadSmartClassroomSnapshot();
    let valid = false;
    if (snapshot && Array.isArray(snapshot.assignment) && snapshot.assignment.length > 0) {
      const validStudentNames = new Set(students.map(s => s.name));
      const sanitizedAssignment = snapshot.assignment.map(table =>
        table.map(name => (validStudentNames.has(name) ? name : ''))
      );
      const sanitizedExtraSeats = normalizeSmartExtraSeats(snapshot.extraSeats);
      SMART_EXTRA_SEAT_SIDES.forEach(side => {
        sanitizedExtraSeats[side] = sanitizedExtraSeats[side].map(name => validStudentNames.has(name) ? name : '');
      });
      setSeatsPerTable(Math.max(3, snapshot.seatsPerTable));
      setTableCount(Math.max(1, snapshot.tableCount));
      setTableCols(Math.max(1, snapshot.tableCols));
      setTableRows(Math.max(1, snapshot.tableRows));
      setGroupCount(Math.max(1, snapshot.groupCount));
      setMode(snapshot.mode);
      setTableGap(Math.max(0, snapshot.tableGap));
      setTableGapRow(Math.max(0, snapshot.tableGapRow ?? snapshot.tableGap));
      setAssignment(sanitizedAssignment);
      setExtraSeats(sanitizedExtraSeats);
      setExtraGridSettings(normalizeSmartExtraSeatGrids(snapshot.extraSeatGrids, sanitizedExtraSeats));
      setExtraSeatPositions(normalizeSmartExtraSeatPositions(snapshot.extraSeatPositions));
      setClosedSeats(new Set(snapshot.closedSeats || []));
      setReservedTables(new Set(snapshot.reservedTables || []));
      if (snapshot.tableShape) setTableShape(snapshot.tableShape);
      if (snapshot.squareSidePeople === 1 || snapshot.squareSidePeople === 2) {
        setSquareSidePeople(snapshot.squareSidePeople);
      }
      if (typeof snapshot.customLongPeople === 'number' && snapshot.customLongPeople > 0) {
        setCustomLongPeople(Math.floor(snapshot.customLongPeople));
      }
      if (typeof snapshot.customShortPeople === 'number' && snapshot.customShortPeople > 0) {
        setCustomShortPeople(Math.floor(snapshot.customShortPeople));
      }
      valid = true;
    }
    if (!valid) {
      // 快照损坏或无效，自动清空并恢复初始状态
      setAssignment([]);
      setExtraSeats(EMPTY_SMART_EXTRA_SEATS);
      setExtraGridSettings(normalizeSmartExtraSeatGrids(undefined, EMPTY_SMART_EXTRA_SEATS));
      setExtraSeatPositions({});
      setClosedSeats(new Set());
      setReservedTables(new Set());
      localStorage.removeItem('smartClassroomSnapshot');
    }
    restoredOnceRef.current = true;
  }, [students]);

  useEffect(() => {
    if (assignment.length === 0) return;

    const nextGroups = groupsFromSeatAssignment(assignment, linkedGroupNames);
    if (nextGroups.length > 0) {
      saveLastGroups(nextGroups);
      const nextNames = nextGroups.map(group => group.name);
      if (nextNames.join('|') !== linkedGroupNames.join('|')) {
        setLinkedGroupNames(nextNames);
      }
    }

    saveSmartClassroomSnapshot({
      seatsPerTable,
      tableCount,
      tableCols,
      tableRows,
      groupCount,
      mode,
      tableGap,
      tableGapRow,
      assignment,
      closedSeats: Array.from(closedSeats),
      reservedTables: Array.from(reservedTables),
      tableShape,
      squareSidePeople,
      customLongPeople,
      customShortPeople,
      extraSeats,
      extraSeatGrids,
      extraSeatPositions,
      updatedAt: new Date().toISOString(),
    });
  }, [assignment, extraSeats, extraSeatGrids, extraSeatPositions, seatsPerTable, tableCount, tableCols, tableRows, groupCount, mode, tableGap, tableGapRow, closedSeats, reservedTables, linkedGroupNames, tableShape, squareSidePeople, customLongPeople, customShortPeople]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const tableDrag = draggingRef.current;
      if (tableDrag) {
        const dx = e.clientX - tableDrag.startX;
        const dy = e.clientY - tableDrag.startY;
        const idx = tableDrag.index;
        const nx = tableDrag.origX + dx;
        const ny = tableDrag.origY + dy;
        setTablePositions(pos => {
          if (idx < 0) return pos;
          const next = pos.slice();
          while (next.length <= idx) next.push({ x: 0, y: 0 });
          next[idx] = { x: nx, y: ny };
          return next;
        });
      }

      const refDrag = refDraggingRef.current;
      if (refDrag) {
        const dx = e.clientX - refDrag.startX;
        const dy = e.clientY - refDrag.startY;
        const key = refDrag.key;
        const nx = refDrag.origX + dx;
        const ny = refDrag.origY + dy;
        setRefPositions(prev => ({
          ...prev,
          [key]: { x: nx, y: ny },
        }));
      }
    };

    const handleMouseUp = () => {
      draggingRef.current = null;
      refDraggingRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const startTableDrag = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    if (seatDraggingRef.current) return;
    draggingRef.current = {
      index,
      startX: e.clientX,
      startY: e.clientY,
      origX: tablePositions[index]?.x || 0,
      origY: tablePositions[index]?.y || 0,
    };
  };

  const startRefDrag = (e: React.MouseEvent, key: RefKey) => {
    if (refLocked) return;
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

  const renderRoundTable = (tableIndex: number, people: string[]) => {
    const cx = 80;
    const cy = 80;
    const roundRadius = 52;
    const totalSlots = seatsPerTable;
    const pos = tablePositions[tableIndex] || { x: 0, y: 0 };
    const isReservedTable = reservedTables.has(tableIndex);

    // Compute seat centres and (for square/rect) the table body rect.
    let seatCentres: { x: number; y: number }[];
    let bodyRect: { x: number; y: number; w: number; h: number } | null = null;
    let capsule: { w: number; h: number } | null = null;
    if (tableShape === 'round') {
      seatCentres = Array.from({ length: totalSlots }, (_, i) => {
        const angle = (2 * Math.PI * i) / totalSlots - Math.PI / 2;
        return { x: cx + roundRadius * Math.cos(angle), y: cy + roundRadius * Math.sin(angle) };
      });
    } else {
      const g = getSeatPositions(tableShape, cx, cy, squareSidePeople, customLongPeople, customShortPeople);
      seatCentres = g.positions;
      bodyRect = g.body;
      capsule = g.seat ?? null;
    }

    // Auto-size seats so adjacent circles never overlap, and scale the name
    // font to match — full names stay legible without truncation.
    let minSeatDist = Infinity;
    for (let i = 0; i < seatCentres.length; i++) {
      for (let j = i + 1; j < seatCentres.length; j++) {
        const dx = seatCentres[i].x - seatCentres[j].x;
        const dy = seatCentres[i].y - seatCentres[j].y;
        const d = Math.hypot(dx, dy);
        if (d < minSeatDist) minSeatDist = d;
      }
    }
    if (!Number.isFinite(minSeatDist)) minSeatDist = 40;
    const seatRadius = Math.max(9, Math.min(18, Math.floor(minSeatDist / 2 - 2)));
    const nameFontSize = Math.max(8, Math.min(13, Math.round(seatRadius * 0.9)));
    const nameMaxWidth = capsule ? capsule.w - 4 : (seatRadius - 1) * 2;
    const capsuleFont = (name: string) => {
      const units = Array.from(name).reduce((w, ch) => w + (/[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0);
      const preferred = units <= 2 ? 12 : units <= 3 ? 11 : 10;
      return Math.max(8, Math.min(preferred, Math.floor((nameMaxWidth / Math.max(1, units)) * 10) / 10));
    };

    return (
      <div
        key={tableIndex}
        className="flex flex-col items-center gap-1 cursor-move"
        style={{ transform: `translate(${pos.x}px,${pos.y}px)` }}
        onMouseDown={e => startTableDrag(e, tableIndex)}
      >
        <svg width={160} height={160} viewBox="0 0 160 160" overflow="visible" className="font-sans" style={{ fontFamily: 'var(--font-family)', overflow: 'visible' }}>
          <g
            onMouseDown={e => {
              e.preventDefault();
              e.stopPropagation();
              toggleTableReserved(tableIndex);
            }}
            style={{ cursor: 'pointer' }}
          >
            {tableShape === 'round' ? (
              <circle
                cx={cx}
                cy={cy}
                r={36}
                className={isReservedTable ? 'fill-amber-100 stroke-amber-500' : 'fill-primary/10 stroke-primary/30'}
                strokeWidth={2}
              />
            ) : bodyRect ? (
              <rect
                x={bodyRect.x}
                y={bodyRect.y}
                width={bodyRect.w}
                height={bodyRect.h}
                rx={6}
                ry={6}
                className={isReservedTable ? 'fill-amber-100 stroke-amber-500' : 'fill-primary/10 stroke-primary/30'}
                strokeWidth={2}
              />
            ) : null}
            <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" className={isReservedTable ? 'fill-amber-700 text-[10px] font-semibold' : 'fill-primary text-[10px] font-medium'}>
              {tFormat(t('seat.editor.smart.tableNum'), tableIndex + 1)}
            </text>
            <text x={cx} y={cy + 8} textAnchor="middle" dominantBaseline="middle" className={isReservedTable ? 'fill-amber-700 text-[10px] font-semibold' : 'fill-muted-foreground text-[10px]'}>
              {isReservedTable ? t('seat.editor.common.reserved') : t('seat.editor.common.open')}
            </text>
          </g>
          {seatCentres.map(({ x: sx, y: sy }, i) => {
            const name = people[i] || '';
            const isClosed = closedSeats.has(seatKey(tableIndex, i));
            const isDragging = dragFrom?.table === tableIndex && dragFrom?.seat === i;
            const isOver = dropTarget?.table === tableIndex && dropTarget?.seat === i;
            return (
              <g
                key={i}
                style={{ cursor: name && !isClosed ? 'grab' : 'pointer' }}
                onDragOver={(e) => acceptStudentDragOver(e, { disabled: isClosed || isReservedTable, occupant: name })}
                onDragLeave={handleStudentDragLeave}
                onDrop={(e) => {
                  clearStudentDropHint(e);
                  if (isClosed || isReservedTable) return;
                  const dropped = readDraggedStudentName(e);
                  if (!dropped) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setCombinedAssignment(prev => applyStudentDropToGrid(prev, dropped, tableIndex, i));
                }}
                onPointerDown={name && !isClosed ? (e) => {
                  if (isReservedTable) return;
                  e.preventDefault();
                  e.stopPropagation();
                  seatDraggingRef.current = true;
                  handleDragStart(tableIndex, i);
                } : undefined}
                onPointerEnter={() => { if (dragFrom && !isClosed && !isReservedTable) handleDragOver(tableIndex, i); }}
                onPointerUp={() => {
                  if (dragFrom && !isClosed && !isReservedTable) handleDrop(tableIndex, i);
                  seatDraggingRef.current = false;
                }}
                onClick={() => { if (!name && !isReservedTable) toggleSeatOpen(tableIndex, i); }}
                onDoubleClick={(e) => { e.stopPropagation(); if (name && !isReservedTable) moveToLeave(tableIndex, i, name); }}
              >
{capsule ? (
                <rect
                  x={sx - capsule.w / 2} y={sy - capsule.h / 2} width={capsule.w} height={capsule.h} rx={capsule.h / 2} ry={capsule.h / 2}
                  className={
                    isReservedTable ? 'fill-amber-50 stroke-amber-200' :
                    isClosed ? 'fill-muted stroke-destructive/60' :
                    isDragging ? 'fill-primary/20 stroke-primary' :
                    isOver ? 'fill-accent stroke-primary' :
                    name ? 'fill-card stroke-border hover:stroke-primary/50' : 'fill-muted/50 stroke-border/50'
                  }
                  strokeWidth={isOver ? 2.5 : 1.5}
                  style={{ transition: 'all 0.15s' }}
                />
                ) : (
                <circle
                  cx={sx} cy={sy} r={seatRadius}
                  className={
                    isReservedTable ? 'fill-amber-50 stroke-amber-200' :
                    isClosed ? 'fill-muted stroke-destructive/60' :
                    isDragging ? 'fill-primary/20 stroke-primary' :
                    isOver ? 'fill-accent stroke-primary' :
                    name ? 'fill-card stroke-border hover:stroke-primary/50' : 'fill-muted/50 stroke-border/50'
                  }
                  strokeWidth={isOver ? 2.5 : 1.5}
                  style={{ transition: 'all 0.15s' }}
                />
                )}
                {isClosed && (
                  <text x={sx} y={sy + 1} textAnchor="middle" dominantBaseline="middle" className="fill-destructive pointer-events-none" style={{ fontSize: nameFontSize }}>
                    {t('seat.editor.common.off')}
                  </text>
                )}
                {name && !isDragging && (() => {
                  // Estimate CJK/latin width and shrink font if the name is too long
                  // to fit inside the (auto-sized) seat circle.
                  const fontSize = capsule ? capsuleFont(name) : nameFontSize;
                  const est = Array.from(name).reduce((w, ch) => w + (/[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0) * fontSize;
                  const fits = est <= nameMaxWidth + 0.5;
                  return (
                    <text
                      x={sx}
                      y={sy + 1}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="fill-foreground pointer-events-none"
                      style={{ fill: getNameColor(name), fontSize, fontWeight: capsule ? 500 : undefined }}
                      {...(fits ? {} : { textLength: nameMaxWidth, lengthAdjust: 'spacingAndGlyphs' as const })}
                    >
                      {name}
                    </text>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const renderExtraSeat = (side: SmartExtraSeatSide, index: number, point: { x: number; y: number }) => {
    const row = extraRowIndex(side);
    const name = extraSeats[side][index] || '';
    const key = smartExtraSeatKey(side, index);
    const isClosed = closedSeats.has(key);
    const isDragging = dragFrom?.table === row && dragFrom?.seat === index;
    const isOver = dropTarget?.table === row && dropTarget?.seat === index;
    const units = Array.from(name).reduce((width, char) => width + (/[\u4e00-\u9fff\uff00-\uffef]/.test(char) ? 1 : 0.55), 0);
    const fontSize = name ? Math.max(8, Math.min(units <= 2 ? 12 : units <= 3 ? 11 : 10, 40 / Math.max(1, units))) : 9;
    const shortLabel = `${side === 'left' ? '左' : side === 'right' ? '右' : '后'}${index + 1}`;
    return (
      <g
        key={key}
        transform={`translate(${point.x} ${point.y})`}
        style={{ cursor: name && !isClosed ? 'grab' : 'pointer', pointerEvents: 'auto' }}
        onDragOver={event => acceptStudentDragOver(event, { disabled: isClosed, occupant: name })}
        onDragLeave={handleStudentDragLeave}
        onDrop={event => {
          clearStudentDropHint(event);
          if (isClosed) return;
          const dropped = readDraggedStudentName(event);
          if (!dropped) return;
          event.preventDefault();
          event.stopPropagation();
          setCombinedAssignment(prev => applyStudentDropToGrid(prev, dropped, row, index));
        }}
        onPointerDown={name && !isClosed ? event => {
          event.preventDefault();
          event.stopPropagation();
          seatDraggingRef.current = true;
          handleDragStart(row, index);
        } : undefined}
        onPointerEnter={() => { if (dragFrom && !isClosed) handleDragOver(row, index); }}
        onPointerUp={() => {
          if (dragFrom && !isClosed) handleDrop(row, index);
          seatDraggingRef.current = false;
        }}
        onClick={() => { if (!name) {
          setClosedSeats(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
          });
        } }}
        onDoubleClick={event => {
          event.stopPropagation();
          if (name && !isClosed) moveToLeave(row, index, name);
        }}
      >
        <title>{smartExtraSeatLabel(side, index)}</title>
        <rect x={-26} y={-38} width={52} height={26} rx={6}
          fill="transparent" style={{ cursor: 'move', touchAction: 'none' }}
          role="button" tabIndex={0} aria-label={`移动${smartExtraSeatLabel(side, index)}`}
          data-testid={`move-${key}`}
          onPointerDown={event => {
            event.preventDefault(); event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            chairDragRef.current = { key, x: point.x, y: point.y, startX: event.clientX, startY: event.clientY };
          }}
          onPointerMove={event => {
            const drag = chairDragRef.current;
            if (!drag || drag.key !== key) return;
            event.stopPropagation();
            const svg = event.currentTarget.ownerSVGElement;
            const matrix = svg?.getScreenCTM();
            if (!matrix) return;
            const start = new DOMPoint(drag.startX, drag.startY).matrixTransform(matrix.inverse());
            const end = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
            setExtraSeatPositions(prev => ({ ...prev, [key]: moveSmartExtraSeat({ x: drag.x + end.x - start.x, y: drag.y + end.y - start.y }, roomWidth, roomHeight) }));
          }}
          onPointerUp={event => { event.stopPropagation(); chairDragRef.current = null; }}
          onPointerCancel={() => { chairDragRef.current = null; }}
          onLostPointerCapture={() => { chairDragRef.current = null; }}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
          onKeyDown={event => {
            const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
            if (!delta) return;
            event.preventDefault(); event.stopPropagation();
            setExtraSeatPositions(prev => ({ ...prev, [key]: moveSmartExtraSeat({ x: point.x + (delta[0] ?? 0), y: point.y + (delta[1] ?? 0) }, roomWidth, roomHeight) }));
          }} />
        <path style={{ pointerEvents: 'none' }} d="M -17 -14 L -17 -9 M 17 -14 L 17 -9 M -17 -14 L 17 -14" className="stroke-muted-foreground/60" strokeWidth={2} strokeLinecap="round" />
        <rect
          x={-22} y={-10} width={44} height={24} rx={7}
          className={isClosed ? 'fill-muted stroke-destructive/60' : isDragging ? 'fill-primary/20 stroke-primary' : isOver ? 'fill-accent stroke-primary' : name ? 'fill-card stroke-border hover:stroke-primary/50' : 'fill-muted/50 stroke-border/60'}
          strokeWidth={isOver ? 2.5 : 1.5}
        />
        <text x={0} y={-18} textAnchor="middle" className="fill-muted-foreground pointer-events-none" style={{ fontSize: 8 }}>{shortLabel}</text>
        <text
          x={0} y={3} textAnchor="middle" dominantBaseline="middle"
          className={`pointer-events-none ${isClosed ? 'fill-destructive' : name ? 'fill-foreground' : 'fill-muted-foreground'}`}
          style={{ fill: name && !isClosed ? getNameColor(name) : undefined, fontSize, fontWeight: name ? 500 : 400 }}
        >
          {isClosed ? t('seat.editor.common.off') : name || shortLabel}
        </text>
      </g>
    );
  };

  let openTableCapacity = 0;
  for (let tableIndex = 0; tableIndex < tableCount; tableIndex++) {
    if (reservedTables.has(tableIndex)) continue;
    for (let seatIndex = 0; seatIndex < seatsPerTable; seatIndex++) {
      if (!closedSeats.has(seatKey(tableIndex, seatIndex))) openTableCapacity++;
    }
  }
  const extraCapacity = smartExtraSeatCapacity(extraSeats, closedSeats);
  const missingCapacity = Math.max(0, students.length - openTableCapacity - extraCapacity);
  const openNames = assignment.flatMap((table, tableIndex) => reservedTables.has(tableIndex) ? [] : table.filter((_name, seatIndex) => !closedSeats.has(seatKey(tableIndex, seatIndex))));
  SMART_EXTRA_SEAT_SIDES.forEach(side => extraSeats[side].forEach((name, index) => { if (!closedSeats.has(smartExtraSeatKey(side, index))) openNames.push(name); }));
  const capacityHealth = seatHealth(students.map(student => student.name), openNames, openTableCapacity + extraCapacity);
  const changeExtraGrid = (side: SmartExtraSeatSide, field: 'rows' | 'cols', raw: number) => {
    const dimension = Math.max(0, Math.min(100, Math.floor(Number.isFinite(raw) ? raw : 0)));
    const next = { ...extraSeatGrids[side], [field]: dimension };
    let resized: SmartExtraSeatAssignment;
    try {
      resized = resizeSmartExtraSeatGrid(extraSeats, side, next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '行列设置无效');
      return;
    }
    setExtraGridSettings({ ...extraSeatGrids, [side]: next });
    setExtraSeats(resized);
    setExtraSeatPositions(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !key.startsWith(`extra-${side}-`))));
  };

  const addRecommendedExtraSeats = () => {
    const { extra: next, added, remaining } = smartChairExpansion(extraSeats, missingCapacity);
    if (!added) { toast.info('独立椅区域已满，请增加正桌或减少闭座'); return; }
    setExtraSeats(next);
    if (remaining) toast.warning(`已增加 ${added} 个独立椅，还缺 ${remaining} 席；原座次保持不变`);
    else toast.success(`已增加 ${added} 个独立椅，原座次保持不变，请继续排座`);
  };


  return (
    <div
      onMouseUp={() => {
        handleDragEnd();
        seatDraggingRef.current = false;
        refDraggingRef.current = null;
      }}
      onMouseLeave={() => {
        handleDragEnd();
        seatDraggingRef.current = false;
        refDraggingRef.current = null;
      }}
    >
      <SeatCapacityBanner health={capacityHealth} onExpand={addRecommendedExtraSeats} expandLabel={`一键加椅 · 缺 ${missingCapacity} 席`} />
      <SeatParametersPanel sceneLabel={t('seat.editor.scene.classroom')}>
      <div className="space-y-4">
      {/* 结构设置分区 */}
      <div className="flex flex-wrap items-start gap-2 sm:items-center sm:gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.frontDoor')}
          <select
            value={frontDoor}
            onChange={e => {
              const val = e.target.value as any;
              setFrontDoor(val);
              if (val === backDoor) setBackDoor(val === 'right' ? 'left' : 'right');
              if (val === windowPos) setWindowPos(val === 'left' ? 'right' : 'left');
            }}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="top">{t('seat.editor.common.topSide')}</option>
            <option value="bottom">{t('seat.editor.common.bottomSide')}</option>
            <option value="left">{t('seat.editor.common.leftSide')}</option>
            <option value="right">{t('seat.editor.common.rightSide')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.backDoor')}
          <select
            value={backDoor}
            onChange={e => {
              const val = e.target.value as any;
              setBackDoor(val);
              if (val === frontDoor) setFrontDoor(val === 'right' ? 'left' : 'right');
              if (val === windowPos) setWindowPos(val === 'left' ? 'right' : 'left');
            }}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="top">{t('seat.editor.common.topSide')}</option>
            <option value="bottom">{t('seat.editor.common.bottomSide')}</option>
            <option value="left">{t('seat.editor.common.leftSide')}</option>
            <option value="right">{t('seat.editor.common.rightSide')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.smart.entryDoor')}
          <select
            value={entryDoor}
            onChange={e => setEntryDoor(e.target.value as any)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="front">{t('seat.editor.smart.entryFront')}</option>
            <option value="back">{t('seat.editor.smart.entryBack')}</option>
            <option value="both">{t('seat.editor.smart.entryBoth')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.smart.windowSide')}
          <select
            value={windowPos}
            onChange={e => setWindowPos(e.target.value as any)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="left">{t('seat.editor.common.leftSide')}</option>
            <option value="right">{t('seat.editor.common.rightSide')}</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
        <span className="text-sm font-medium text-foreground">独立座椅 <span className="text-xs font-normal text-muted-foreground">（无桌独立椅）</span></span>
        {SMART_EXTRA_SEAT_SIDES.map(side => {
          const label = side === 'left' ? '左侧' : side === 'right' ? '右侧' : '后方';
          return (
            <div key={side} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{label}</span>
              {(['rows', 'cols'] as const).map(field => (
                <label key={field} className="flex items-center gap-1">
                  <Input type="number" min={0} max={100} step={1}
                    value={extraSeatGrids[side][field]}
                    onChange={event => changeExtraGrid(side, field, Number(event.target.value))}
                    className="h-8 w-16 text-center"
                    aria-label={`${label}独立椅${field === 'rows' ? '行数' : '列数'}`} />
                  <span>{field === 'rows' ? '行 ×' : '列'}</span>
                </label>
              ))}
              <span className="text-xs">{extraSeats[side].length} 个</span>
            </div>
          );
        })}
        <Button type="button" variant="outline" className="h-8" onClick={() => setExtraSeatPositions({})}>恢复网格对齐</Button>
        <span className="text-xs text-muted-foreground">独立椅容量 {extraCapacity}</span>
        {missingCapacity > 0 && (
          <Button type="button" variant="outline" className="h-8" onClick={addRecommendedExtraSeats}>
            一键补齐 {missingCapacity} 个独立椅
          </Button>
        )}
        <span className="text-xs text-muted-foreground">自动排座先坐正桌，多余人员依次进入独立椅；拖动椅背调整位置，拖动姓名换座</span>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-card/60 p-4">

        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          桌型
          <select
            value={tableShape}
            onChange={e => setTableShape(e.target.value as TableShape)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="round">圆桌</option>
            <option value="square">方桌</option>
            <option value="rect">长方桌</option>
            <option value="custom">自定义</option>
          </select>
        </label>
        {tableShape === 'square' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            每边人数
            <select
              value={squareSidePeople}
              onChange={e => setSquareSidePeople(Number(e.target.value) === 1 ? 1 : 2)}
              className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
            >
              <option value={1}>1 人/边（共 4 人）</option>
              <option value={2}>2 人/边（共 8 人）</option>
            </select>
          </label>
        )}
        {tableShape === 'custom' && (
          <>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              长
              <Input
                type="number"
                min={1}
                max={20}
                value={customLongPeople}
                onChange={e => setCustomLongPeople(Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)))}
                className="w-16 h-8 text-center"
              />
              人
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              宽
              <Input
                type="number"
                min={1}
                max={20}
                value={customShortPeople}
                onChange={e => setCustomShortPeople(Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)))}
                className="w-16 h-8 text-center"
              />
              人
            </label>
            <span className="text-xs text-muted-foreground">共 {2 * (customLongPeople + customShortPeople)} 人</span>
          </>
        )}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.perTable')}
          <Input
            type="number"
            min={3}
            max={12}
            value={seatsPerTable}
            disabled={tableShape !== 'round'}
            onChange={e => setSeatsPerTable(Math.max(3, Math.min(12, Number(e.target.value))))}
            className="w-16 h-8 text-center disabled:opacity-60"
            title={tableShape !== 'round' ? '非圆桌时由桌型自动决定' : undefined}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.rows')}
          <Input
            type="number"
            min={1}
            value={tableRows}
            onChange={e => handleRowsChange(e.target.value)}
            className="w-16 h-8 text-center"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.cols')}
          <Input
            type="number"
            min={1}
            value={tableCols}
            onChange={e => handleColsChange(e.target.value)}
            className="w-16 h-8 text-center"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.tables')}
          <Input
            type="number"
            min={1}
            value={tableCount}
            onChange={e => handleTableCountChange(e.target.value)}
            className="w-20 h-8 text-center"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.mode')}
          <select
            value={mode}
            onChange={e => setMode(e.target.value as SmartSeatMode)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="tableRoundRobin">{t('seat.editor.common.modeTableRoundRobin')}</option>
            <option value="tableGrouped">{t('seat.editor.common.modeTableGrouped')}</option>
            <option value="verticalS">{t('seat.editor.common.modeVerticalSTable')}</option>
            <option value="horizontalS">{t('seat.editor.common.modeHorizontalSTable')}</option>
            <option value="orgTablePodium">{t('seat.editor.common.modeOrgTablePodium')}</option>
          </select>
        </label>
        {mode === 'tableGrouped' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {t('seat.editor.common.groupCount')}
            <Input type="number" min={2} max={20} value={groupCount}
              onChange={e => setGroupCount(Math.max(2, Math.min(20, Number(e.target.value))))} className="w-16 h-8 text-center" />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-muted-foreground" title="列间距（水平方向）">
          {t('seat.editor.common.tableSpacing')}
          <span className="text-[11px] opacity-70">列</span>
          <Input type="number" min={0} max={200} value={tableGap}
            onChange={e => setTableGap(Math.max(0, Math.min(200, Number(e.target.value))))} className="w-16 h-8 text-center" />
          <span className="text-[11px] opacity-70">行</span>
          <Input type="number" min={0} max={200} value={tableGapRow}
            onChange={e => setTableGapRow(Math.max(0, Math.min(200, Number(e.target.value))))} className="w-16 h-8 text-center" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={showOrgColorMark}
            onChange={e => setShowOrgColorMark(e.target.checked)}
            className="accent-primary"
          />
          {t('seat.editor.common.orgColor')}
        </label>

        <Button variant="outline" onClick={seatByLastGroups} className="gap-2">
          <Users className="w-4 h-4" /> {t('seat.editor.common.byGroupOneTable')}
        </Button>
        <Button variant="outline" onClick={() => setRefPositions(defaultRefPositions)}>
          {t('seat.editor.common.resetReferences')}
        </Button>
        <TitleRankConfigDialog
          value={titleRankRuleText}
          sceneLabel={t('seat.editor.scene.classroom')}
          onSave={next => {
            const saved = saveTitleRankRuleText(next, 'smartClassroom');
            setTitleRankRuleText(saved);
          }}
        />
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.screen} onChange={() => toggleRefVisible('screen')} className="accent-primary" /> {t('seat.editor.common.screen')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.podium} onChange={() => toggleRefVisible('podium')} className="accent-primary" /> {t('seat.editor.common.podium')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.frontDoor} onChange={() => toggleRefVisible('frontDoor')} className="accent-primary" /> {t('seat.editor.common.frontDoor')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.backDoor} onChange={() => toggleRefVisible('backDoor')} className="accent-primary" /> {t('seat.editor.common.backDoor')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.window} onChange={() => toggleRefVisible('window')} className="accent-primary" /> {t('seat.editor.common.window')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refLocked} onChange={e => setRefLocked(e.target.checked)} className="accent-primary" /> {t('seat.editor.common.lockReferences')}
          </label>
        </div>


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
              setAssignment(Array.from({ length: tableCount }, () => Array.from({ length: seatsPerTable }, () => '')));
              setExtraSeats(prev => ({
                left: prev.left.map(() => ''),
                right: prev.right.map(() => ''),
                rear: prev.rear.map(() => ''),
              }));
            }}
            className="gap-2"
            title={t('seat.editor.common.clearTitle')}
          >
            <Trash2 className="w-4 h-4" /> {t('seat.editor.common.clear')}
          </Button>

        </div>}
        manage={<>        <label className="flex w-full sm:w-auto items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.name')}
          <Input
            type="text"
            value={recordName}
            onChange={e => setRecordName(e.target.value)}
            placeholder={t('seat.editor.common.namePlaceholder')}
            className="h-8 w-full sm:w-72"
          />
        </label>        <div className="flex min-w-0 w-full flex-wrap items-center gap-2 rounded-md border border-border/60 bg-background/80 px-2 py-1">
          <Button variant="outline" onClick={saveToHistory} className="gap-2 h-8" disabled={assignment.length === 0}>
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
          <Button
            variant="outline"
            onClick={restoreFromHistory}
            disabled={!selectedHistoryId}
            className="gap-2 h-8"
          >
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
              renameSeatHistoryLocal('smart_classroom', id, next);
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
              deleteSeatHistoryLocal('smart_classroom', id);
              setHistoryItems(prev => prev.filter(h => h.id !== id));
              setSelectedHistoryId('');
              toast.success(t('seat.editor.common.deleted'));
            }}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div></>}
        delivery={<><SeatCheckinAction onClick={() => { if (!students.length) { toast.info(workflow.prepare); return; } setCheckinOpen(true); }} /><SeatChartExport>        {assignment.length > 0 && (
          <ExportButtons
            targetRef={printRef}
            filename={recordName.trim() || t('seat.editor.scene.classroomFile')}
            resolveQrCode={resolveQrCode}
            titleValue={recordName}
            onTitleChange={setRecordName}
            hideTitleInput
            getSeatIndex={() => [
              ...buildTableSeatIndex(assignment, closedSeats, i => `第${i + 1}桌`, new Map(students.map(s => [s.name, s.studentNumber]))),
              ...buildSmartExtraSeatIndex(extraSeats, closedSeats, new Map(students.map(s => [s.name, s.studentNumber]))),
            ]}
            seatIndexNote="正桌按桌号，独立椅按座位图位置就座"
          />
        )}</SeatChartExport></>}
      />

      <div ref={printRef}>
        {assignment.length > 0 ? (
          <div className="space-y-2">
            <div className="flex justify-end">
              <ZoomControls scale={zoom.scale} onZoomIn={zoom.zoomIn} onZoomOut={zoom.zoomOut} onFit={zoom.fitToScreen} onReset={zoom.reset} />
            </div>
            <div ref={zoom.containerRef} className="overflow-auto pb-[max(0.5rem,env(safe-area-inset-bottom))] max-h-[80vh]">
              <div className="mx-auto" style={{ width: roomWidth * zoom.scale, height: roomHeight * zoom.scale }}>
                <div
                  className="relative rounded-xl border border-border bg-card/40"
                  style={{ width: roomWidth, height: roomHeight, transform: `scale(${zoom.scale})`, transformOrigin: 'top left' }}
                >
              {refVisible.screen && (
                <div
                  className={refBadgeClass}
                  style={{ left: refPositions.screen.x, top: refPositions.screen.y }}
                  onMouseDown={e => startRefDrag(e, 'screen')}
                >
                  <span className={refIconClass}>🖥️</span>
                  <span className={refTextClass}>{t('seat.editor.common.screen')}</span>
                </div>
              )}

              {refVisible.podium && (
                <div
                  className={refBadgeClass}
                  style={{ left: refPositions.podium.x, top: refPositions.podium.y }}
                  onMouseDown={e => startRefDrag(e, 'podium')}
                >
                  <span className={refIconClass}>🎤</span>
                  <span className={refTextClass}>{t('seat.editor.common.podium')}</span>
                </div>
              )}



              {/* 前门渲染 */}
              {refVisible.frontDoor && (() => {
                let style: React.CSSProperties = {};
                if (frontDoor === 'top') style = { left: Math.round(roomWidth / 2 - 47), top: 8 };
                if (frontDoor === 'bottom') style = { left: Math.round(roomWidth / 2 - 47), top: roomHeight - 32 };
                if (frontDoor === 'left') style = { left: 8, top: Math.round(roomHeight / 2 - 48) };
                if (frontDoor === 'right') style = { left: roomWidth - 94 - 8, top: Math.round(roomHeight / 2 - 48) };
                // 高亮可入场门
                const highlight = entryDoor === 'front' || entryDoor === 'both';
                return (
                  <div
                    className={refBadgeClass + (highlight ? ' ring-4 ring-green-400/80 ring-offset-2 animate-pulse' : '')}
                    style={{...style, zIndex: 10, background: 'linear-gradient(90deg,#e0ffe0 0%,#fff 100%)'}}
                    onMouseDown={e => startRefDrag(e, 'frontDoor')}
                    title={highlight ? t('seat.editor.common.entryHint') : undefined}
                  >
                    <span className={refIconClass + ' text-green-700 bg-green-100'}>🚪</span>
                    <span className={refTextClass + ' font-bold'}>{t('seat.editor.common.frontDoor')}</span>
                  </div>
                );
              })()}

              {/* 后门渲染 */}
              {refVisible.backDoor && (() => {
                let style: React.CSSProperties = {};
                if (backDoor === 'top') style = { left: Math.round(roomWidth / 2 - 47), top: 8 };
                if (backDoor === 'bottom') style = { left: Math.round(roomWidth / 2 - 47), top: roomHeight - 32 };
                if (backDoor === 'left') style = { left: 8, top: Math.round(roomHeight / 2 + 48) };
                if (backDoor === 'right') style = { left: roomWidth - 94 - 8, top: Math.round(roomHeight / 2 + 48) };
                // 高亮可入场门
                const highlight = entryDoor === 'back' || entryDoor === 'both';
                return (
                  <div
                    className={refBadgeClass + (highlight ? ' ring-4 ring-green-400/80 ring-offset-2 animate-pulse' : '')}
                    style={{...style, zIndex: 10, background: 'linear-gradient(90deg,#e0ffe0 0%,#fff 100%)'}}
                    onMouseDown={e => startRefDrag(e, 'backDoor')}
                    title={highlight ? t('seat.editor.common.entryHint') : undefined}
                  >
                    <span className={refIconClass + ' text-green-700 bg-green-100'}>🚪</span>
                    <span className={refTextClass + ' font-bold'}>{t('seat.editor.common.backDoor')}</span>
                  </div>
                );
              })()}

              {refVisible.window && (() => {
                let style: React.CSSProperties = {};
                if (windowPos === 'left') style = { left: 8, top: Math.round(roomHeight / 2 - 16) };
                if (windowPos === 'right') style = { left: roomWidth - 94 - 8, top: Math.round(roomHeight / 2 - 16) };
                return (
                  <div
                    className={refBadgeClass + ' bg-blue-50/80'}
                    style={{...style, zIndex: 9}}
                    onMouseDown={e => startRefDrag(e, 'window')}
                  >
                    <span className={refIconClass + ' text-blue-700 bg-blue-100'}>🪟</span>
                    <span className={refTextClass + ' font-bold'}>{t('seat.editor.common.window')}</span>
                  </div>
                );
              })()}

              <div
                className="absolute inline-grid"
                style={{
                  left: tableGridLeft,
                  top: tableGridTop,
                  gridTemplateColumns: `repeat(${tableCols}, 1fr)`,
                  columnGap: `${tableGap}px`,
                  rowGap: `${tableGapRow}px`,
                }}
              >
                {assignment.map((people, i) => renderRoundTable(i, people))}
              </div>
              <svg width={roomWidth} height={roomHeight} className="pointer-events-none absolute inset-0 z-[2] font-sans" style={{ fontFamily: 'var(--font-family)' }}>
                {SMART_EXTRA_SEAT_SIDES.flatMap(side => extraSeatPoints[side].map((point, index) => renderExtraSeat(side, index, point)))}
              </svg>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-lg mb-2">{t('seat.editor.common.clickAutoToStart')}</p>
            <p className="text-sm">{tFormat(t('seat.editor.smart.startHint'), seatsPerTable, tableCount, tableRows, tableCols)}</p>
          </div>
        )}
      </div>

      {assignment.length > 0 && (
        <LeavePoolPanel entries={leavePool} onRestore={restoreFromLeave} onDropName={dropToLeave} />
      )}
      {assignment.length > 0 && (
        <p className="text-center text-xs text-muted-foreground mt-4">
          {t('seat.editor.smart.dragHint')}
        </p>
      )}
      <SeatCheckinDialog
        open={checkinOpen}
        onOpenChange={setCheckinOpen}
        seatData={assignment}
        seatCoverageData={combinedAssignment}
        studentNames={students.map(s => s.name)}
        seatAssignmentReady={seatAssignmentReady}
        seatAssignedCount={seatReadiness.assignedCount}

        sceneType="smartClassroom"
        sceneConfig={exportSceneConfig}
        className={recordName.trim()}
        pngFileName={recordName.trim() || t('seat.editor.scene.classroomFile')}
        onSessionCreated={({ checkinUrl }) => handleSessionCreated(checkinUrl)}
      />
    </div>
  );
}

