import { createContext } from 'react';

export interface BoardRosterContextValue {
  rosterKeys: ReadonlySet<string>;
  /** 教师将名单外作者补入当前白板；公开作品墙不提供此操作。 */
  onAddToRoster?: (author: string) => Promise<void>;
  /** 正在保存的作者原始姓名；保存期间锁定所有补录按钮。 */
  addingAuthor?: string | null;
}

/** 教师端当前白板名单与补录操作；null 表示不标记名单外作者（如公开展示页）。 */
export const BoardRosterContext = createContext<BoardRosterContextValue | null>(null);
