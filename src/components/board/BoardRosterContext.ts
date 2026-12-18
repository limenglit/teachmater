import { createContext } from 'react';

/** 教师端当前白板关联名单的姓名键集合；null 表示不标记名单外作者（如公开展示页）。 */
export const BoardRosterContext = createContext<ReadonlySet<string> | null>(null);
