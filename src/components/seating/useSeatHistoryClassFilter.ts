import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ACTIVE_CLASS_CHANGED_EVENT,
  getActiveClassContext,
  type ActiveClassContext,
} from '@/lib/class-context';
import { filterHistoryByClass } from '@/lib/seat-history-class';
import type { SeatHistoryRecord } from '@/lib/seat-history-merge';

/** Per-page class filtering with an explicit escape hatch for other classes. */
export function useSeatHistoryClassFilter<T extends SeatHistoryRecord>(
  historyItems: T[],
  selectedHistoryId: string,
  setSelectedHistoryId: Dispatch<SetStateAction<string>>,
) {
  const [activeClass, setActiveClass] = useState<ActiveClassContext>(() => getActiveClassContext());
  const [showAllClasses, setShowAllClasses] = useState(false);

  useEffect(() => {
    const sync = () => setActiveClass(getActiveClassContext());
    window.addEventListener(ACTIVE_CLASS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(ACTIVE_CLASS_CHANGED_EVENT, sync);
  }, []);

  const visibleHistoryItems = useMemo(
    () => showAllClasses ? historyItems : filterHistoryByClass(historyItems, activeClass),
    [historyItems, activeClass, showAllClasses],
  );

  useEffect(() => {
    if (selectedHistoryId && !visibleHistoryItems.some(item => item.id === selectedHistoryId)) {
      setSelectedHistoryId('');
    }
  }, [visibleHistoryItems, selectedHistoryId, setSelectedHistoryId]);

  return { activeClass, showAllClasses, setShowAllClasses, visibleHistoryItems };
}
