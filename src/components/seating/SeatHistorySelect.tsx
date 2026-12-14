import { historyClassLabel } from '@/lib/seat-history-class';
import type { SeatHistoryRecord } from '@/lib/seat-history-merge';

interface Props<T extends SeatHistoryRecord> {
  items: T[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  showAllClasses: boolean;
  onShowAllClasses: (show: boolean) => void;
  className?: string;
}

/** Shared history picker: class badge plus an explicit all-classes toggle. */
export default function SeatHistorySelect<T extends SeatHistoryRecord>({
  items,
  value,
  onChange,
  placeholder,
  showAllClasses,
  onShowAllClasses,
  className = 'h-8 min-w-0 flex-1 sm:max-w-72 px-2 rounded-md border border-input bg-background text-foreground text-sm',
}: Props<T>) {
  return (
    <>
      <select
        aria-label="排座历史记录"
        value={value}
        onChange={event => onChange(event.target.value)}
        className={className}
      >
        <option value="">{placeholder}</option>
        {items.map(item => {
          const classLabel = historyClassLabel(item.snapshot);
          return (
            <option key={item.id} value={item.id}>
              {item.name}{classLabel ? ` · ${classLabel}` : ''}（{new Date(item.createdAt).toLocaleString()}）
            </option>
          );
        })}
      </select>
      <label className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
        <input
          type="checkbox"
          aria-label="显示全部班级历史"
          checked={showAllClasses}
          onChange={event => onShowAllClasses(event.target.checked)}
          className="accent-primary"
        />
        全部班级
      </label>
    </>
  );
}
