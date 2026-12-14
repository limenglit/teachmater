import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  loadLocalSeatHistory,
  syncLocalSeatHistoryToCloud,
  type SeatSceneType,
} from '@/lib/seat-history-cloud';
import { mergeSeatHistory, type SeatHistoryRecord } from '@/lib/seat-history-merge';

/** Load local history immediately, then merge cloud rows and backfill local-only rows. */
export function useSeatHistoryCloud<T extends SeatHistoryRecord>(
  scene: SeatSceneType,
  setHistoryItems: Dispatch<SetStateAction<T[]>>,
) {
  useEffect(() => {
    let active = true;
    setHistoryItems(loadLocalSeatHistory(scene) as T[]);

    const sync = async () => {
      const items = await syncLocalSeatHistoryToCloud(scene);
      if (active) setHistoryItems(current => mergeSeatHistory(current, items as T[]));
    };
    void sync();

    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_IN') void sync();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [scene, setHistoryItems]);
}
