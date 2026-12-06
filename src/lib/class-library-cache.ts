export interface College {
  id: string;
  name: string;
  user_id: string;
  sort_order?: number;
}

export interface ClassItem {
  id: string;
  college_id: string;
  name: string;
  user_id: string;
  sort_order?: number;
}

export interface ClassStudent {
  id: string;
  class_id: string;
  name: string;
  student_number: string;
  user_id: string;
}

export interface CachedRoster {
  students: ClassStudent[];
  loadedAt: number;
}

export interface ClassLibraryCacheEntry {
  colleges: College[];
  classes: ClassItem[];
  directoryLoadedAt: number;
  studentCounts: Record<string, number>;
  countsReady: boolean;
  countsLoadedAt: number;
  rosters: Record<string, CachedRoster>;
}

export const CLASS_LIBRARY_CACHE_TTL_MS = 60_000;

const caches = new Map<string, ClassLibraryCacheEntry>();

function emptyEntry(): ClassLibraryCacheEntry {
  return {
    colleges: [],
    classes: [],
    directoryLoadedAt: 0,
    studentCounts: {},
    countsReady: false,
    countsLoadedAt: 0,
    rosters: {},
  };
}

function updateEntry(userId: string, update: (entry: ClassLibraryCacheEntry) => ClassLibraryCacheEntry) {
  const next = update(caches.get(userId) ?? emptyEntry());
  caches.set(userId, next);
  return next;
}

export function readClassLibraryCache(userId: string) {
  return caches.get(userId);
}

export function isClassLibraryCacheFresh(loadedAt: number, now = Date.now()) {
  return loadedAt > 0 && now - loadedAt < CLASS_LIBRARY_CACHE_TTL_MS;
}

export function writeClassLibraryDirectory(userId: string, colleges: College[], classes: ClassItem[], now = Date.now()) {
  updateEntry(userId, entry => ({ ...entry, colleges, classes, directoryLoadedAt: now }));
}

export function writeClassLibraryCounts(userId: string, studentCounts: Record<string, number>, now = Date.now()) {
  updateEntry(userId, entry => ({ ...entry, studentCounts, countsReady: true, countsLoadedAt: now }));
}

export function invalidateClassLibraryCounts(userId: string) {
  updateEntry(userId, entry => ({ ...entry, countsLoadedAt: 0 }));
}

export function writeClassLibraryRoster(userId: string, classId: string, students: ClassStudent[], now = Date.now()) {
  updateEntry(userId, entry => ({
    ...entry,
    rosters: { ...entry.rosters, [classId]: { students, loadedAt: now } },
  }));
}

export function invalidateClassLibraryRoster(userId: string, classId: string) {
  const cached = caches.get(userId)?.rosters[classId];
  if (!cached) return;
  updateEntry(userId, entry => ({
    ...entry,
    rosters: { ...entry.rosters, [classId]: { ...cached, loadedAt: 0 } },
  }));
}

export function removeClassLibraryClass(userId: string, classId: string) {
  updateEntry(userId, entry => {
    const rosters = { ...entry.rosters };
    const studentCounts = { ...entry.studentCounts };
    delete rosters[classId];
    delete studentCounts[classId];
    return { ...entry, rosters, studentCounts };
  });
}

export function clearClassLibraryCache() {
  caches.clear();
}
