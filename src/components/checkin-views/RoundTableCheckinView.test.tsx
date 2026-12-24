import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RoundTableCheckinView from './RoundTableCheckinView';

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => true }));
vi.mock('./usePinchZoom', () => ({ usePinchZoom: () => ({ containerRef: { current: null }, transformStyle: {}, scale: 1, resetZoom: vi.fn() }) }));
vi.mock('./useAutoCenterMySeat', () => ({ useAutoCenterMySeat: () => ({ current: null }) }));
vi.mock('@/lib/speech', () => ({ speak: vi.fn(), unlockSpeech: vi.fn() }));
vi.mock('@/contexts/language-core', () => ({
  useLanguage: () => ({ lang: 'zh', t: (key: string) => key }),
  tFormat: (text: string) => text,
}));

describe('saved independent-chair navigation', () => {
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