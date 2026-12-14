// Cloud sync for all seven seat-history scenes — only for logged-in users.
// Local storage remains an offline cache; this module merges and backfills it.
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { mergeSeatHistory, seatHistoryContentKey, type SeatHistoryRecord } from '@/lib/seat-history-merge';
import {
  loadSeatHistoryByScene,
  replaceSeatHistoryLocal,
  type SmartClassroomHistoryItem,
  type BanquetHallHistoryItem,
  type ConferenceRoomHistoryItem,
  type ClassroomHistoryItem,
  type ComputerLabHistoryItem,
  type ConcertHallHistoryItem,
} from '@/lib/teamwork-local';

export type SeatSceneType =
  | 'classroom'
  | 'smart_classroom'
  | 'banquet'
  | 'conference'
  | 'computer_lab'
  | 'concert'
  | 'custom_layout';

export interface CloudSeatHistoryRow<S = unknown> {
  id: string;
  name: string;
  createdAt: string;
  snapshot: S;
}

async function getUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/**
 * The row-level security check runs against the JWT actually sent with the
 * request, not the cached user object. When the access token has expired the
 * insert is rejected with "new row violates row-level security policy".
 * Refresh once and hand back the fresh user id.
 */
async function refreshUserId(): Promise<string | null> {
  const { data } = await supabase.auth.refreshSession();
  return data.session?.user?.id ?? null;
}

function isRlsError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42501' || /row-level security/i.test(error.message ?? '');
}

export async function fetchCloudSeatHistory<S = unknown>(
  scene: SeatSceneType
): Promise<CloudSeatHistoryRow<S>[] | null> {
  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from('seat_history')
    .select('id, name, snapshot, created_at')
    .eq('user_id', userId)
    .eq('scene_type', scene)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    console.error('[seat-history] fetch error', error);
    return null;
  }
  return (data ?? []).map(r => ({
    id: r.id,
    name: r.name,
    createdAt: r.created_at,
    snapshot: r.snapshot as S,
  }));
}

export async function saveCloudSeatHistory<S = unknown>(
  scene: SeatSceneType,
  name: string,
  snapshot: S
): Promise<CloudSeatHistoryRow<S> | null> {
  const userId = await getUserId();
  if (!userId) return null;
  const insert = (uid: string) =>
    supabase
      .from('seat_history')
      .insert({ user_id: uid, scene_type: scene, name, snapshot: snapshot as any })
      .select('id, name, snapshot, created_at')
      .single();

  let { data, error } = await insert(userId);
  if (error && isRlsError(error)) {
    const freshId = await refreshUserId();
    if (freshId) ({ data, error } = await insert(freshId));
  }
  if (error || !data) {
    console.error('[seat-history] save error', error);
    return null;
  }
  return {
    id: data.id,
    name: data.name,
    createdAt: data.created_at,
    snapshot: data.snapshot as S,
  };
}

export async function deleteCloudSeatHistory(id: string): Promise<boolean> {
  const userId = await getUserId();
  if (!userId) return false;
  const { error } = await supabase
    .from('seat_history')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    console.error('[seat-history] delete error', error);
    return false;
  }
  return true;
}

export async function renameCloudSeatHistory(id: string, name: string): Promise<boolean> {
  const userId = await getUserId();
  if (!userId) return false;
  const { error } = await supabase
    .from('seat_history')
    .update({ name })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    console.error('[seat-history] rename error', error);
    return false;
  }
  return true;
}

export function loadLocalSeatHistory(scene: SeatSceneType): SeatHistoryRecord[] {
  return loadSeatHistoryByScene(scene);
}

export function notifySeatHistorySaved(cloudSaved: boolean, cloudMessage: string, localSaved = true) {
  if (cloudSaved) {
    toast.success(cloudMessage);
  } else if (localSaved) {
    toast.warning('仅保存在本机，未同步到云端。登录后重新打开此页面会自动补传。');
  } else {
    toast.error('云端和本机均未保存成功，请释放浏览器存储空间后重试。');
  }
}

/**
 * Incremental sync on every scene visit and sign-in. Unlike the old one-time
 * migration flag, later offline/local saves are also backfilled. Content keys
 * make retries safe even if a previous insert succeeded but its response was lost.
 */
const syncJobs = new Map<SeatSceneType, Promise<SeatHistoryRecord[]>>();

async function performLocalSeatHistorySync(scene: SeatSceneType): Promise<SeatHistoryRecord[]> {
  const local = loadLocalSeatHistory(scene);
  const cloud = await fetchCloudSeatHistory(scene);
  if (!cloud) return local;

  const uploaded: SeatHistoryRecord[] = [];
  const cloudContentKeys = new Set(cloud.map(seatHistoryContentKey));
  // Oldest first preserves the original chronology when new cloud ids are assigned.
  for (const item of [...local].reverse()) {
    if (cloudContentKeys.has(seatHistoryContentKey(item))) continue;
    const saved = await saveCloudSeatHistory(scene, item.name, item.snapshot);
    if (saved) {
      uploaded.push(saved);
      cloudContentKeys.add(seatHistoryContentKey(saved));
    }
  }

  const merged = mergeSeatHistory(local, [...cloud, ...uploaded]);
  replaceSeatHistoryLocal(scene, merged);
  return merged;
}

export function syncLocalSeatHistoryToCloud(scene: SeatSceneType): Promise<SeatHistoryRecord[]> {
  const running = syncJobs.get(scene);
  if (running) return running;
  const job = performLocalSeatHistorySync(scene).finally(() => syncJobs.delete(scene));
  syncJobs.set(scene, job);
  return job;
}

// Convenience: typed wrappers per scene
export const fetchClassroomHistoryCloud = () =>
  fetchCloudSeatHistory<ClassroomHistoryItem['snapshot']>('classroom');
export const fetchSmartClassroomHistoryCloud = () =>
  fetchCloudSeatHistory<SmartClassroomHistoryItem['snapshot']>('smart_classroom');
export const fetchBanquetHistoryCloud = () =>
  fetchCloudSeatHistory<BanquetHallHistoryItem['snapshot']>('banquet');
export const fetchConferenceHistoryCloud = () =>
  fetchCloudSeatHistory<ConferenceRoomHistoryItem['snapshot']>('conference');
export const fetchComputerLabHistoryCloud = () =>
  fetchCloudSeatHistory<ComputerLabHistoryItem['snapshot']>('computer_lab');
export const fetchConcertHistoryCloud = () =>
  fetchCloudSeatHistory<ConcertHallHistoryItem['snapshot']>('concert');
