import { useContext } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { tFormat } from '@/contexts/language-core';
import { isOffRosterAuthor } from '@/lib/board-roster-name';
import { BoardRosterContext } from './BoardRosterContext';

interface Props {
  author: string;
  isCreator: boolean;
}

/** 名单外作者标记；教师补录时同步当前白板及有权限的关联班级。 */
export default function BoardRosterStatus({ author, isCreator }: Props) {
  const { t } = useLanguage();
  const roster = useContext(BoardRosterContext);
  if (!isOffRosterAuthor(roster?.rosterKeys, author)) return null;

  const addToRoster = roster?.onAddToRoster;
  const adding = roster?.addingAuthor === author;

  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <span
        data-testid="card-off-roster"
        title={t('board.offRosterTitle')}
        className="px-1 py-0.5 rounded bg-muted text-[10px] text-muted-foreground whitespace-nowrap"
      >
        {t('board.offRoster')}
      </span>
      {isCreator && addToRoster && (
        <button
          type="button"
          data-testid="card-add-to-roster"
          title={tFormat(t('board.addToRosterTitle'), author)}
          aria-label={tFormat(t('board.addToRosterTitle'), author)}
          disabled={!!roster?.addingAuthor}
          onClick={event => {
            event.stopPropagation();
            void addToRoster(author);
          }}
          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[10px] text-primary hover:bg-primary/10 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          {adding ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
          {t('board.addToRoster')}
        </button>
      )}
    </span>
  );
}
