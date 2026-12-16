/**
 * Coalesces realtime board card changes so a burst of student submissions
 * becomes one list update instead of one re-render per card.
 */
import type { BoardCard } from '@/components/BoardPanel';

export type BoardCardEvent =
  | { type: 'insert'; card: BoardCard }
  | { type: 'update'; card: BoardCard }
  | { type: 'delete'; id: string };

/** Applies queued events in arrival order. Returns `prev` itself when nothing changes. */
export function applyCardEvents(prev: BoardCard[], events: BoardCardEvent[]): BoardCard[] {
  if (events.length === 0) return prev;
  const order = prev.map(c => c.id);
  const byId = new Map(prev.map(c => [c.id, c] as const));
  let changed = false;
  for (const ev of events) {
    if (ev.type === 'insert') {
      if (byId.has(ev.card.id)) continue;
      byId.set(ev.card.id, ev.card);
      order.push(ev.card.id);
      changed = true;
    } else if (ev.type === 'update') {
      if (!byId.has(ev.card.id)) continue;
      byId.set(ev.card.id, ev.card);
      changed = true;
    } else if (byId.delete(ev.id)) {
      changed = true;
    }
  }
  if (!changed) return prev;
  const next: BoardCard[] = [];
  for (const id of order) {
    const card = byId.get(id);
    if (card) next.push(card);
  }
  return next;
}

export interface CardEventBatcher {
  push: (event: BoardCardEvent) => void;
  /** Applies anything queued right now. */
  flush: () => void;
  /** Drops queued events and stops pending timers. */
  dispose: () => void;
}

/**
 * Collects events for `delayMs`, then hands them over in one call, aligned to
 * the next animation frame when the page is visible.
 */
export function createCardEventBatcher(
  onFlush: (events: BoardCardEvent[]) => void,
  delayMs = 300,
): CardEventBatcher {
  let queue: BoardCardEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame: number | undefined;
  let disposed = false;

  const flush = () => {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    if (frame !== undefined) { cancelAnimationFrame(frame); frame = undefined; }
    if (disposed || queue.length === 0) return;
    const events = queue;
    queue = [];
    onFlush(events);
  };

  const onTimer = () => {
    timer = undefined;
    // Hidden tabs never get animation frames, so apply directly there.
    const canFrame = typeof requestAnimationFrame === 'function'
      && typeof document !== 'undefined' && !document.hidden;
    if (canFrame) frame = requestAnimationFrame(() => { frame = undefined; flush(); });
    else flush();
  };

  return {
    push(event) {
      if (disposed) return;
      queue.push(event);
      if (timer === undefined && frame === undefined) timer = setTimeout(onTimer, delayMs);
    },
    flush,
    dispose() {
      disposed = true;
      queue = [];
      if (timer !== undefined) clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
      timer = undefined;
      frame = undefined;
    },
  };
}
