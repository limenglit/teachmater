import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyCardEvents, createCardEventBatcher, type BoardCardEvent } from './board-card-batch';
import type { BoardCard } from '@/components/BoardPanel';

const card = (id: string, extra: Partial<BoardCard> = {}): BoardCard => ({
  id, board_id: 'b', content: id, card_type: 'text', media_url: '', url: '', color: '#fff',
  author_nickname: 'a', is_pinned: false, is_approved: true, likes_count: 0, column_id: '',
  position_x: 0, position_y: 0, sort_order: 0, created_at: '2026-12-15T07:00:00Z', ...extra,
} as BoardCard);

describe('applyCardEvents', () => {
  it('applies inserts, updates and deletes in arrival order', () => {
    const prev = [card('1'), card('2')];
    const next = applyCardEvents(prev, [
      { type: 'insert', card: card('3') },
      { type: 'update', card: card('1', { likes_count: 5 }) },
      { type: 'delete', id: '2' },
      { type: 'insert', card: card('3', { content: 'dup' }) },
    ]);
    expect(next.map(c => c.id)).toEqual(['1', '3']);
    expect(next[0]?.likes_count).toBe(5);
    expect(next[1]?.content).toBe('3');
  });

  it('keeps the same array when nothing changes', () => {
    const prev = [card('1')];
    expect(applyCardEvents(prev, [])).toBe(prev);
    expect(applyCardEvents(prev, [
      { type: 'insert', card: card('1') },
      { type: 'update', card: card('x') },
      { type: 'delete', id: 'y' },
    ])).toBe(prev);
  });

  it('drops a card inserted and deleted in the same batch', () => {
    const prev = [card('1')];
    const next = applyCardEvents(prev, [{ type: 'insert', card: card('2') }, { type: 'delete', id: '2' }]);
    expect(next.map(c => c.id)).toEqual(['1']);
  });
});

describe('createCardEventBatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('delivers 50 submissions arriving within the window as one update', () => {
    const batches: BoardCardEvent[][] = [];
    const batcher = createCardEventBatcher(e => batches.push(e), 300);
    for (let i = 0; i < 50; i++) {
      batcher.push({ type: 'insert', card: card(`c${i}`) });
      vi.advanceTimersByTime(5);
    }
    expect(batches).toHaveLength(0);
    vi.advanceTimersByTime(400);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(50);
  });

  it('starts a new batch for events arriving after a flush', () => {
    const batches: BoardCardEvent[][] = [];
    const batcher = createCardEventBatcher(e => batches.push(e), 300);
    batcher.push({ type: 'delete', id: '1' });
    vi.advanceTimersByTime(400);
    batcher.push({ type: 'delete', id: '2' });
    vi.advanceTimersByTime(400);
    expect(batches.map(b => b.length)).toEqual([1, 1]);
  });

  it('delivers nothing after dispose', () => {
    const onFlush = vi.fn();
    const batcher = createCardEventBatcher(onFlush, 300);
    batcher.push({ type: 'delete', id: '1' });
    batcher.dispose();
    batcher.push({ type: 'delete', id: '2' });
    vi.advanceTimersByTime(1000);
    expect(onFlush).not.toHaveBeenCalled();
  });
});
