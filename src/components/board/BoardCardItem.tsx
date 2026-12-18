import { useState, useEffect, Suspense, useRef, memo, useContext } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Heart, Pin, Trash2, ExternalLink, MessageCircle, Send, Download, ChevronDown, ChevronUp, Maximize2, Minimize2, Globe, Copy, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import type { BoardCard } from '@/components/BoardPanel';
import { getFileCategoryFromUrl, getFileNameFromUrl, getFileExtFromUrl, getDocIcon, getCodeIcon, getCodeLanguage } from '@/lib/board-file-utils';
import { fetchCodePreviewText } from '@/lib/code-preview';
import { lazyRetry } from '@/lib/lazy-retry';
import { BoardRosterContext } from '@/components/board/BoardRosterContext';
import { isOffRosterAuthor } from '@/lib/board-roster-name';

const CodeHighlight = lazyRetry(() => import('@/components/board/CodeHighlight'));

interface Comment {
  id: string;
  card_id: string;
  content: string;
  author_nickname: string;
  created_at: string;
}

interface Props {
  card: BoardCard;
  onManage: (id: string, action: 'pin' | 'unpin' | 'delete') => void;
  onLike: (id: string) => void;
  isCreator: boolean;
  isCloud?: boolean;
}

function BoardCardItem({ card, onManage, onLike, isCreator, isCloud }: Props) {
  const { t } = useLanguage();
  const offRoster = isOffRosterAuthor(useContext(BoardRosterContext), card.author_nickname);
  const [showComments, setShowComments] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);
  const [isAudioFullscreen, setIsAudioFullscreen] = useState(false);
  const [contentExpanded, setContentExpanded] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [contentCopied, setContentCopied] = useState(false);
  const [contentCopyStatus, setContentCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const isLongContent = !!card.content && (card.content.length > 220 || card.content.split('\n').length > 6);

  const copyContent = async () => {
    if (!card.content) return;
    try {
      await navigator.clipboard.writeText(card.content);
      setContentCopied(true);
      setContentCopyStatus('success');
      toast.success(t('board.copySuccess'));
      setTimeout(() => {
        setContentCopied(false);
        setContentCopyStatus('idle');
      }, 2000);
    } catch {
      setContentCopyStatus('error');
      toast.error(t('board.copyFailed'));
      setTimeout(() => setContentCopyStatus('idle'), 2000);
    }
  };


  useEffect(() => {
    const handler = () => {
      setIsVideoFullscreen(document.fullscreenElement === videoContainerRef.current);
      setIsAudioFullscreen(document.fullscreenElement === audioContainerRef.current);
    };

    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const triggerDownload = (url: string, filename?: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || '';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadComments = async () => {
    if (!isCloud) return;
    setLoadingComments(true);
    const { data } = await supabase
      .from('board_comments')
      .select('*')
      .eq('card_id', card.id)
      .order('created_at', { ascending: true });
    if (data) setComments(data as Comment[]);
    setLoadingComments(false);
  };

  useEffect(() => {
    if (!showComments || !isCloud) return;
    loadComments();

    const channel = supabase
      .channel(`comments-${card.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'board_comments',
        filter: `card_id=eq.${card.id}`,
      }, (payload) => {
        setComments(prev => {
          if (prev.find(c => c.id === (payload.new as any).id)) return prev;
          return [...prev, payload.new as Comment];
        });
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [showComments, card.id, isCloud]);

  const submitComment = async () => {
    if (!newComment.trim() || !isCloud) return;
    const nickname = localStorage.getItem(`board-nick-${card.board_id}`) || t('board.anonymous');
    await supabase.from('board_comments').insert({
      card_id: card.id,
      content: newComment.trim(),
      author_nickname: nickname,
    });
    setNewComment('');
  };

  // Determine media type from card_type or URL
  const mediaCategory = card.media_url
    ? (card.card_type === 'video' || card.card_type === 'document' || card.card_type === 'image' || card.card_type === 'audio' || card.card_type === 'code')
      ? card.card_type as 'image' | 'video' | 'audio' | 'code' | 'document'
      : getFileCategoryFromUrl(card.media_url)
    : null;

  const [codeContent, setCodeContent] = useState<string | null>(null);
  const [codeExpanded, setCodeExpanded] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [codeCopyStatus, setCodeCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [htmlPreviewOpen, setHtmlPreviewOpen] = useState(false);
  const [htmlLinkCopied, setHtmlLinkCopied] = useState(false);
  const [htmlLinkCopyStatus, setHtmlLinkCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const htmlExt = card.media_url ? getFileExtFromUrl(card.media_url).toLowerCase() : '';
  const isHtmlPage = card.media_url && (htmlExt === 'html' || htmlExt === 'htm');

  const copyHtmlLink = async () => {
    if (!card.media_url) return;
    try {
      await navigator.clipboard.writeText(card.media_url);
      setHtmlLinkCopied(true);
      setHtmlLinkCopyStatus('success');
      toast.success(t('board.copySuccess'));
      setTimeout(() => {
        setHtmlLinkCopied(false);
        setHtmlLinkCopyStatus('idle');
      }, 2000);
    } catch {
      setHtmlLinkCopyStatus('error');
      toast.error(t('board.copyFailed'));
      setTimeout(() => setHtmlLinkCopyStatus('idle'), 2000);
    }
  };

  const loadCodeContent = async () => {
    if (!card.media_url || codeContent !== null) return;
    setCodeLoading(true);
    try {
      const text = await fetchCodePreviewText(card.media_url);
      setCodeContent(text);
    } catch {
      setCodeContent('// Failed to load file');
    }
    setCodeLoading(false);
  };

  const copyCodeContent = async () => {
    if (!card.media_url) return;
    const text = codeContent ?? (await fetchCodePreviewText(card.media_url).catch(() => ''));
    if (codeContent === null) setCodeContent(text);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCodeCopied(true);
      setCodeCopyStatus('success');
      toast.success(t('board.copySuccess'));
      setTimeout(() => {
        setCodeCopied(false);
        setCodeCopyStatus('idle');
      }, 2000);
    } catch {
      setCodeCopyStatus('error');
      toast.error(t('board.copyFailed'));
      setTimeout(() => setCodeCopyStatus('idle'), 2000);
    }
  };

  return (
    <div
      data-testid="board-card"
      data-card-id={card.id}
      data-card-pinned={card.is_pinned}
      data-card-likes={card.likes_count}
      className="rounded-xl border border-border shadow-xs p-4 transition-all hover:shadow-md group relative"
      style={{ backgroundColor: card.color || '#ffffff' }}
    >
      {card.is_pinned && (
        <div className="absolute top-2 right-2 text-primary">
          <Pin className="w-3.5 h-3.5 fill-current" />
        </div>
      )}

      {card.content && (
        <div className="mb-2">
          <div className="relative">
            <p
              className={`text-sm text-foreground whitespace-pre-wrap break-words ${
                isLongContent && !contentExpanded ? 'max-h-40 overflow-hidden' : ''
              }`}
            >
              {card.content}
            </p>
            {isLongContent && !contentExpanded && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background/90 to-transparent" />
            )}
          </div>
          {(isLongContent || card.content.length > 40) && (
            <div className="flex items-center gap-2 mt-1">
              {isLongContent && (
                <button
                  type="button"
                  data-testid="board-card-expand"
                  data-expanded={contentExpanded}
                  onClick={() => setContentExpanded(v => !v)}
                  className="text-xs text-primary hover:underline flex items-center gap-0.5"
                >
                  {contentExpanded
                    ? <><ChevronUp className="w-3 h-3" /> {t('board.collapse')}</>
                    : <><ChevronDown className="w-3 h-3" /> {t('board.expand')}</>}
                </button>
              )}
              <button
                type="button"
                data-testid="board-card-copy"
                onClick={copyContent}
                className="text-xs text-muted-foreground hover:text-primary flex items-center gap-0.5"
                title={t('board.copyContent')}
              >
                {contentCopied
                  ? <><Check className="w-3 h-3 text-emerald-600" /> {t('board.copied')}</>
                  : <><Copy className="w-3 h-3" /> {t('board.copyContent')}</>}
              </button>
              {contentCopyStatus !== 'idle' && (
                <span className={`text-xs ${contentCopyStatus === 'success' ? 'text-emerald-600' : 'text-red-500'}`}>
                  {contentCopyStatus === 'success' ? t('board.copySuccess') : t('board.copyFailed')}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {card.url && (
        <a href={card.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1 mb-2">
          <ExternalLink className="w-3 h-3" /> {card.url}
        </a>
      )}

      {/* Media rendering based on type */}
      {card.media_url && mediaCategory === 'image' && (
        // Fixed-height slot: the card keeps its size while the picture loads,
        // so arriving images never re-balance the wall columns.
        <div data-testid="board-card-image" className="relative mb-2 h-40 rounded-lg overflow-hidden bg-muted">
          <img
            ref={el => { if (el?.complete && el.naturalWidth > 0) setImageReady(true); }}
            src={card.media_url}
            alt=""
            loading="lazy"
            decoding="async"
            className={`w-full h-full object-cover cursor-zoom-in transition-opacity duration-300 ${imageReady ? 'opacity-100' : 'opacity-0'}`}
            onLoad={() => setImageReady(true)}
            onError={() => setImageReady(true)}
            onClick={() => setShowImagePreview(true)}
          />
          <button
            type="button"
            className="absolute right-2 bottom-2 p-1.5 rounded-md bg-black/50 text-white hover:bg-black/70 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              triggerDownload(card.media_url, getFileNameFromUrl(card.media_url));
            }}
            title={t('board.downloadFile')}
            aria-label={t('board.downloadFile')}
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      )}


      {/* 视频全屏容器 */}
      {card.media_url && mediaCategory === 'video' && (
        <div ref={videoContainerRef} className="relative mb-2 group/video">
          <video
            src={card.media_url}
            controls
            className={`rounded-lg w-full ${isVideoFullscreen ? 'max-h-[80vh]' : 'max-h-48'} mb-2 bg-black`}
            preload="metadata"
            style={{ background: '#000' }}
          />
          <button
            type="button"
            className="absolute top-2 right-2 p-1.5 rounded-md bg-black/50 text-white hover:bg-black/70 transition-colors z-10"
            onClick={() => {
              if (!isVideoFullscreen && videoContainerRef.current) {
                videoContainerRef.current.requestFullscreen?.();
              } else if (document.fullscreenElement) {
                document.exitFullscreen();
              }
            }}
            title={isVideoFullscreen ? t('board.exitFullscreen') : t('board.fullscreen')}
            aria-label={isVideoFullscreen ? t('board.exitFullscreen') : t('board.fullscreen')}
          >
            {isVideoFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* 音频全屏容器 */}
      {card.media_url && mediaCategory === 'audio' && (
        <div ref={audioContainerRef} className="relative mb-2 group/audio">
          <audio
            src={card.media_url}
            controls
            className={`w-full mb-2 ${isAudioFullscreen ? 'text-lg' : ''}`}
            preload="metadata"
          />
          <button
            type="button"
            className="absolute top-2 right-2 p-1.5 rounded-md bg-black/50 text-white hover:bg-black/70 transition-colors z-10"
            onClick={() => {
              if (!isAudioFullscreen && audioContainerRef.current) {
                audioContainerRef.current.requestFullscreen?.();
              } else if (document.fullscreenElement) {
                document.exitFullscreen();
              }
            }}
            title={isAudioFullscreen ? t('board.exitFullscreen') : t('board.fullscreen')}
            aria-label={isAudioFullscreen ? t('board.exitFullscreen') : t('board.fullscreen')}
          >
            {isAudioFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      )}

      {card.media_url && mediaCategory === 'document' && (
        <a
          href={card.media_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 p-3 rounded-lg bg-muted/60 border border-border/50 mb-2 hover:bg-muted transition-colors group/doc"
        >
          <span className="text-xl">{getDocIcon(getFileExtFromUrl(card.media_url))}</span>
          <span className="flex-1 text-xs text-foreground truncate">{getFileNameFromUrl(card.media_url)}</span>
          <Download className="w-3.5 h-3.5 text-muted-foreground group-hover/doc:text-primary transition-colors" />
        </a>
      )}

      {/* HTML web page rendering — treat as a hosted web page */}
      {isHtmlPage && (
        <div className="mb-2 rounded-lg border border-border/50 overflow-hidden bg-card">
          <div className="flex items-center gap-2 px-3 py-2 bg-muted/80 border-b border-border/50">
            <Globe className="w-4 h-4 text-primary shrink-0" />
            <span className="flex-1 text-xs font-medium text-foreground truncate" title={getFileNameFromUrl(card.media_url!)}>
              {getFileNameFromUrl(card.media_url!)}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono">{t('board.htmlPage')}</span>
            <button
              onClick={() => setHtmlPreviewOpen(v => !v)}
              className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
              title={htmlPreviewOpen ? t('board.collapse') : t('board.preview')}
              aria-label={htmlPreviewOpen ? t('board.collapse') : t('board.preview')}
            >
              {htmlPreviewOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
            </button>
            <button
              onClick={copyHtmlLink}
              className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
              title={htmlLinkCopied ? t('board.linkCopied') : t('board.copyLink')}
              aria-label={t('board.copyLink')}
            >
              {htmlLinkCopied
                ? <Check className="w-3.5 h-3.5 text-emerald-600" />
                : <Copy className="w-3.5 h-3.5 text-muted-foreground hover:text-primary transition-colors" />}
            </button>
            {htmlLinkCopyStatus !== 'idle' && (
              <span className={`text-xs ${htmlLinkCopyStatus === 'success' ? 'text-emerald-600' : 'text-red-500'}`}>
                {htmlLinkCopyStatus === 'success' ? t('board.copySuccess') : t('board.copyFailed')}
              </span>
            )}
            <a
              href={card.media_url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
              title={t('board.openInNewTab')}
              onClick={e => e.stopPropagation()}
            >
              <ExternalLink className="w-3.5 h-3.5 text-muted-foreground hover:text-primary transition-colors" />
            </a>
            <a
              href={card.media_url}
              download
              className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
              onClick={e => e.stopPropagation()}
              title={t('board.downloadFile')}
            >
              <Download className="w-3.5 h-3.5 text-muted-foreground hover:text-primary transition-colors" />
            </a>
          </div>
          <div className="px-3 py-1.5 text-[11px] text-muted-foreground bg-muted/40 truncate border-b border-border/50" title={card.media_url}>
            {card.media_url}
          </div>
          {htmlPreviewOpen && (
            <iframe
              src={card.media_url}
              title={getFileNameFromUrl(card.media_url!)}
              sandbox="allow-scripts allow-forms allow-popups allow-same-origin"
              className="w-full h-72 bg-white"
            />
          )}
        </div>
      )}

      {/* Code file rendering */}
      {card.media_url && !isHtmlPage && mediaCategory === 'code' && (() => {
        const ext = getFileExtFromUrl(card.media_url);
        const lang = getCodeLanguage(ext);
        const icon = getCodeIcon(ext);
        return (
          <div className="mb-2 rounded-lg border border-border/50 overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-muted/80 border-b border-border/50">
              <span className="text-base">{icon}</span>
              <span className="flex-1 text-xs font-medium text-foreground truncate">{getFileNameFromUrl(card.media_url)}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono">{lang}</span>
              <button
                onClick={() => {
                  if (!codeExpanded) loadCodeContent();
                  setCodeExpanded(!codeExpanded);
                }}
                className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
              >
                {codeExpanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
              </button>
              <button
                onClick={copyCodeContent}
                className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
                title={codeCopied ? t('board.copied') : t('board.copyContent')}
                aria-label={t('board.copyContent')}
              >
                {codeCopied
                  ? <Check className="w-3.5 h-3.5 text-emerald-600" />
                  : <Copy className="w-3.5 h-3.5 text-muted-foreground hover:text-primary transition-colors" />}
              </button>
              {codeCopyStatus !== 'idle' && (
                <span className={`text-xs ${codeCopyStatus === 'success' ? 'text-emerald-600' : 'text-red-500'}`}>
                  {codeCopyStatus === 'success' ? t('board.copySuccess') : t('board.copyFailed')}
                </span>
              )}
              <a
                href={card.media_url}
                download
                className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors"
                onClick={e => e.stopPropagation()}
              >
                <Download className="w-3.5 h-3.5 text-muted-foreground hover:text-primary transition-colors" />
              </a>
            </div>
            {codeExpanded && (
              <div className="bg-card">
                {codeLoading ? (
                  <div className="p-3 text-xs text-muted-foreground">Loading...</div>
                ) : (
                  <Suspense fallback={<div className="p-3 text-xs text-muted-foreground">Loading...</div>}>
                    <CodeHighlight code={codeContent ?? ''} ext={ext} />
                  </Suspense>
                )}
              </div>
            )}
          </div>
        );
      })()}

      <div className="flex items-center justify-between mt-2">
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">{card.author_nickname}</span>
          {offRoster && (
            <span data-testid="card-off-roster" title={t('board.offRosterTitle')} className="ml-1 px-1 py-0.5 rounded bg-muted text-[10px] text-muted-foreground whitespace-nowrap">{t('board.offRoster')}</span>
          )}
          <span className="mx-1">·</span>
          <span>{new Date(card.created_at).toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            data-testid="board-card-like"
            onClick={() => onLike(card.id)}
            className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-destructive transition-colors px-1.5 py-0.5 rounded hover:bg-destructive/5"
          >
            <Heart className="w-3 h-3" /> {card.likes_count > 0 && card.likes_count}
          </button>
          {isCloud && (
            <button
              onClick={() => setShowComments(!showComments)}
              className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-primary transition-colors px-1.5 py-0.5 rounded hover:bg-primary/5"
            >
              <MessageCircle className="w-3 h-3" />
            </button>
          )}
          {isCreator && (
            <>
              <button
                data-testid="board-card-pin"
                onClick={() => onManage(card.id, card.is_pinned ? 'unpin' : 'pin')}
                className="text-xs text-muted-foreground hover:text-primary transition-colors px-1.5 py-0.5 rounded hover:bg-primary/5 opacity-0 group-hover:opacity-100"
              >
                <Pin className="w-3 h-3" />
              </button>
              <button
                data-testid="board-card-delete"
                onClick={() => onManage(card.id, 'delete')}
                className="text-xs text-muted-foreground hover:text-destructive transition-colors px-1.5 py-0.5 rounded hover:bg-destructive/5 opacity-0 group-hover:opacity-100"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Comments section */}
      {showComments && isCloud && (
        <div className="mt-3 pt-3 border-t border-border/50 space-y-2">
          {loadingComments && <p className="text-xs text-muted-foreground">...</p>}
          {!loadingComments && comments.length === 0 && (
            <p className="text-xs text-muted-foreground">{t('board.noComments')}</p>
          )}
          {comments.map(c => (
            <div key={c.id} className="text-xs">
              <span className="font-medium text-foreground">{c.author_nickname}</span>
              <span className="text-muted-foreground mx-1">·</span>
              <span className="text-muted-foreground">{new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              <p className="text-foreground mt-0.5">{c.content}</p>
            </div>
          ))}
          <div className="flex gap-1.5">
            <Input
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              placeholder={t('board.addComment')}
              className="h-7 text-xs"
              onKeyDown={e => e.key === 'Enter' && submitComment()}
            />
            <button
              onClick={submitComment}
              disabled={!newComment.trim()}
              className="text-primary hover:text-primary/80 disabled:text-muted-foreground"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showImagePreview && card.media_url && mediaCategory === 'image' && (
        <div
          className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setShowImagePreview(false)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 p-2 rounded-md bg-black/40 text-white hover:bg-black/60 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              setShowImagePreview(false);
            }}
            aria-label="Close"
          >
            ✕
          </button>
          <button
            type="button"
            className="absolute top-4 left-4 p-2 rounded-md bg-black/40 text-white hover:bg-black/60 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              triggerDownload(card.media_url, getFileNameFromUrl(card.media_url));
            }}
            title={t('board.downloadFile')}
            aria-label={t('board.downloadFile')}
          >
            <Download className="w-4 h-4" />
          </button>
          <img
            src={card.media_url}
            alt=""
            className="max-w-[96vw] max-h-[92vh] object-contain rounded"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

// Cards are rendered in large lists; memo avoids re-rendering every card
// when a single card's like/pin state changes.
export default memo(BoardCardItem);
