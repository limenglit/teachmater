import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, FileText, Film, Music, ImageIcon, Link2, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { boardThumbUrl, appendUniqueById } from '@/lib/board-thumb';

/**
 * Student-side "whole class" view. Nothing here is fetched until the student
 * opens it, there is no live subscription, cards arrive one page at a time and
 * images are shown as small previews only — a room full of phones must not
 * compete with the teacher's screen for bandwidth.
 */
export const CLASS_WALL_PAGE_SIZE = 24;

interface WallCard {
  id: string;
  author_nickname: string;
  content: string;
  card_type: string;
  media_url: string;
  url: string;
  color: string;
  column_id: string;
  likes_count: number;
  created_at: string;
}

interface Props {
  boardId: string;
  filterColumn: string;
  /** Bumped by the page (pull-to-refresh, own card withdrawn) to reload the first page. */
  refreshNonce: number;
}

function TypeIcon({ type }: { type: string }) {
  const cls = 'w-6 h-6 text-muted-foreground';
  if (type === 'image') return <ImageIcon className={cls} />;
  if (type === 'video') return <Film className={cls} />;
  if (type === 'audio') return <Music className={cls} />;
  if (type === 'url') return <Link2 className={cls} />;
  return <FileText className={cls} />;
}

function WallThumb({ card }: { card: WallCard }) {
  const thumb = card.card_type === 'image' ? boardThumbUrl(card.media_url) : null;
  const [failed, setFailed] = useState(false);
  if (thumb && !failed) {
    return (
      <img
        src={thumb}
        alt=""
        loading="lazy"
        decoding="async"
        width={320}
        height={240}
        onError={() => setFailed(true)}
        className="w-full aspect-[4/3] object-cover bg-muted"
      />
    );
  }
  return (
    <div className="w-full aspect-[4/3] bg-muted flex items-center justify-center">
      <TypeIcon type={card.card_type} />
    </div>
  );
}

export default function StudentClassWall({ boardId, filterColumn, refreshNonce }: Props) {
  const { t } = useLanguage();
  const [cards, setCards] = useState<WallCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [liked, setLiked] = useState<Record<string, true>>({});
  const requestRef = useRef(0);
  const inflightRef = useRef<string | null>(null);
  const lastNonceRef = useRef(refreshNonce);

  const loadPage = useCallback(async (offset: number, force = false) => {
    // An identical read already on its way is never sent twice.
    const key = `${boardId}|${filterColumn}|${offset}`;
    if (!force && inflightRef.current === key) return;
    inflightRef.current = key;
    const request = ++requestRef.current;
    setLoading(true);
    setFailed(false);
    let query = supabase
      .from('board_cards')
      .select('id, author_nickname, content, card_type, media_url, url, color, column_id, likes_count, created_at')
      .eq('board_id', boardId)
      .eq('is_approved', true);
    if (filterColumn) query = query.eq('column_id', filterColumn);
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + CLASS_WALL_PAGE_SIZE - 1);
    if (request !== requestRef.current) return;
    inflightRef.current = null;
    setLoading(false);
    if (error || !data) { setFailed(true); return; }
    const page = data as WallCard[];
    setHasMore(page.length === CLASS_WALL_PAGE_SIZE);
    setCards(prev => (offset === 0 ? page : appendUniqueById(prev, page)));
  }, [boardId, filterColumn]);

  useEffect(() => {
    const force = lastNonceRef.current !== refreshNonce;
    lastNonceRef.current = refreshNonce;
    void loadPage(0, force);
  }, [loadPage, refreshNonce]);

  const like = async (id: string) => {
    if (liked[id]) return;
    setLiked(prev => ({ ...prev, [id]: true }));
    setCards(prev => prev.map(c => (c.id === id ? { ...c, likes_count: c.likes_count + 1 } : c)));
    const token = localStorage.getItem('creator_token') || `anon-${boardId}`;
    await supabase.from('board_likes').insert({ card_id: id, liker_token: token });
  };

  return (
    <div data-testid="class-wall" className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{t('board.classWallHint')}</span>
        <button
          data-testid="class-wall-refresh"
          onClick={() => void loadPage(0, true)}
          disabled={loading}
          className="shrink-0 ml-2 h-8 px-3 inline-flex items-center gap-1 rounded-md border border-border text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('board.refreshWall')}
        </button>
      </div>

      {failed && (
        <div className="text-center text-sm text-destructive py-4">{t('board.classWallFailed')}</div>
      )}
      {!loading && !failed && cards.length === 0 && (
        <div className="text-center text-sm text-muted-foreground py-8">{t('board.mobileEmptyHint')}</div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {cards.map(card => {
          const link = card.media_url || card.url;
          return (
            <div
              key={card.id}
              data-testid="class-wall-card"
              className="rounded-xl border border-border overflow-hidden flex flex-col"
              style={{ backgroundColor: card.color && card.color !== '#ffffff' ? card.color : undefined }}
            >
              {link && (
                <a href={link} target="_blank" rel="noopener noreferrer" aria-label={t('board.viewContent')}>
                  <WallThumb card={card} />
                </a>
              )}
              <div className="p-2 flex-1 flex flex-col gap-1.5 min-w-0">
                {card.content?.trim() && (
                  <p className="text-xs text-foreground break-words line-clamp-4 whitespace-pre-wrap">{card.content}</p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate min-w-0">{card.author_nickname}</span>
                  <button
                    onClick={() => void like(card.id)}
                    className={`shrink-0 inline-flex items-center gap-1 h-7 px-1.5 rounded-md ${liked[card.id] ? 'text-destructive' : ''}`}
                    aria-label="like"
                  >
                    <Heart className={`w-3.5 h-3.5 ${liked[card.id] ? 'fill-current' : ''}`} />
                    {card.likes_count}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {loading && cards.length === 0 && (
        <div className="text-center text-sm text-muted-foreground py-8">{t('common.loading')}</div>
      )}
      {hasMore && (
        <button
          data-testid="class-wall-more"
          onClick={() => void loadPage(cards.length)}
          disabled={loading}
          className="w-full h-10 rounded-lg border border-border text-sm text-foreground disabled:opacity-50"
        >
          {loading ? t('common.loading') : t('board.loadMore')}
        </button>
      )}
    </div>
  );
}
