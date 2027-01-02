import { SeatActionBar, SeatCapacityBanner, SeatChartExport, SeatCheckinAction, useSeatWorkflowCopy } from './SeatWorkflow';
import { concertAutoRows, concertExpansion, concertRowSeats, gridCapacity, seatHealth, shapeSeats } from '@/lib/seat-capacity';
import { useState, useRef, useEffect, useMemo, useCallback, type MouseEvent as ReactMouseEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LayoutGrid, Shuffle, Save, RotateCcw, Trash2, Pencil } from 'lucide-react';
import ExportButtons from '@/components/ExportButtons';
import SeatCheckinDialog from '@/components/SeatCheckinDialog';
import { useSeatExportQr } from './useSeatExportQr';
import { acceptStudentDragOver, readDraggedStudentName, applyStudentDropToGrid, handleStudentDragLeave, clearStudentDropHint } from '@/lib/seat-name-drop';
import ZoomControls, { useSceneZoom, useZoomGestures } from './ZoomControls';
import LeavePoolPanel from './LeavePoolPanel';
import { useGridLeavePool } from './useGridLeavePool';
import { toast } from 'sonner';
import {
  loadConcertHallSnapshot,
  saveConcertHallSnapshot,
  loadConcertHallHistory,
  saveConcertHallHistory,
  type ConcertHallHistoryItem,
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
import { evaluateSeatCheckinReadiness } from '@/lib/seat-checkin-policy';
import type { StudentGender } from '@/hooks/useStudentStore';
import { useLanguage, tFormat } from '@/contexts/LanguageContext';

interface Props {
  students: { id: string; name: string; gender?: StudentGender }[];
}

type ConcertSeatMode = 'arcBalanced' | 'groupZone' | 'verticalS' | 'horizontalS';
type GenderSeatPolicy = 'none' | 'alternate' | 'cluster' | 'alternateRows';
type GenderFirst = 'male' | 'female';
type RefKey = 'screen' | 'podium' | 'window' | 'frontDoor' | 'backDoor';
type RefPositions = Record<RefKey, { x: number; y: number }>;
type RefVisible = Record<RefKey, boolean>;

function splitIntoGroups(names: string[], count: number) {
  const groups: string[][] = Array.from({ length: count }, () => []);
  names.forEach((n, i) => groups[i % count].push(n));
  return groups;
}

function buildDefaultRefPositions(roomWidth: number, roomHeight: number): RefPositions {
  const badgeW = 94;
  const centerX = Math.round((roomWidth - badgeW) / 2);
  const rightX = Math.max(24, roomWidth - badgeW - 24);
  const midY = Math.max(20, Math.round((roomHeight - 32) / 2));
  return {
    screen: { x: centerX, y: 22 },
    podium: { x: centerX, y: 74 },
    window: { x: 24, y: midY },
    frontDoor: { x: rightX, y: 120 },
    backDoor: { x: rightX, y: Math.max(180, roomHeight - 56) },
  };
}

export default function ConcertHall({ students }: Props) {
  const { t } = useLanguage();
  const workflow = useSeatWorkflowCopy();
  const [seatsPerRow, setSeatsPerRow] = useState(12);
  const [rowCount, setRowCount] = useState(() => concertAutoRows(students.length, 12));
  const [groupCount, setGroupCount] = useState(4);
  const [mode, setMode] = useState<ConcertSeatMode>('arcBalanced');
  const [genderSeatPolicy, setGenderSeatPolicy] = useState<GenderSeatPolicy>('none');
  const [genderFirst, setGenderFirst] = useState<GenderFirst>('male');
  const [centerRowsByGender, setCenterRowsByGender] = useState(true);
  const [assignment, setAssignment] = useState<string[][]>([]);
  const [recordName, setRecordName] = useState('');
  const [historyItems, setHistoryItems] = useState<ConcertHallHistoryItem[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState('');
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [closedSeats, setClosedSeats] = useState<Set<string>>(new Set());
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const { replaceStudents } = useStudents();
  const { showAllClasses, setShowAllClasses, visibleHistoryItems } = useSeatHistoryClassFilter(historyItems, selectedHistoryId, setSelectedHistoryId);
  useSeatHistoryCloud('concert', setHistoryItems);

  const [refVisible, setRefVisible] = useState<RefVisible>({
    screen: true,
    podium: true,
    window: true,
    frontDoor: true,
    backDoor: true,
  });
  const [refLocked, setRefLocked] = useState(false);

  const printRef = useRef<HTMLDivElement>(null);
  const refDraggingRef = useRef<{ key: RefKey; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const restoredOnceRef = useRef(false);

  const seatCaps = useMemo(
    () => concertRowSeats(rowCount, seatsPerRow),
    [rowCount, seatsPerRow]
  );
  // The chart always matches the current hall; people outside it count as unseated.
  const seats = useMemo(() => shapeSeats(assignment, seatCaps), [assignment, seatCaps]);
  const updateSeats = useCallback(
    (update: (prev: string[][]) => string[][]) => setAssignment(prev => update(shapeSeats(prev, seatCaps))),
    [seatCaps]
  );

  const genderStats = useMemo(() => {
    const male = students.filter(s => (s.gender ?? 'unknown') === 'male').length;
    const female = students.filter(s => (s.gender ?? 'unknown') === 'female').length;
    const unknown = students.length - male - female;
    return { male, female, unknown };
  }, [students]);

  const genderByName = useMemo(() => {
    const map = new Map<string, StudentGender>();
    students.forEach(student => map.set(student.name, student.gender ?? 'unknown'));
    return map;
  }, [students]);

  const getSeatGender = (name: string) => genderByName.get(name) ?? 'unknown';
  const getGenderMarker = (gender: StudentGender) => {
    if (gender === 'male') return '♂️';
    if (gender === 'female') return '♀️';
    return '✨';
  };
  const getGenderBadgeFill = (gender: StudentGender) => {
    if (gender === 'male') return '#1d4ed8';
    if (gender === 'female') return '#be123c';
    return '#475569';
  };
  const seatKey = (row: number, col: number) => `${row}-${col}`;

  // 请假池：双击座位移入，双击/拖回座位恢复
  const { leavePool, moveToLeave, restore: restoreFromLeave, dropName: dropToLeave } = useGridLeavePool({
    assignment: seats,
    setAssignment: updateSeats,
    isClosed: (i, j) => closedSeats.has(seatKey(i, j)),
    labelOf: (i, j) => `${i + 1}排${j + 1}号`,
  });

  const seatR = 18;
  const stageW = 180;
  const stageH = 40;
  const stageY = 156;
  const startRadius = 118;
  const arcAngle = Math.PI * 0.94;

  const rowRadii = useMemo(() => {
    const minCenterDistance = seatR * 2 + 10;
    const minCenterDistanceSq = minCenterDistance * minCenterDistance;
    const minRowStep = seatR * 2 + 6;

    const getAngles = (seatCount: number) => {
      if (seatCount <= 1) return [Math.PI / 2];
      const startAngle = Math.PI - (Math.PI - arcAngle) / 2;
      const endAngle = (Math.PI - arcAngle) / 2;
      return Array.from({ length: seatCount }, (_, ci) => {
        const frac = ci / (seatCount - 1);
        return startAngle - frac * (startAngle - endAngle);
      });
    };

    const radii: number[] = [];
    const angleRows = seatCaps.map(cap => getAngles(cap));

    seatCaps.forEach((seatCount, ri) => {
      let radius = startRadius;

      if (seatCount > 1) {
        const theta = arcAngle / (seatCount - 1);
        const spacingRadius = minCenterDistance / (2 * Math.sin(theta / 2));
        radius = Math.max(radius, spacingRadius);
      }

      if (ri > 0) {
        const prevRadius = radii[ri - 1];
        const prevAngles = angleRows[ri - 1];
        const currAngles = angleRows[ri];
        radius = Math.max(radius, prevRadius + minRowStep);

        // Ensure the new row is far enough from the previous row at every seat angle pair.
        while (true) {
          let hasOverlap = false;

          for (const currAngle of currAngles) {
            for (const prevAngle of prevAngles) {
              const delta = currAngle - prevAngle;
              const distSq =
                prevRadius * prevRadius +
                radius * radius -
                2 * prevRadius * radius * Math.cos(delta);
              if (distSq < minCenterDistanceSq) {
                hasOverlap = true;
                break;
              }
            }
            if (hasOverlap) break;
          }

          if (!hasOverlap) break;
          radius += 1;
        }
      }

      radii.push(radius);
    });

    return radii;
  }, [arcAngle, seatCaps, seatR, startRadius]);

  const maxRadius = rowRadii[rowRadii.length - 1] || startRadius;
  const maxArcWidth = Math.max(520, maxRadius * 2 + seatR * 2);
  const roomWidth = Math.max(960, Math.round(maxArcWidth + 220));
  const lowestSeatY = stageY + 20 + maxRadius + seatR;
  const roomHeight = Math.max(700, Math.round(lowestSeatY + 100));
  const zoom = useSceneZoom({ contentWidth: roomWidth, contentHeight: roomHeight, autoFitWidth: roomWidth });
  useZoomGestures({ setScale: zoom.setScale, targetRef: zoom.containerRef });
  // Ship the real arc geometry so the student check-in view reproduces the same
  // fan angle and row radii instead of guessing with fixed constants.
  const exportSceneConfig = {
    seatsPerRow,
    rowCount,
    arcAngle,
    startRadius,
    seatRadius: seatR,
    rowRadii,
    seatCaps,
  };
  const seatReadiness = useMemo(
    () => evaluateSeatCheckinReadiness(seats),
    [seats]
  );
  const seatAssignmentReady = seatReadiness.ready;
  const { className: exportClassName, resolveQrCode, handleSessionCreated } = useSeatExportQr({
    seatData: seats,
    studentNames: students.map(s => s.name),
    seatAssignmentReady,
    sceneConfig: exportSceneConfig,
    sceneType: 'concertHall',
  });

  const cx = roomWidth / 2;
  const defaultRefPositions = useMemo(
    () => buildDefaultRefPositions(roomWidth, roomHeight),
    [roomWidth, roomHeight]
  );
  const [refPositions, setRefPositions] = useState<RefPositions>(() => buildDefaultRefPositions(960, 700));

  const refBadgeClass =
    'absolute h-8 pl-2 pr-2.5 rounded-lg border border-primary/30 bg-primary/10 text-primary shadow-xs cursor-move select-none inline-flex items-center gap-1.5';
  const refIconClass =
    'inline-flex items-center justify-center w-5 h-5 rounded-md border border-primary/30 bg-background/80 text-[11px] leading-none';
  const refTextClass = 'text-[11px] font-medium leading-none tracking-wide';

  // Only a real roster change recalculates rows; mounting must keep the restored hall.
  const rosterSizeRef = useRef(students.length);
  useEffect(() => {
    if (rosterSizeRef.current === students.length) return;
    rosterSizeRef.current = students.length;
    const nextRows = concertAutoRows(students.length, seatsPerRow, closedSeats);
    // A roster change may add rows, but never hides rows people already sit in.
    const names = new Set(students.map(s => s.name));
    const occupied = assignment.some(row => row.some(name => names.has(name)));
    setRowCount(prev => (occupied ? Math.max(prev, nextRows) : nextRows));
  }, [students.length]);

  const changeSeatsPerRow = (raw: string) => {
    const next = Math.max(6, Math.min(24, Number(raw)));
    setSeatsPerRow(next);
    setRowCount(concertAutoRows(students.length, next, closedSeats));
  };

  const capacityHealth = seatHealth(
    students.map(s => s.name),
    seats.flatMap((row, r) => row.filter((_, c) => !closedSeats.has(seatKey(r, c)))),
    gridCapacity(seatCaps, closedSeats),
  );
  const expansion = capacityHealth.shortage > 0 ? concertExpansion(rowCount, seatsPerRow, students.length, closedSeats) : null;
  const expandRoom = () => {
    if (!expansion) return;
    setSeatsPerRow(expansion.base);
    setRowCount(expansion.rows);
    toast.success(tFormat(workflow.expanded, expansion.added));
  };

  useEffect(() => {
    if (restoredOnceRef.current) return;
    const snapshot = loadConcertHallSnapshot();
    if (!snapshot) {
      restoredOnceRef.current = true;
      return;
    }

    const nextSeatsPerRow = Math.max(6, Math.min(24, snapshot.seatsPerRow));
    const nextRowCount = Math.max(2, Math.min(10, snapshot.rowCount));
    const nextCaps = Array.from({ length: nextRowCount }, (_, r) => nextSeatsPerRow + r * 2);

    setSeatsPerRow(nextSeatsPerRow);
    setRowCount(nextRowCount);
    setGroupCount(Math.max(2, Math.min(20, snapshot.groupCount)));
    setMode(snapshot.mode);
    setGenderSeatPolicy(snapshot.genderSeatPolicy ?? 'none');
    setGenderFirst(snapshot.genderFirst ?? 'male');
    setCenterRowsByGender(snapshot.centerRowsByGender ?? true);
    setAssignment(sanitizeAssignment(snapshot.assignment || [], nextCaps));
    setClosedSeats(new Set(snapshot.closedSeats || []));
    restoredOnceRef.current = true;
  }, [students]);

  useEffect(() => {
    if (!restoredOnceRef.current) return;
    saveConcertHallSnapshot(buildSnapshot());
  }, [seatsPerRow, rowCount, groupCount, mode, genderSeatPolicy, genderFirst, centerRowsByGender, assignment, closedSeats]);

  useEffect(() => {
    setRefPositions(defaultRefPositions);
  }, [defaultRefPositions]);

  useEffect(() => {
    setClosedSeats(prev => {
      const next = new Set<string>();
      prev.forEach(key => {
        const [rStr, cStr] = key.split('-');
        const r = Number(rStr);
        const c = Number(cStr);
        if (r < rowCount && c < seatCaps[r]) next.add(key);
      });
      return next;
    });
  }, [rowCount, seatCaps]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const refDrag = refDraggingRef.current;
      if (!refDrag) return;
      const dx = (e.clientX - refDrag.startX) / zoom.scaleRef.current;
      const dy = (e.clientY - refDrag.startY) / zoom.scaleRef.current;
      const key = refDrag.key;
      const nx = refDrag.origX + dx;
      const ny = refDrag.origY + dy;
      setRefPositions(prev => ({
        ...prev,
        [key]: { x: nx, y: ny },
      }));
    };

    const handleMouseUp = () => {
      refDraggingRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const toggleSeatOpen = (row: number, col: number) => {
    const key = seatKey(row, col);
    setClosedSeats(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleRefVisible = (key: RefKey) => {
    setRefVisible(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const startRefDrag = (e: ReactMouseEvent, key: RefKey) => {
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

  const seatOrder = (seatMode: ConcertSeatMode) => {
    const slots: { row: number; col: number }[] = [];

    if (seatMode === 'verticalS') {
      const maxCols = Math.max(...seatCaps);
      for (let c = 0; c < maxCols; c++) {
        for (let ri = 0; ri < rowCount; ri++) {
          const r = c % 2 === 0 ? ri : rowCount - 1 - ri;
          if (c < seatCaps[r]) slots.push({ row: r, col: c });
        }
      }
      return slots;
    }

    if (seatMode === 'horizontalS') {
      for (let r = 0; r < rowCount; r++) {
        const cap = seatCaps[r];
        for (let ci = 0; ci < cap; ci++) {
          const c = r % 2 === 0 ? ci : cap - 1 - ci;
          slots.push({ row: r, col: c });
        }
      }
      return slots;
    }

    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < seatCaps[r]; c++) slots.push({ row: r, col: c });
    }
    return slots;
  };

  const getGenderOrderedNames = () => {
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
  };

  const getCenteredCols = (availableCols: number[], count: number) => {
    if (count >= availableCols.length) return availableCols;
    const sorted = [...availableCols].sort((a, b) => a - b);
    const start = Math.floor((sorted.length - count) / 2);
    return sorted.slice(start, start + count);
  };

  const autoSeat = (shuffle = false) => {
    const rows: string[][] = seatCaps.map(cap => Array.from({ length: cap }, () => ''));

    if (!shuffle && genderSeatPolicy === 'alternateRows') {
      const maleQueue = students.filter(s => (s.gender ?? 'unknown') === 'male').map(s => s.name);
      const femaleQueue = students.filter(s => (s.gender ?? 'unknown') === 'female').map(s => s.name);
      const unknownQueue = students.filter(s => (s.gender ?? 'unknown') === 'unknown').map(s => s.name);

      const takeFromQueue = (queue: string[], count: number) => {
        if (count <= 0) return [] as string[];
        return queue.splice(0, count);
      };

      for (let r = 0; r < rowCount; r++) {
        const availableCols = Array.from({ length: seatCaps[r] }, (_, c) => c)
          .filter(c => !closedSeats.has(seatKey(r, c)));

        if (availableCols.length === 0) continue;

        const useMaleFirst = genderFirst === 'male';
        const primaryQueue = (r % 2 === 0)
          ? (useMaleFirst ? maleQueue : femaleQueue)
          : (useMaleFirst ? femaleQueue : maleQueue);
        const secondaryQueue = (r % 2 === 0)
          ? (useMaleFirst ? femaleQueue : maleQueue)
          : (useMaleFirst ? maleQueue : femaleQueue);

        const rowNames: string[] = [];
        const primarySlice = takeFromQueue(primaryQueue, availableCols.length);
        rowNames.push(...primarySlice);

        if (primarySlice.length === 0 && rowNames.length < availableCols.length) {
          rowNames.push(...takeFromQueue(secondaryQueue, availableCols.length - rowNames.length));
        }
        if (rowNames.length < availableCols.length) {
          rowNames.push(...takeFromQueue(unknownQueue, availableCols.length - rowNames.length));
        }

        const targetCols = centerRowsByGender
          ? getCenteredCols(availableCols, rowNames.length)
          : availableCols.slice(0, rowNames.length);

        rowNames.forEach((name, i) => {
          const c = targetCols[i];
          if (c !== undefined) rows[r][c] = name;
        });
      }

      // Single-gender rows can leave gaps; use them rather than leave anyone unseated.
      const leftover = [...maleQueue, ...femaleQueue, ...unknownQueue];
      for (let r = 0; r < rowCount && leftover.length > 0; r++) {
        for (let c = 0; c < seatCaps[r] && leftover.length > 0; c++) {
          if (!rows[r][c] && !closedSeats.has(seatKey(r, c))) rows[r][c] = leftover.shift() ?? '';
        }
      }

      setAssignment(rows);
      return;
    }

    const names = shuffle
      ? [...students.map(s => s.name)].sort(() => Math.random() - 0.5)
      : getGenderOrderedNames();

    if (mode === 'groupZone') {
      const groups = splitIntoGroups(names, Math.max(1, groupCount));
      const slots = seatOrder('horizontalS').filter(slot => !closedSeats.has(seatKey(slot.row, slot.col)));
      let cursor = 0;
      groups.forEach(group => {
        group.forEach(n => {
          if (cursor >= slots.length) return;
          const slot = slots[cursor++];
          rows[slot.row][slot.col] = n;
        });
      });
    } else {
      const slots = seatOrder(mode).filter(slot => !closedSeats.has(seatKey(slot.row, slot.col)));
      names.slice(0, slots.length).forEach((n, i) => {
        const slot = slots[i];
        rows[slot.row][slot.col] = n;
      });
    }

    setAssignment(rows);
  };

  const buildSnapshot = () => ({
    seatsPerRow,
    rowCount,
    groupCount,
    mode,
    genderSeatPolicy,
    genderFirst,
    centerRowsByGender,
    assignment: assignment.length > 0 ? seats : assignment,
    closedSeats: Array.from(closedSeats),
    updatedAt: new Date().toISOString(),
  });

  const sanitizeAssignment = (rawRows: string[][], nextCaps: number[], roster = students) => {
    const validNames = new Set(roster.map(s => s.name));
    return nextCaps.map((cap, r) =>
      Array.from({ length: cap }, (_, c) => {
        const name = rawRows?.[r]?.[c] || '';
        return validNames.has(name) ? name : '';
      })
    );
  };

  const saveToHistory = async () => {
    if (assignment.length === 0) {
      toast.error(t('seat.editor.common.noSeatsToSave'));
      return;
    }
    const name = recordName.trim() || defaultSeatHistoryName(t('seat.editor.scene.concert'));
    const item = saveConcertHallHistory(name, withActiveClassContext(buildSnapshot()));
    let savedItem: ConcertHallHistoryItem = item;
    const cloud = await saveCloudSeatHistory('concert', name, item.snapshot);
    if (cloud) savedItem = { id: cloud.id, name: cloud.name, createdAt: cloud.createdAt, snapshot: cloud.snapshot } as ConcertHallHistoryItem;
    const localSaved = replaceSeatHistoryLocal('concert', [savedItem, ...loadConcertHallHistory().filter(history => history.id !== item.id)]);
    const nextItems = [savedItem, ...historyItems].slice(0, 50);
    setHistoryItems(nextItems);
    setSelectedHistoryId(savedItem.id);
    setRecordName(name);
    saveConcertHallSnapshot(item.snapshot);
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
    const nextSeatsPerRow = Math.max(6, Math.min(24, snapshot.seatsPerRow));
    const nextRowCount = Math.max(2, Math.min(10, snapshot.rowCount));
    const nextCaps = Array.from({ length: nextRowCount }, (_, r) => nextSeatsPerRow + r * 2);

    setSeatsPerRow(nextSeatsPerRow);
    setRowCount(nextRowCount);
    setGroupCount(Math.max(2, Math.min(20, snapshot.groupCount)));
    setMode(snapshot.mode);
    setGenderSeatPolicy(snapshot.genderSeatPolicy ?? 'none');
    setGenderFirst(snapshot.genderFirst ?? 'male');
    setCenterRowsByGender(snapshot.centerRowsByGender ?? true);

    const nextAssignment = sanitizeAssignment(snapshot.assignment || [], nextCaps, restoredStudents);
    setAssignment(nextAssignment);
    setClosedSeats(new Set(snapshot.closedSeats || []));
    setRecordName(item.name);
    saveConcertHallSnapshot({
      ...snapshot,
      seatsPerRow: nextSeatsPerRow,
      rowCount: nextRowCount,
      assignment: nextAssignment,
    });
    toast.success(t('seat.editor.common.restoredHistory'));
  };

  const nameTextLength = Math.max(28, seatR * 1.95);
  const totalCapacity = rowCount * (seatsPerRow + rowCount - 1);

  return (
    <div onPointerUp={() => { setDragFrom(null); setDropTarget(null); }} onPointerCancel={() => { setDragFrom(null); setDropTarget(null); }} onMouseLeave={() => { setDragFrom(null); setDropTarget(null); }}>
      <SeatCapacityBanner
        health={capacityHealth}
        {...(expansion ? { onExpand: expandRoom, expandLabel: tFormat(workflow.expandBy, expansion.added) } : {})}
        {...(capacityHealth.shortage && !expansion ? { hint: workflow.limit } : {})}
      />
      <SeatParametersPanel sceneLabel={t('seat.editor.scene.concert')}>
      <div className="flex flex-wrap items-start gap-2 sm:items-center sm:gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.concert.seatsPerRowBase')}
          <Input type="number" min={6} max={24} value={seatsPerRow}
            onChange={e => changeSeatsPerRow(e.target.value)} className="w-16 h-8 text-center" />
        </label>
        <div className="inline-flex items-center gap-2 text-sm text-muted-foreground px-2.5 h-8 rounded-md border border-border bg-muted/40">
          {t('seat.editor.concert.autoRows')}
          <span className="text-foreground font-medium">{rowCount}</span>
        </div>
        <div className="inline-flex items-center gap-2 text-xs text-muted-foreground px-2.5 h-8 rounded-md border border-border bg-muted/40">
          {tFormat(t('seat.editor.concert.capacityHint'), totalCapacity)}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.common.mode')}
          <select
            value={mode}
            onChange={e => setMode(e.target.value as ConcertSeatMode)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="arcBalanced">{t('seat.editor.concert.modeArcBalanced')}</option>
            <option value="groupZone">{t('seat.editor.concert.modeGroupZone')}</option>
            <option value="verticalS">{t('seat.editor.concert.modeVerticalS')}</option>
            <option value="horizontalS">{t('seat.editor.concert.modeHorizontalS')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t('seat.editor.concert.genderSeating')}
          <select
            value={genderSeatPolicy}
            onChange={e => setGenderSeatPolicy(e.target.value as GenderSeatPolicy)}
            className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
          >
            <option value="none">{t('seat.editor.concert.genderNone')}</option>
            <option value="alternate">{t('seat.editor.concert.genderAlternate')}</option>
            <option value="cluster">{t('seat.editor.concert.genderCluster')}</option>
            <option value="alternateRows">{t('seat.editor.concert.genderAlternateRows')}</option>
          </select>
        </label>
        {genderSeatPolicy !== 'none' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {t('seat.editor.concert.startGender')}
            <select
              value={genderFirst}
              onChange={e => setGenderFirst(e.target.value as GenderFirst)}
              className="h-8 px-2 rounded-md border border-input bg-background text-foreground text-sm"
            >
              <option value="male">{t('seat.editor.concert.maleFirst')}</option>
              <option value="female">{t('seat.editor.concert.femaleFirst')}</option>
            </select>
          </label>
        )}
        {genderSeatPolicy === 'alternateRows' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={centerRowsByGender}
              onChange={e => setCenterRowsByGender(e.target.checked)}
              className="accent-primary"
            />
            {t('seat.editor.concert.autoCenter')}
          </label>
        )}
        {genderSeatPolicy !== 'none' && (
          <div className="inline-flex items-center gap-2 text-xs text-muted-foreground px-2.5 h-8 rounded-md border border-border bg-muted/40">
            {tFormat(t('seat.editor.concert.genderStats'), genderStats.male, genderStats.female, genderStats.unknown)}
          </div>
        )}
        {mode === 'groupZone' && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {t('seat.editor.common.groupCount')}
            <Input type="number" min={2} max={20} value={groupCount}
              onChange={e => setGroupCount(Math.max(2, Math.min(20, Number(e.target.value))))} className="w-16 h-8 text-center" />
          </label>
        )}
        <Button variant="outline" onClick={() => setRefPositions(defaultRefPositions)}>
          {t('seat.editor.common.resetReferences')}
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.screen} onChange={() => toggleRefVisible('screen')} className="accent-primary" /> {t('seat.editor.common.screen')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.podium} onChange={() => toggleRefVisible('podium')} className="accent-primary" /> {t('seat.editor.common.podium')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.window} onChange={() => toggleRefVisible('window')} className="accent-primary" /> {t('seat.editor.common.window')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.frontDoor} onChange={() => toggleRefVisible('frontDoor')} className="accent-primary" /> {t('seat.editor.common.frontDoor')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refVisible.backDoor} onChange={() => toggleRefVisible('backDoor')} className="accent-primary" /> {t('seat.editor.common.backDoor')}
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={refLocked} onChange={e => setRefLocked(e.target.checked)} className="accent-primary" /> {t('seat.editor.common.lockReferences')}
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
              setAssignment(seatCaps.map(cap => Array.from({ length: cap }, () => '')));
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
              renameSeatHistoryLocal('concert', id, next);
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
              deleteSeatHistoryLocal('concert', id);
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
            filename={recordName.trim() || t('seat.editor.scene.concertFile')}
            resolveQrCode={resolveQrCode}
            titleValue={recordName}
            onTitleChange={setRecordName}
            hideTitleInput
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
              <div className="mx-auto" style={{ width: roomWidth * zoom.scale, height: roomHeight * zoom.scale }}>
                <div className="relative rounded-xl border border-border bg-card/40" style={{ width: roomWidth, height: roomHeight, transform: `scale(${zoom.scale})`, transformOrigin: 'top left' }}>
              {refVisible.screen && (
                <div className={refBadgeClass} style={{ left: refPositions.screen.x, top: refPositions.screen.y }} onMouseDown={e => startRefDrag(e, 'screen')}>
                  <span className={refIconClass}>🖥️</span>
                  <span className={refTextClass}>{t('seat.editor.common.screen')}</span>
                </div>
              )}
              {/* podium hidden by default; user can enable manually */}
              {refVisible.podium && (
                <div className={refBadgeClass} style={{ left: refPositions.podium.x, top: refPositions.podium.y }} onMouseDown={e => startRefDrag(e, 'podium')}>
                  <span className={refIconClass}>🎤</span>
                  <span className={refTextClass}>{t('seat.editor.common.podium')}</span>
                </div>
              )}
              {refVisible.window && (
                <div className={refBadgeClass} style={{ left: refPositions.window.x, top: refPositions.window.y }} onMouseDown={e => startRefDrag(e, 'window')}>
                  <span className={refIconClass}>🪟</span>
                  <span className={refTextClass}>{t('seat.editor.common.window')}</span>
                </div>
              )}
              {refVisible.frontDoor && (
                <div className={refBadgeClass} style={{ left: refPositions.frontDoor.x, top: refPositions.frontDoor.y }} onMouseDown={e => startRefDrag(e, 'frontDoor')}>
                  <span className={refIconClass}>🚪</span>
                  <span className={refTextClass}>{t('seat.editor.common.frontDoor')}</span>
                </div>
              )}
              {refVisible.backDoor && (
                <div className={refBadgeClass} style={{ left: refPositions.backDoor.x, top: refPositions.backDoor.y }} onMouseDown={e => startRefDrag(e, 'backDoor')}>
                  <span className={refIconClass}>🚪</span>
                  <span className={refTextClass}>{t('seat.editor.common.backDoor')}</span>
                </div>
              )}

              <svg width={roomWidth} height={roomHeight} viewBox={`0 0 ${roomWidth} ${roomHeight}`} className="font-sans" style={{ fontFamily: 'var(--font-family)' }}>
                <rect x={cx - stageW / 2} y={stageY - stageH / 2} width={stageW} height={stageH} rx={10}
                  className="fill-primary/15 stroke-primary/30" strokeWidth={2} />
                <text x={cx} y={stageY} textAnchor="middle" dominantBaseline="middle" className="fill-primary text-sm font-medium">
                  {t('seat.editor.concert.stageEmoji')}
                </text>

                {seats.map((row, ri) => {
                  const r = rowRadii[ri] || startRadius;
                  const seatCount = row.length;
                  const totalAngle = arcAngle;
                  const startAngle = Math.PI - (Math.PI - totalAngle) / 2;
                  const endAngle = (Math.PI - totalAngle) / 2;

                  return row.map((name, ci) => {
                    const frac = seatCount <= 1 ? 0.5 : ci / (seatCount - 1);
                    const angle = startAngle - frac * (startAngle - endAngle);
                    const sx = cx + r * Math.cos(angle);
                    const sy = stageY + 22 + r * Math.sin(angle);

                    const slot = seatKey(ri, ci);
                    const isClosed = closedSeats.has(slot);
                    const isDragging = dragFrom === slot;
                    const isOver = dropTarget === slot;
                    const seatGender = name ? getSeatGender(name) : 'unknown';
                    const seatMarker = getGenderMarker(seatGender);
                    const seatMarkerFill = getGenderBadgeFill(seatGender);

                    return (
                      <g
                        key={`${ri}-${ci}`}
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
                          updateSeats(prev => applyStudentDropToGrid(prev, dropped, ri, ci));
                        }}
                        onPointerDown={name && !isClosed ? (e) => {
                          e.stopPropagation();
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
                            const next = prev.map(rw => [...rw]);
                            const [fr, fc] = from.split('-').map(Number);
                            const [tr, tc] = to.split('-').map(Number);
                            const temp = next[fr][fc];
                            next[fr][fc] = next[tr][tc];
                            next[tr][tc] = temp;
                            return next;
                          });
                          setDragFrom(null);
                          setDropTarget(null);
                        }}
                        onClick={() => { if (!name) toggleSeatOpen(ri, ci); }}
                        onDoubleClick={(e) => { e.stopPropagation(); if (name) moveToLeave(ri, ci, name); }}
                      >
                        <circle cx={sx} cy={sy} r={seatR}
                          className={
                            isClosed ? 'fill-muted stroke-destructive/60' :
                            isDragging ? 'fill-primary/20 stroke-primary' :
                            isOver ? 'fill-accent stroke-primary' :
                            'fill-card stroke-border'
                          }
                          strokeWidth={isOver ? 2.5 : 1.5}
                        />
                        {name && <title>{`${name} ${seatMarker}`}</title>}
                        {isClosed && (
                          <text x={sx} y={sy + 1} textAnchor="middle" dominantBaseline="middle" className="fill-destructive text-xs">
                            {t('seat.editor.common.off')}
                          </text>
                        )}
                        {name && !isDragging && (
                          <text
                            x={sx}
                            y={sy + 1}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize={name.length >= 6 ? '8px' : name.length >= 4 ? '10px' : '12px'}
                            textLength={name.length > 4 ? seatR * 2.2 : undefined}
                            lengthAdjust={name.length > 4 ? 'spacingAndGlyphs' : undefined}
                            className="fill-foreground"
                          >
                            {name.length > 8 ? name.slice(0, 7) + '…' : name}
                          </text>
                        )}
                        {name && !isDragging && (
                          <g>
                            <circle cx={sx + seatR - 6} cy={sy - seatR + 6} r={6.5} fill={seatMarkerFill} opacity={0.95} />
                            <text
                              x={sx + seatR - 6}
                              y={sy - seatR + 6.5}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              fontSize="7px"
                              fill="#ffffff"
                            >
                              {seatMarker}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  });
                })}
              </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {(seatAssignmentReady || leavePool.length > 0) && (
        <LeavePoolPanel entries={leavePool} onRestore={restoreFromLeave} onDropName={dropToLeave} />
      )}
      <p className="text-center text-xs text-muted-foreground mt-4">
        {t('seat.editor.concert.dragHint')}
      </p>
      <SeatCheckinDialog
        open={checkinOpen}
        onOpenChange={setCheckinOpen}
        seatData={seats}
        studentNames={students.map(s => s.name)}
        seatAssignmentReady={seatAssignmentReady}
        seatAssignedCount={seatReadiness.assignedCount}
        sceneType="concertHall"
        sceneConfig={exportSceneConfig}
        className={recordName.trim()}
        pngFileName={recordName.trim() || t('seat.editor.scene.concertFile')}
        onSessionCreated={({ checkinUrl }) => handleSessionCreated(checkinUrl)}
      />
    </div>
  );
}
