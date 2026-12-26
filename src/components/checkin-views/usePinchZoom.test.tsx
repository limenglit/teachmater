import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePinchZoom } from './usePinchZoom';

function Surface() {
  const { containerRef, transformStyle, scale, resetZoom } = usePinchZoom();
  return <><div ref={containerRef} data-testid="zoom-surface" style={transformStyle} /><output>{scale}</output><button onClick={resetZoom}>复位</button></>;
}

describe('manual map zoom', () => {
  it('zooms gradually at the cursor and resets the whole map', async () => {
    render(<Surface />);
    const surface = screen.getByTestId('zoom-surface');
    fireEvent.wheel(surface, { deltaY: -100, clientX: 80, clientY: 40 });
    const next = Math.exp(0.15);
    await waitFor(() => expect(Number(screen.getByRole('status').textContent)).toBeCloseTo(next));
    expect(surface.style.transform).toBe(`translate(${80 - 80 * next}px, ${40 - 40 * next}px) scale(${next})`);
    fireEvent.click(screen.getByRole('button', { name: '复位' }));
    expect(surface.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('clamps trackpad pinch zoom and prevents browser page zoom', async () => {
    render(<Surface />);
    const surface = screen.getByTestId('zoom-surface');
    const event = new WheelEvent('wheel', { deltaY: -10000, ctrlKey: true, cancelable: true, bubbles: true });
    fireEvent(surface, event);
    expect(event.defaultPrevented).toBe(true);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('4'));
  });
});