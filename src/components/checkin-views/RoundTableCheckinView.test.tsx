import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RoundTableCheckinView from './RoundTableCheckinView';
import { layoutSmartExtraSeats } from '@/lib/smart-extra-seats';

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => true }));
vi.mock('./usePinchZoom', () => ({ usePinchZoom: () => ({ containerRef: { current: null }, transformStyle: {}, scale: 1, resetZoom: vi.fn() }) }));
vi.mock('./useAutoCenterMySeat', () => ({ useAutoCenterMySeat: () => ({ current: null }) }));
vi.mock('@/lib/speech', () => ({ speak: vi.fn(), unlockSpeech: vi.fn() }));
vi.mock('@/contexts/language-core', () => ({
  useLanguage: () => ({ lang: 'zh', t: (key: string) => key }),
  tFormat: (text: string) => text,
}));

describe('saved independent-chair navigation', () => {
  it('points navigation to the second row and column of an aligned chair grid', () => {
    const point = layoutSmartExtraSeats('rear', 6, 1400, 1000, { frontDoor: 'right', backDoor: 'bottom', windowPos: 'left' }, undefined, { rows: 3, cols: 2 })[3]!;
    const { container } = render(<RoundTableCheckinView sceneType="smartClassroom" studentName="网格同学" seatData={[['张三']]}
      sceneConfig={{ roomWidth: 1400, roomHeight: 1000, tableCenters: [{ x: 0.5, y: 0.5 }],
        extraSeats: { rear: ['', '', '', '网格同学', '', ''] },
        extraSeatPositions: { 'extra-rear-3': { x: point.x / 1400, y: point.y / 1000 } } }} />);
    const target = screen.getByTestId('student-extra-rear-3');
    expect(target).toHaveAttribute('data-my-seat', 'true');
    expect(container.querySelector('path[stroke-dasharray]')?.getAttribute('d')).toMatch(new RegExp(`L${40 + point.x * 0.3},${40 + point.y * 0.3}$`));
  });
  it('uses saved room coordinates, even when a left chair is moved across the room', () => {
    const { container } = render(<RoundTableCheckinView
      sceneType="smartClassroom" studentName="李四" seatData={[['张三']]}
      sceneConfig={{ roomWidth: 1000, roomHeight: 800, tableCenters: [{ x: 0.5, y: 0.5 }],
        extraSeats: { left: ['李四'], right: [], rear: [] },
        extraSeatPositions: { 'extra-left-0': { x: 0.8, y: 0.4 } }, entryDoorPosition: 'right' }} />);
    const target = screen.getByTestId('student-extra-left-0');
    const chair = target.querySelector('rect')!;
    const x = Number(chair.getAttribute('x')) + Number(chair.getAttribute('width')) / 2;
    const y = Number(chair.getAttribute('y')) + Number(chair.getAttribute('height')) / 2;
    expect(x).toBe(280); // 40px margin + 0.8 * 1000 * 0.3
    expect(y).toBe(136); // 40px margin + 0.4 * 800 * 0.3
    expect(target).toHaveAttribute('data-my-seat', 'true');
    expect(container.querySelector('path[stroke-dasharray]')?.getAttribute('d')).toMatch(/L280,136$/);
  });

  it('keeps older sessions without saved positions navigable', () => {
    const { container } = render(<RoundTableCheckinView sceneType="smartClassroom" studentName="李四"
      seatData={[['张三']]} sceneConfig={{ extraSeats: { right: ['李四'] } }} />);
    expect(screen.getByTestId('student-extra-right-0')).toHaveAttribute('data-my-seat', 'true');
    expect(container.querySelector('path[stroke-dasharray]')?.getAttribute('d')).not.toContain('NaN');
  });
});

describe('mobile table readability', () => {
  const base = { roomWidth: 1020, roomHeight: 720, tableCenters: [{ x: 0.25, y: 0.3 }, { x: 0.5, y: 0.3 }], tableCols: 2 };
  it('only recenters to the closeup on an explicit recenter request', () => {
    const props = { sceneType: 'smartClassroom', studentName: '李四', seatData: [['李四']], sceneConfig: base };
    const { rerender } = render(<RoundTableCheckinView {...props} recenterSignal={0} />);
    expect(screen.getByTestId('smart-seat-map')).toHaveAttribute('viewBox', '0 0 386 296');
    rerender(<RoundTableCheckinView {...props} recenterSignal={1} />);
    expect(screen.getByTestId('smart-seat-map').getAttribute('viewBox')).not.toBe('0 0 386 296');
  });
  it('starts with the full room and proportional seats, then allows an explicit closeup', () => {
    render(<RoundTableCheckinView sceneType="smartClassroom" studentName="李四" seatData={[["张三", "李四", "王五", "赵六", "钱七", "孙八"], ["甲", "乙", "丙", "丁", "戊", "己"]]} sceneConfig={base} />);
    const firstSeat = screen.getByTestId('student-table-0-seat-0').querySelector('circle')!;
    expect(Number(firstSeat.getAttribute('cy'))).toBeCloseTo(104.8 - 52 * 0.3);
    const label = screen.getByTestId('student-table-0-seat-1').querySelector('text')!;
    expect(Number(label.getAttribute('textLength'))).toBeLessThanOrEqual(19);
    const map = screen.getByTestId('smart-seat-map');
    expect(map).toHaveAttribute('viewBox', '0 0 386 296');
    expect(screen.getByTestId('student-table-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'seat.nav.roomOverview' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'seat.nav.roomOverview' }));
    expect(map).toHaveAttribute('viewBox', '0 0 386 296');
    fireEvent.click(screen.getByRole('button', { name: 'seat.nav.seatCloseup' }));
    expect(map.getAttribute('viewBox')).not.toBe('0 0 386 296');
    expect(screen.getByTestId('my-table-detail')).toHaveTextContent('李四');
    fireEvent.click(screen.getByRole('button', { name: 'seat.nav.roomOverview' }));
    expect(map).toHaveAttribute('viewBox', '0 0 386 296');
  });
  it.each(['square', 'custom'])('keeps full names in the %s table detail and confines map text to its seat', (tableShape) => {
    render(<RoundTableCheckinView sceneType="smartClassroom" studentName="欧阳长姓名同学" seatData={[["欧阳长姓名同学", "陈同学"]]} sceneConfig={{ ...base, tableShape }} />);
    expect(screen.getByTestId('my-table-detail')).toHaveTextContent('欧阳长姓名同学');
    const group = screen.getByTestId('student-table-0-seat-0');
    const text = group.querySelector('text')!;
    const rect = group.querySelector('rect');
    const circle = group.querySelector('circle');
    const width = rect ? Number(rect.getAttribute('width')) : Number(circle!.getAttribute('r')) * 2;
    if (text.hasAttribute('textLength')) expect(Number(text.getAttribute('textLength'))).toBeLessThanOrEqual(width - 3);
  });
});
