import { useMemo } from 'react';
import { Navigation, Volume2 } from 'lucide-react';
import { useAutoCenterMySeat } from './useAutoCenterMySeat';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePinchZoom } from './usePinchZoom';
import ZoomIndicator from './ZoomIndicator';
import { useLanguage, tFormat } from '@/contexts/language-core';
import { getTableGeometry, readTableShapeConfig, REFERENCE_ROUND_ORBIT } from '@/lib/table-shape';
import { findSmartExtraSeat, normalizeSmartExtraSeats, normalizeSmartExtraSeatPositions, smartExtraSeatKey, type SmartExtraSeatSide } from '@/lib/smart-extra-seats';
import { speak, unlockSpeech } from '@/lib/speech';

interface Props {
  seatData: unknown;
  sceneConfig: Record<string, unknown>;
  studentName: string;
  sceneType: string;
  recenterSignal?: number;
  /** Friend to highlight on the map (找朋友). */
  friendName?: string;
}

type DoorSide = 'top' | 'bottom' | 'left' | 'right';
interface DoorInfo { side: DoorSide; label: string; }

const normalizeStudentName = (value: string) => value.replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();

function classifyDoorSide(door: { x: number; y: number } | null | undefined, roomW: number, roomH: number): DoorSide | null {
  if (!door) return null;
  const dLeft = door.x;
  const dRight = roomW - door.x;
  const dTop = door.y;
  const dBottom = roomH - door.y;
  const min = Math.min(dLeft, dRight, dTop, dBottom);
  if (min === dLeft) return 'left';
  if (min === dRight) return 'right';
  if (min === dTop) return 'top';
  return 'bottom';
}

export default function RoundTableCheckinView({ seatData, sceneConfig, studentName, sceneType, recenterSignal = 0, friendName }: Props) {
  const isFriendSeat = (n?: string | null) =>
    !!friendName && !!n && normalizeStudentName(n) === normalizeStudentName(friendName)
      && normalizeStudentName(n) !== normalizeStudentName(studentName);
  const { t, lang } = useLanguage();
  const tables = seatData as string[][];
  const extraSeats = useMemo(() => normalizeSmartExtraSeats(sceneConfig.extraSeats), [sceneConfig.extraSeats]);
  const savedChairPositions = useMemo(() => normalizeSmartExtraSeatPositions(sceneConfig.extraSeatPositions), [sceneConfig.extraSeatPositions]);
  const exactRoom = sceneType === 'smartClassroom' && Number(sceneConfig.roomWidth) > 0 && Number(sceneConfig.roomHeight) > 0 && Array.isArray(sceneConfig.tableCenters);
  const seatsPerTable = (sceneConfig.seatsPerTable as number) || tables[0]?.length || 6;
  const tableCols = (sceneConfig.tableCols as number) || Math.ceil(Math.sqrt(tables.length));
  const tableRows = Math.ceil(tables.length / tableCols);
  const isMobile = useIsMobile();

  const myPos = useMemo(() => {
    for (let ti = 0; ti < tables.length; ti++) {
      for (let s = 0; s < tables[ti].length; s++) {
        if (normalizeStudentName(tables[ti][s] || '') === normalizeStudentName(studentName)) return { table: ti, seat: s };
      }
    }
    return null;
  }, [tables, studentName]);
  const myExtraPos = useMemo(
    () => sceneType === 'smartClassroom' ? findSmartExtraSeat(extraSeats, studentName) : null,
    [sceneType, extraSeats, studentName],
  );

  const roomW = sceneConfig.roomWidth as number | undefined;
  const roomH = sceneConfig.roomHeight as number | undefined;
  const frontDoorRaw = sceneConfig.frontDoor as { x: number; y: number } | null | undefined;
  const backDoorRaw = sceneConfig.backDoor as { x: number; y: number } | null | undefined;

  const doors: DoorInfo[] = useMemo(() => {
    const list: DoorInfo[] = [];
    if (roomW && roomH) {
      const fs = classifyDoorSide(frontDoorRaw, roomW, roomH);
      if (fs) list.push({ side: fs, label: t('seat.nav.frontDoor') });
      const bs = classifyDoorSide(backDoorRaw, roomW, roomH);
      if (bs) list.push({ side: bs, label: t('seat.nav.backDoor') });
    }
    if (list.length === 0) {
      const pos = (sceneConfig.entryDoorPosition as DoorSide) || 'top';
      const labelMap: Record<DoorSide, string> = {
        top: t('seat.nav.frontDoor'),
        bottom: t('seat.nav.backDoor'),
        left: t('seat.nav.leftDoor'),
        right: t('seat.nav.rightDoor'),
      };
      list.push({ side: pos, label: labelMap[pos] });
    }
    return list;
  }, [roomW, roomH, frontDoorRaw, backDoorRaw, sceneConfig.entryDoorPosition, t]);

  const { containerRef: pinchRef, transformStyle, scale, resetZoom } = usePinchZoom(0.5, 4, [recenterSignal]);

  // Table geometry mirrors the teacher editor exactly (shared module), scaled
  // down for the phone viewport. Without this the mobile view always drew a
  // round table and placed names in the wrong slots for square/rect/custom.
  const { shape, options } = useMemo(
    () => readTableShapeConfig(sceneConfig, seatsPerTable),
    [sceneConfig, seatsPerTable],
  );
  const geometryScale = exactRoom ? (isMobile ? 0.3 : 0.45) : (isMobile ? 36 : 48) / REFERENCE_ROUND_ORBIT;
  const geometry = useMemo(() => {
    const geo = getTableGeometry(shape, 0, 0, options);
    return {
      positions: geo.positions.map(p => ({ x: p.x * geometryScale, y: p.y * geometryScale })),
      body: geo.body.kind === 'circle'
        ? { kind: 'circle' as const, r: geo.body.r * geometryScale }
        : {
            kind: 'rect' as const,
            x: geo.body.x * geometryScale,
            y: geo.body.y * geometryScale,
            w: geo.body.w * geometryScale,
            h: geo.body.h * geometryScale,
          },
      extentX: geo.extentX * geometryScale,
      extentY: geo.extentY * geometryScale,
      capsule: geo.seat ? { w: geo.seat.w * geometryScale, h: geo.seat.h * geometryScale } : null,
    };
  }, [shape, options, geometryScale]);

  const seatSlotCount = geometry.positions.length;
  const seatRadius = useMemo(() => {
    let minDist = Infinity;
    for (let i = 0; i < geometry.positions.length; i++) {
      for (let j = i + 1; j < geometry.positions.length; j++) {
        const d = Math.hypot(
          geometry.positions[i].x - geometry.positions[j].x,
          geometry.positions[i].y - geometry.positions[j].y,
        );
        if (d < minDist) minDist = d;
      }
    }
    if (!Number.isFinite(minDist)) minDist = 30;
    return Math.max(7, Math.min(isMobile ? 11 : 15, Math.floor(minDist / 2 - 1)));
  }, [geometry.positions, isMobile]);

  const aisleGap = isMobile ? 26 : 36;
  const cellW = geometry.extentX * 2 + seatRadius * 2 + aisleGap;
  const cellH = geometry.extentY * 2 + seatRadius * 2 + aisleGap;
  const leftWing = extraSeats.left.length > 0 ? 42 : 0;
  const rightWing = extraSeats.right.length > 0 ? 42 : 0;
  const rearWing = extraSeats.rear.length > 0 ? 50 : 0;
  const innerLeft = aisleGap + leftWing;
  const innerTop = aisleGap;
  const innerRight = innerLeft + tableCols * cellW;
  const tableGridBottom = innerTop + tableRows * cellH;
  const innerBottom = Math.max(tableGridBottom, innerTop + Math.max(extraSeats.left.length, extraSeats.right.length) * 34);

  const outsideMargin = 40;
  const svgW = exactRoom ? Number(roomW) * geometryScale + outsideMargin * 2 : innerRight + aisleGap + rightWing + outsideMargin * 2;
  const svgH = exactRoom ? Number(roomH) * geometryScale + outsideMargin * 2 : innerBottom + aisleGap + rearWing + outsideMargin * 2;

  const tableCenter = (tIdx: number) => {
    const saved = (sceneConfig.tableCenters as { x: number; y: number }[] | undefined)?.[tIdx];
    if (exactRoom && saved) return { x: outsideMargin + saved.x * Number(roomW) * geometryScale, y: outsideMargin + saved.y * Number(roomH) * geometryScale };
    const r = Math.floor(tIdx / tableCols);
    const c = tIdx % tableCols;
    return {
      x: outsideMargin + innerLeft + c * cellW + cellW / 2,
      y: outsideMargin + innerTop + r * cellH + cellH / 2,
    };
  };
  const extraCenter = (side: SmartExtraSeatSide, index: number) => {
    const saved = savedChairPositions[smartExtraSeatKey(side, index)];
    if (saved) return {
      x: outsideMargin + saved.x * (svgW - outsideMargin * 2),
      y: outsideMargin + saved.y * (svgH - outsideMargin * 2),
    };
    if (side === 'rear') {
      const gap = 32;
      return {
        x: outsideMargin + (innerLeft + innerRight) / 2 + (index - (extraSeats.rear.length - 1) / 2) * gap,
        y: outsideMargin + innerBottom + aisleGap + rearWing / 2,
      };
    }
    return {
      x: side === 'left'
        ? outsideMargin + leftWing / 2
        : outsideMargin + innerRight + aisleGap + rightWing / 2,
      y: outsideMargin + innerTop + 17 + index * 34,
    };
  };

  const seatContainerRef = useAutoCenterMySeat([studentName, myPos?.table, myPos?.seat, myExtraPos?.side, myExtraPos?.index, recenterSignal]);

  if (!myPos && !myExtraPos) return <p className="text-center text-muted-foreground">{t('seat.nav.notFound')}</p>;

  const myCenter = myExtraPos ? extraCenter(myExtraPos.side, myExtraPos.index) : tableCenter(myPos!.table);
  const myRow = myPos ? Math.floor(myPos.table / tableCols) : 0;
  const myCol = myPos ? myPos.table % tableCols : 0;

  const doorAnchor = (side: DoorSide) => {
    switch (side) {
      case 'top':    return { x: myCenter.x, y: outsideMargin - 4 };
      case 'bottom': return { x: myCenter.x, y: svgH - outsideMargin + 4 };
      case 'left':   return { x: outsideMargin - 4, y: myCenter.y };
      case 'right':  return { x: svgW - outsideMargin + 4, y: myCenter.y };
    }
  };

  let activeDoor: DoorInfo | null = null;
  {
    let min = Infinity;
    for (const d of doors) {
      const a = doorAnchor(d.side);
      const dist = Math.abs(a.x - myCenter.x) + Math.abs(a.y - myCenter.y);
      if (dist < min) { min = dist; activeDoor = d; }
    }
  }

  const buildPath = (side: DoorSide) => {
    const anchor = doorAnchor(side);
    const points: { x: number; y: number }[] = [anchor];
    if (myExtraPos) {
      if (side === 'top' || side === 'bottom') {
        const aisleY = side === 'top'
          ? outsideMargin + innerTop - aisleGap / 2
          : outsideMargin + innerBottom + aisleGap / 2;
        points.push({ x: anchor.x, y: aisleY }, { x: myCenter.x, y: aisleY }, myCenter);
      } else {
        const aisleX = side === 'left'
          ? outsideMargin - 4
          : outsideMargin + innerRight + aisleGap + rightWing + 4;
        points.push({ x: aisleX, y: anchor.y }, { x: aisleX, y: myCenter.y }, myCenter);
      }
      return points;
    }
    const aisleColX = outsideMargin + innerLeft + myCol * cellW - aisleGap / 2;
    const aisleRowY = outsideMargin + innerTop + myRow * cellH - aisleGap / 2;
    if (side === 'top' || side === 'bottom') {
      const aisleY = side === 'top'
        ? outsideMargin + innerTop - aisleGap / 2
        : outsideMargin + innerBottom + aisleGap / 2;
      points.push({ x: anchor.x, y: aisleY });
      points.push({ x: aisleColX, y: aisleY });
      points.push({ x: aisleColX, y: myCenter.y });
    } else {
      const aisleX = side === 'left'
        ? outsideMargin + innerLeft - aisleGap / 2
        : outsideMargin + innerRight + aisleGap / 2;
      points.push({ x: aisleX, y: anchor.y });
      points.push({ x: aisleX, y: aisleRowY });
      points.push({ x: myCenter.x, y: aisleRowY });
    }
    points.push(myCenter);
    return points;
  };

  const navPath = activeDoor ? buildPath(activeDoor.side) : [];
  const pathD = navPath.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');

  const sceneLabel = sceneType === 'banquet' ? t('seat.nav.banquetHall') : t('seat.nav.smartClassroom');
  const sideText: Record<DoorSide, string> = {
    top: t('seat.nav.sideTop'),
    bottom: t('seat.nav.sideBottom'),
    left: t('seat.nav.sideLeft'),
    right: t('seat.nav.sideRight'),
  };
  const extraSideText = (side: SmartExtraSeatSide) => side === 'left'
    ? t('seat.nav.extraLeft')
    : side === 'right' ? t('seat.nav.extraRight') : t('seat.nav.extraRear');
  const positionText = myExtraPos
    ? t('seat.nav.mySeat')
    : tFormat(t('seat.nav.posTableSeat'), myPos!.table + 1, myPos!.seat + 1);
  const dirHint = activeDoor
    ? myExtraPos
      ? tFormat(t('seat.nav.extraEnter'), activeDoor.label, sideText[activeDoor.side], extraSideText(myExtraPos.side), myExtraPos.index + 1)
      : tFormat(t('seat.nav.roundTableEnter'), activeDoor.label, sideText[activeDoor.side], myPos!.table + 1)
    : '';

  return (
    <>
      <p className="text-sm text-muted-foreground text-center leading-relaxed px-2">
        {tFormat(t('seat.nav.youAtPosition'), studentName)}{' '}
        <strong>{positionText}</strong>{' '}
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary align-middle"
          aria-label={t('seat.nav.speakSeat')}
          onClick={() => {
            unlockSpeech();
            speak(`${studentName}，${positionText}`, lang === 'zh' ? 'zh-CN' : lang);
          }}
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className="w-4 h-3 rounded bg-primary inline-block" /> {t('seat.nav.mySeat')}</span>
        <span className="flex items-center gap-1"><span className="w-4 h-3 rounded bg-primary/20 border border-primary/40 inline-block" /> {t('seat.nav.myTable')}</span>
        <span className="flex items-center gap-1"><span className="text-base leading-none">🚪</span> {t('seat.nav.entry')}</span>
        <span className="flex items-center gap-1"><span className="w-4 h-0.5 bg-primary/50 inline-block" style={{ borderTop: '2px dashed' }} /> {t('seat.nav.navPath')}</span>
      </div>

      <div className="text-center text-xs text-muted-foreground mb-2">
        <div className="inline-block bg-primary/10 text-primary px-4 py-1 rounded-lg text-xs font-medium border border-primary/20 mb-2">
          {sceneLabel}
        </div>
        {isMobile && (
          <p className="text-[11px] text-muted-foreground/90">{t('seat.nav.pinchHintRecenter')}</p>
        )}
        <ZoomIndicator scale={scale} onReset={resetZoom} />
      </div>

      <div className="text-center text-xs text-primary font-medium mb-2 flex items-center justify-center gap-1">
        <Navigation className="w-3 h-3" />
        <span>{dirHint}</span>
      </div>

      <div
        ref={seatContainerRef}
        className="seat-checkin-surface flex justify-center overflow-hidden pb-4"
      >
        <div ref={pinchRef} style={transformStyle} className="touch-none">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="font-sans w-full max-w-[640px]" style={{ minWidth: Math.min(svgW, 320) }}>
            <rect x={outsideMargin / 2} y={outsideMargin / 2}
              width={svgW - outsideMargin} height={svgH - outsideMargin}
              rx={12} className="fill-muted/15 stroke-border" strokeWidth={1.5} />

            {navPath.length > 1 && (
              <path d={pathD} fill="none" className="stroke-primary/60" strokeWidth={2.5}
                strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round">
                <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1.5s" repeatCount="indefinite" />
              </path>
            )}

            {doors.map((d, i) => {
              const a = doorAnchor(d.side);
              const isActive = activeDoor?.side === d.side && activeDoor?.label === d.label;
              return (
                <g key={`door-${i}`}>
                  <circle cx={a.x} cy={a.y} r={11}
                    className={isActive ? 'fill-accent stroke-primary' : 'fill-card stroke-border'}
                    strokeWidth={1.5} />
                  <text x={a.x} y={a.y + 1} textAnchor="middle" dominantBaseline="middle" className="text-[10px]">🚪</text>
                  <text x={a.x} y={a.y + 22} textAnchor="middle" dominantBaseline="middle"
                    className={`text-[8px] ${isActive ? 'fill-primary font-bold' : 'fill-muted-foreground'}`}>
                    {d.label}
                  </text>
                </g>
              );
            })}

            {navPath.slice(1, -1).map((p, i) => (
              <circle key={`tp-${i}`} cx={p.x} cy={p.y} r={2.5} className="fill-primary/40 stroke-primary/60" strokeWidth={1} />
            ))}

            {tables.map((people, ti) => {
              const center = tableCenter(ti);
              const isMyTable = myPos?.table === ti;
              const tableFill = isMyTable ? 'fill-primary/15 stroke-primary/60' : 'fill-primary/5 stroke-primary/25';
              return (
                <g key={`tbl-${ti}`} data-my-seat={isMyTable ? 'true' : undefined}>
                  {geometry.body.kind === 'circle' ? (
                    <circle cx={center.x} cy={center.y} r={geometry.body.r}
                      className={tableFill} strokeWidth={isMyTable ? 2.5 : 1.5} />
                  ) : (
                    <rect x={center.x + geometry.body.x} y={center.y + geometry.body.y}
                      width={geometry.body.w} height={geometry.body.h} rx={5} ry={5}
                      className={tableFill} strokeWidth={isMyTable ? 2.5 : 1.5} />
                  )}
                  <text x={center.x} y={center.y + 1} textAnchor="middle" dominantBaseline="middle"
                    className={`text-[10px] font-medium ${isMyTable ? 'fill-primary' : 'fill-muted-foreground'}`}>
                    {ti + 1}{t('seat.nav.tableShort')}
                  </text>
                  {Array.from({ length: Math.max(seatSlotCount, people.length) }).map((_, si) => {
                    const offset = geometry.positions[si];
                    if (!offset) return null;
                    const sx = center.x + offset.x;
                    const sy = center.y + offset.y;
                    const seatName = people[si] || '';
                    const isMine = myPos?.table === ti && myPos.seat === si;
                    const isFriend = isFriendSeat(seatName);
                    const cap = geometry.capsule;
                    const capUnits = Array.from(seatName).reduce((w, ch) => w + (/[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0);
                    const capFont = cap ? Math.max(5.5, Math.min(cap.h * 0.6, (cap.w - 3) / Math.max(1, capUnits))) : 0;
                    return (
                      <g key={si}>
{cap ? (
                        <rect x={sx - cap.w / 2} y={sy - cap.h / 2} width={cap.w} height={cap.h} rx={cap.h / 2}
                          className={isMine
                            ? 'fill-primary stroke-primary'
                            : isFriend ? 'fill-accent stroke-primary/70'
                            : isMyTable && seatName ? 'fill-card stroke-primary/40'
                            : seatName ? 'fill-card stroke-border' : 'fill-muted/30 stroke-border/30'}
                          strokeWidth={isMine ? 2.5 : isFriend ? 2 : 1.2} />
                        ) : (
                        <circle cx={sx} cy={sy} r={seatRadius}
                          className={isMine
                            ? 'fill-primary stroke-primary'
                            : isFriend ? 'fill-accent stroke-primary/70'
                            : isMyTable && seatName ? 'fill-card stroke-primary/40'
                            : seatName ? 'fill-card stroke-border' : 'fill-muted/30 stroke-border/30'}
                          strokeWidth={isMine ? 2.5 : isFriend ? 2 : 1.2} />
                        )}
                        {isMine && (
                          <circle cx={sx} cy={sy - (cap ? cap.h / 2 : seatRadius) - 4} r={3} className="fill-primary">
                            <animate attributeName="r" values="2;4;2" dur="1.2s" repeatCount="indefinite" />
                          </circle>
                        )}
                        {seatName && (
                          <text x={sx} y={sy + 1} textAnchor="middle" dominantBaseline="middle"
                            textLength={!cap && seatName.length >= 5 ? 20 : undefined}
                            lengthAdjust={!cap && seatName.length >= 5 ? 'spacingAndGlyphs' : undefined}
                            style={cap ? { fontSize: capFont } : undefined}
                            className={`${cap ? '' : seatName.length >= 5 ? 'text-[6px]' : seatName.length >= 4 ? 'text-[7px]' : 'text-[8.5px]'} pointer-events-none ${isMine ? 'fill-primary-foreground font-bold' : isFriend ? 'fill-foreground font-bold' : 'fill-foreground'}`}>
                            {seatName}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {(['left', 'right', 'rear'] as const).flatMap(side => extraSeats[side].map((seatName, index) => {
              const center = extraCenter(side, index);
              const isMine = myExtraPos?.side === side && myExtraPos.index === index;
              const isFriend = isFriendSeat(seatName);
              const width = isMobile ? 30 : 38;
              const height = isMobile ? 18 : 20;
              const units = Array.from(seatName).reduce((w, ch) => w + (/[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0);
              const fontSize = Math.max(5.5, Math.min(isMobile ? 8 : 9.5, (width - 4) / Math.max(1, units)));
              return (
                <g key={`extra-${side}-${index}`} data-my-seat={isMine ? 'true' : undefined} data-testid={`student-extra-${side}-${index}`}>
                  <path d={`M ${center.x - width / 2 + 4} ${center.y - height / 2 - 4} L ${center.x + width / 2 - 4} ${center.y - height / 2 - 4}`}
                    className="stroke-muted-foreground/60" strokeWidth={1.5} strokeLinecap="round" />
                  <rect x={center.x - width / 2} y={center.y - height / 2} width={width} height={height} rx={5}
                    className={isMine ? 'fill-primary stroke-primary' : isFriend ? 'fill-accent stroke-primary/70' : seatName ? 'fill-card stroke-border' : 'fill-muted/30 stroke-border/40'}
                    strokeWidth={isMine ? 2.5 : 1.2} />
                  <text x={center.x} y={center.y - height / 2 - 7} textAnchor="middle" className={`text-[7px] ${isMine ? 'fill-primary font-bold' : 'fill-muted-foreground'}`}>
                    {side === 'left' ? '左' : side === 'right' ? '右' : '后'}{index + 1}
                  </text>
                  {isMine && <circle cx={center.x} cy={center.y - height / 2 - 14} r={3} className="fill-primary"><animate attributeName="r" values="2;4;2" dur="1.2s" repeatCount="indefinite" /></circle>}
                  {seatName && (
                    <text x={center.x} y={center.y + 1} textAnchor="middle" dominantBaseline="middle"
                      className={`pointer-events-none ${isMine ? 'fill-primary-foreground font-bold' : 'fill-foreground'}`}
                      style={{ fontSize }}>{seatName}</text>
                  )}
                </g>
              );
            }))}
          </svg>
        </div>
      </div>

      <div className="text-center text-xs text-muted-foreground space-y-1">
        {myExtraPos ? (
          <p>{t('seat.nav.extraHint')}</p>
        ) : (
          <>
            <p>{tFormat(t('seat.nav.roundTableHint1'), myPos!.table + 1, myRow + 1, myCol + 1)}</p>
            <p>{tFormat(t('seat.nav.roundTableHint2'), myPos!.seat + 1)}</p>
          </>
        )}
      </div>
    </>
  );
}
