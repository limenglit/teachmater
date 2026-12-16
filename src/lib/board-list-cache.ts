/**
 * Whiteboard history list: light columns, a per-account local copy that is
 * shown instantly on the next visit, and helpers to merge fresh server rows.
 */
import type { Board } from '@/components/BoardPanel';

/** Everything the list needs; student_names is loaded only when a board is opened or filtered. */
export const BOARD_LIST_COLUMNS =
  'id, title, description, creator_token, view_mode, is_locked, moderation_enabled, allow_multiple_submissions, columns, background_color, banned_words, created_at, is_collaborative, user_id, class_id';

export const BOARD_LIST_PAGE_SIZE = 100;
const CACHE_PREFIX = 'tm-board-list-v1:';
const CACHE_LIMITS = [500, 200, 50];

/** A list row; student_names stays undefined until it has been loaded. */
export type BoardListRow = Omit<Board, 'student_names'> & { student_names?: string[] };

const byNewest = (a: BoardListRow, b: BoardListRow) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Newest first, one row per board; rows from `primary` win. */
export function mergeBoardLists(primary: BoardListRow[], extra: BoardListRow[]): BoardListRow[] {
  const seen = new Set<string>();
  const out: BoardListRow[] = [];
  for (const row of [...primary, ...extra]) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out.sort(byNewest);
}

/** Fresh rows replace the list but keep rosters already loaded in memory. */
export function keepLoadedNames(previous: BoardListRow[], fresh: BoardListRow[]): BoardListRow[] {
  const names = new Map<string, string[]>();
  for (const row of previous) if (row.student_names !== undefined) names.set(row.id, row.student_names);
  if (names.size === 0) return fresh;
  return fresh.map(row => {
    const known = names.get(row.id);
    return row.student_names === undefined && known !== undefined ? { ...row, student_names: known } : row;
  });
}

/** Fills in rosters fetched later without touching rows that already have one. */
export function applyBoardNames<T extends BoardListRow>(rows: T[], names: Map<string, string[]>): T[] {
  let changed = false;
  const next = rows.map(row => {
    const loaded = names.get(row.id);
    if (row.student_names !== undefined || loaded === undefined) return row;
    changed = true;
    return { ...row, student_names: loaded };
  });
  return changed ? next : rows;
}

export function readBoardListCache(owner: string): BoardListRow[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_PREFIX + owner) || 'null');
    if (!parsed || !Array.isArray(parsed.rows)) return [];
    return (parsed.rows as BoardListRow[]).filter(r => r && typeof r.id === 'string' && typeof r.title === 'string');
  } catch { return []; }
}

/** Stores the list without rosters; shrinks the copy when the device is short on space. */
export function writeBoardListCache(owner: string, rows: BoardListRow[]): boolean {
  const light = rows.map(row => {
    const { student_names: _names, ...rest } = row;
    return rest;
  });
  for (const limit of CACHE_LIMITS) {
    try {
      localStorage.setItem(CACHE_PREFIX + owner, JSON.stringify({ savedAt: Date.now(), rows: light.slice(0, limit) }));
      return true;
    } catch { /* quota: retry with fewer rows */ }
  }
  try { localStorage.removeItem(CACHE_PREFIX + owner); } catch { /* ignore */ }
  return false;
}
