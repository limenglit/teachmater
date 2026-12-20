import { normalizeStudentName } from '@/lib/student-name';

/** 学生在白板上显示的姓名上限（中文姓名与常见外文姓名都够用）。 */
export const BOARD_NAME_MAX = 20;

export const cleanBoardName = (value: string) => normalizeStudentName(value).slice(0, BOARD_NAME_MAX).trim();

const nameKey = (value: string) => normalizeStudentName(value).toLowerCase();

export const rosterKeySet = (roster: readonly string[]): ReadonlySet<string> =>
  new Set(roster.map(nameKey).filter(Boolean));

/** 名单搜索：空搜索返回全部，否则按包含关系（不区分大小写）筛选。 */
export function filterRosterNames(roster: readonly string[], search: string): string[] {
  const key = nameKey(search);
  if (!key) return [...roster];
  return roster.filter(name => nameKey(name).includes(key));
}

/**
 * 搜索的姓名不在名单里时，返回可直接用来参与的姓名；
 * 没有输入或名单里已有完全一致的姓名时返回 null（应从名单中选择）。
 */
export function directJoinName(roster: readonly string[], search: string): string | null {
  const name = cleanBoardName(search);
  if (!name) return null;
  return rosterKeySet(roster).has(nameKey(name)) ? null : name;
}

/** 白板关联了名单，且该作者不在名单中。未关联名单的白板不标记任何人。 */
export function isOffRosterAuthor(rosterKeys: ReadonlySet<string> | null | undefined, author: string): boolean {
  if (!rosterKeys || rosterKeys.size === 0) return false;
  const key = nameKey(author);
  return !!key && !rosterKeys.has(key);
}

/** 追加一个名单外作者；空姓名或规范化后的同名作者保持原名单不变。 */
export function appendRosterName(roster: string[], author: string): string[] {
  const name = normalizeStudentName(author);
  if (!name || rosterKeySet(roster).has(nameKey(name))) return roster;
  return [...roster, name];
}

/** 只更新已加载且本次云端确认同步的白板；未加载名单保留待读取状态。 */
export function applyRosterAddition<T extends { id: string; student_names?: string[] | null }>(
  boards: T[],
  boardIds: readonly string[],
  author: string,
): T[] {
  const syncedIds = new Set(boardIds);
  return boards.map(board => {
    if (!syncedIds.has(board.id) || !Array.isArray(board.student_names)) return board;
    const nextNames = appendRosterName(board.student_names, author);
    return nextNames === board.student_names ? board : { ...board, student_names: nextNames };
  });
}
