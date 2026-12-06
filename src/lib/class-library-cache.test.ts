import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CLASS_LIBRARY_CACHE_TTL_MS,
  clearClassLibraryCache,
  invalidateClassLibraryCounts,
  invalidateClassLibraryRoster,
  isClassLibraryCacheFresh,
  readClassLibraryCache,
  writeClassLibraryCounts,
  writeClassLibraryDirectory,
  writeClassLibraryRoster,
} from './class-library-cache';

const college = { id: 'college', name: '学校', user_id: 'teacher' };
const classItem = { id: 'a', college_id: 'college', name: '一班', user_id: 'teacher' };
const student = { id: 's1', class_id: 'a', name: '张三', student_number: '001', user_id: 'teacher' };

beforeEach(clearClassLibraryCache);
afterEach(clearClassLibraryCache);

describe('班级库内存缓存', () => {
  it('按账号隔离目录和名单，并只在一分钟内视为新鲜缓存', () => {
    writeClassLibraryDirectory('teacher', [college], [classItem], 1_000);
    writeClassLibraryRoster('teacher', 'a', [student], 1_000);

    expect(readClassLibraryCache('teacher')?.rosters['a']?.students).toEqual([student]);
    expect(readClassLibraryCache('another-teacher')).toBeUndefined();
    expect(isClassLibraryCacheFresh(1_000, 1_000 + CLASS_LIBRARY_CACHE_TTL_MS - 1)).toBe(true);
    expect(isClassLibraryCacheFresh(1_000, 1_000 + CLASS_LIBRARY_CACHE_TTL_MS)).toBe(false);
  });

  it('名单失效后保留可显示的旧数据，人数失效后不把未知当成零', () => {
    writeClassLibraryRoster('teacher', 'a', [student], 1_000);
    writeClassLibraryCounts('teacher', { a: 1 }, 1_000);

    invalidateClassLibraryRoster('teacher', 'a');
    invalidateClassLibraryCounts('teacher');

    const cached = readClassLibraryCache('teacher');
    expect(cached?.rosters['a']).toEqual({ students: [student], loadedAt: 0 });
    expect(cached?.studentCounts).toEqual({ a: 1 });
    expect(cached?.countsReady).toBe(true);
    expect(cached?.countsLoadedAt).toBe(0);
  });
});
