import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useStudents } from '@/contexts/StudentContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { Plus, Trash2, Settings, Lock, Unlock, Eye, QrCode, Download, Play, ArrowLeft, LayoutGrid, Clock, PenBox, Cloud as CloudIcon, FileText, Users, Clapperboard, Archive, Loader2, Palette, ExternalLink, Pencil, Check, X, Filter } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import BoardWallView from './board/BoardWallView';
import BoardTimelineView from './board/BoardTimelineView';
import BoardCanvasView from './board/BoardCanvasView';
import BoardStoryboardView from './board/BoardStoryboardView';
import BoardPPTMode from './board/BoardPPTMode';
import BoardCardForm from './board/BoardCardForm';
import { BoardRosterContext } from './board/BoardRosterContext';
import BoardRosterStatus from './board/BoardRosterStatus';
import { appendRosterName, applyRosterAddition, rosterKeySet } from '@/lib/board-roster-name';
import { invalidateClassLibraryCounts, invalidateClassLibraryRoster } from '@/lib/class-library-cache';
import { notifyClassLibraryChanged } from '@/lib/class-library-events';
import BoardWordCloud from './board/BoardWordCloud';
import BoardReport from './board/BoardReport';
import CollaborativeCanvas from './board/CollaborativeCanvas';
import { tFormat } from '@/contexts/LanguageContext';
import { downloadQrFromContainer } from '@/lib/qr-download';
import QRActionPanel from '@/components/qr/QRActionPanel';
import { loadLastGroups } from '@/lib/teamwork-local';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchClassLibrary, fetchClassDirectory, fetchClassRosterNames } from '@/lib/class-library-fetch';
import { BOARD_LIST_COLUMNS, BOARD_LIST_PAGE_SIZE, applyBoardNames, keepLoadedNames, mergeBoardLists, readBoardListCache, writeBoardListCache, type BoardListRow } from '@/lib/board-list-cache';
import { filterHistorySessions, type HistoryFilterClass } from '@/lib/seat-checkin-history-filter';
import AdminPagination, { paginate, totalPages } from '@/components/admin/AdminPagination';
import { applyCardAction, likeCardLocal, sortCards } from '@/lib/board-utils';
import { applyCardEvents, createCardEventBatcher } from '@/lib/board-card-batch';
import { getLikerToken, markLiked } from '@/lib/board-like';
import { getShareOrigin } from '@/lib/share-origin';
import { syncGuestContent } from '@/lib/guest-content-sync';
import { filterByActiveClass, tagWithActiveClass, useActiveClassId } from '@/lib/class-space';

const buildGroupPanelNames = (count: number) =>
  Array.from({ length: count }, (_, i) => `第${i + 1}组`);

export interface Board {
  id: string;
  title: string;
  description: string;
  creator_token: string;
  view_mode: string;
  is_locked: boolean;
  moderation_enabled: boolean;
  allow_multiple_submissions?: boolean;
  columns: string[];
  background_color: string;
  banned_words: string;
  created_at: string;
  student_names: string[];
  is_collaborative?: boolean;
  class_id?: string | null;
  user_id?: string | null;
}

export interface BoardCard {
  id: string;
  board_id: string;
  content: string;
  card_type: string;
  media_url: string;
  url: string;
  color: string;
  author_nickname: string;
  is_pinned: boolean;
  is_approved: boolean;
  likes_count: number;
  column_id: string;
  position_x: number;
  position_y: number;
  sort_order: number;
  created_at: string;
}

const BOARD_COLORS = ['#ffffff', '#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3', '#f3e8ff', '#fed7aa'];
const STORAGE_KEY = 'board-creator-tokens';

const DEFAULT_STORYBOARD = ['开场', '冲突', '转折', '结尾'];

function getCreatorTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch { return {}; }
}

function saveCreatorToken(boardId: string, token: string) {
  const tokens = getCreatorTokens();
  tokens[boardId] = token;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
}

function getCreatorToken(boardId: string): string | null {
  return getCreatorTokens()[boardId] || null;
}

// Local board storage for guests
const LOCAL_BOARDS_KEY = 'local-boards';
const LOCAL_CARDS_KEY = 'local-board-cards';

function getLocalBoards(): Board[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_BOARDS_KEY) || '[]'); } catch { return []; }
}
function saveLocalBoards(boards: Board[]) {
  localStorage.setItem(LOCAL_BOARDS_KEY, JSON.stringify(boards));
}
function getLocalCards(boardId: string): BoardCard[] {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_CARDS_KEY) || '{}');
    return all[boardId] || [];
  } catch { return []; }
}
function saveLocalCards(boardId: string, cards: BoardCard[]) {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_CARDS_KEY) || '{}');
    all[boardId] = cards;
    localStorage.setItem(LOCAL_CARDS_KEY, JSON.stringify(all));
  } catch {}
}

export default function BoardPanel() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const { students: sidebarStudents } = useStudents();
  const isCloud = true; // All users use cloud for collaboration features

  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoard, setActiveBoard] = useState<Board | null>(null);
  const [cards, setCards] = useState<BoardCard[]>([]);
  // Keeps stable callbacks (manageCard / likeCard) pointed at the current board
  // without re-creating them on every render.
  const activeBoardRef = useRef<Board | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPPT, setShowPPT] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [showWordCloud, setShowWordCloud] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRoster, setShowRoster] = useState(false);
  const [addingRosterAuthor, setAddingRosterAuthor] = useState<string | null>(null);
  const addingRosterAuthorRef = useRef<string | null>(null);
  const qrPreviewRef = useRef<HTMLDivElement>(null);
  const [newTitle, setNewTitle] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [newCollaborative, setNewCollaborative] = useState(false);
  const [storyCount, setStoryCount] = useState(4);
  const [storyThemes, setStoryThemes] = useState('');
  const [latestGroupCount, setLatestGroupCount] = useState<number>(() => loadLastGroups().length);
  const [classesForSelect, setClassesForSelect] = useState<{id: string; name: string; collegeName: string; students: string[]}[]>([]);
  // 白板历史按班级过滤
  const [filterColleges, setFilterColleges] = useState<Array<{ id: string; name: string }>>([]);
  const [filterClasses, setFilterClasses] = useState<HistoryFilterClass[]>([]);
  const [filterCollegeId, setFilterCollegeId] = useState<string>('all');
  const [boardPage, setBoardPage] = useState(1);
  const [boardPageSize, setBoardPageSize] = useState(10);
  const [filterClassId, setFilterClassId] = useState<string>('all');
  // The class filter loads nothing until the teacher opens it.
  const [filterOpen, setFilterOpen] = useState(false);
  const [directoryState, setDirectoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [filterNamesLoading, setFilterNamesLoading] = useState(false);
  const rosterLoadedIds = useRef(new Set<string>());
  const filterClassesRef = useRef<HistoryFilterClass[]>([]);
  filterClassesRef.current = filterClasses;
  const boardNamesLoaded = useRef(false);
  const boardLoadSeq = useRef(0);
  const boardsLoadedFor = useRef<string | null>(null);
  const cacheOwner = user?.id ?? 'guest';

  const activeClassId = useActiveClassId();
  useEffect(() => { activeBoardRef.current = activeBoard; }, [activeBoard]);

  // Load boards
  useEffect(() => {
    if (isCloud) {
      loadCloudBoards();
    } else {
      setBoards(getLocalBoards());
    }
  }, [isCloud, activeClassId, user?.id]);

  // Keep the local copy in step with creates, renames and deletes.
  useEffect(() => {
    if (isCloud && boardsLoadedFor.current === cacheOwner) writeBoardListCache(cacheOwner, boards);
  }, [boards, cacheOwner, isCloud]);

  useEffect(() => {
    if (!activeBoard) return;
    setStoryThemes((activeBoard.columns || []).join('\n'));
    setStoryCount(Math.max(2, (activeBoard.columns || []).length || 4));
  }, [activeBoard?.id, activeBoard?.columns]);

  // Keep latest group count fresh so the resync UI reflects the newest grouping.
  useEffect(() => {
    const refresh = () => setLatestGroupCount(loadLastGroups().length);
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes('group') || e.key.includes('team')) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 3000);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, []);

  const loadCloudBoards = async () => {
    const seq = ++boardLoadSeq.current;
    const owner = cacheOwner;
    boardsLoadedFor.current = null;
    boardNamesLoaded.current = false;
    // Show the last known list at once, then refresh it in the background.
    const cached = readBoardListCache(owner);
    setBoards(cached as Board[]);
    setLoading(cached.length === 0);
    try {
      let allBoards: BoardListRow[] = [];
      if (user) {
        // Binding guest-made content to the account must not hold up the list;
        // those boards still appear through the creator-token lookup below.
        void syncGuestContent(user.id).catch(() => {});
        for (let from = 0; ;) {
          const { data, error } = await (supabase.from('boards').select(BOARD_LIST_COLUMNS) as any)
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, from + BOARD_LIST_PAGE_SIZE - 1);
          if (error) throw error;
          if (seq !== boardLoadSeq.current) return;
          const page = (data || []) as BoardListRow[];
          allBoards = allBoards.concat(page);
          // Without a local copy, the first page is shown as soon as it arrives.
          if (cached.length === 0 && page.length > 0) {
            const partial = allBoards;
            setBoards(prev => keepLoadedNames(prev, partial) as Board[]);
            setLoading(false);
          }
          if (page.length === 0) break;
          from += page.length;
          if (page.length < BOARD_LIST_PAGE_SIZE) break;
        }
      }

      // Boards known only by a creator token on this device (guest / older boards).
      const known = new Set(allBoards.map(b => b.id));
      const tokenValues = Object.entries(getCreatorTokens()).filter(([id]) => !known.has(id)).map(([, token]) => token);
      if (tokenValues.length > 0) {
        const { data } = await (supabase as any).rpc('get_boards_by_tokens', { p_tokens: tokenValues }).select(BOARD_LIST_COLUMNS);
        if (seq !== boardLoadSeq.current) return;
        if (data) allBoards = mergeBoardLists(allBoards, data as BoardListRow[]);
      }

      allBoards = await filterByActiveClass('board', allBoards as any[]) as any[];
      if (seq !== boardLoadSeq.current) return;
      boardsLoadedFor.current = owner;
      setBoards(prev => keepLoadedNames(prev, allBoards) as Board[]);
    } catch {
      // Keep whatever is on screen (the local copy) when the refresh fails.
    } finally {
      if (seq === boardLoadSeq.current) setLoading(false);
    }
  };

  const createBoard = async () => {
    const title = newTitle.trim() || t('board.title');
    if (isCloud) {
      // Atomic server-side create: works signed-in or as guest, and returns
      // the full row (incl. creator_token) without needing SELECT rights.
      const { data, error } = await (supabase as any).rpc('create_board', {
        p_title: title,
        p_is_collaborative: newCollaborative,
      });
      if (error) { toast({ title: error.message, variant: 'destructive' }); return; }
      const board = data as any as Board;
      saveCreatorToken(board.id, board.creator_token);
      await tagWithActiveClass('board', board.id);
      setBoards(prev => [board, ...prev]);
      setNewTitle('');
      setNewCollaborative(false);
    } else {
      const board: Board = {
        id: crypto.randomUUID(),
        title,
        description: '',
        creator_token: crypto.randomUUID(),
        view_mode: 'wall',
        is_locked: false,
        moderation_enabled: false,
        allow_multiple_submissions: false,
        columns: ['待办', '进行中', '已完成'],
        background_color: '#ffffff',
        banned_words: '',
        created_at: new Date().toISOString(),
        student_names: [],
        is_collaborative: false,
      };
      const updated = [board, ...boards];
      saveLocalBoards(updated);
      setBoards(updated);
      setNewTitle('');
    }
  };

  const loadBoardNames = async (board: Board) => {
    try {
      const token = getCreatorToken(board.id) || board.creator_token;
      const { data } = token
        ? await (supabase as any).rpc('get_boards_by_tokens', { p_tokens: [token] }).select('id, student_names')
        : await (supabase.from('boards').select('id, student_names') as any).eq('id', board.id);
      const row = ((data || []) as any[]).find(r => r.id === board.id);
      if (!row) return;
      const names = new Map<string, string[]>([[board.id, (row.student_names || []) as string[]]]);
      setActiveBoard(prev => (prev ? applyBoardNames([prev], names)[0] ?? prev : prev));
      setBoards(prev => applyBoardNames(prev, names));
    } catch { /* roster stays unknown; saving settings leaves it untouched */ }
  };

  const openBoard = async (board: Board) => {
    // Ensure creator token is saved locally for boards owned by current user
    if (user && (board as any).user_id === user.id && !getCreatorToken(board.id)) {
      saveCreatorToken(board.id, board.creator_token);
    }
    setActiveBoard(board);
    // List rows carry no roster; fetch this board's while the cards load.
    if (isCloud && board.student_names === undefined) void loadBoardNames(board);
    if (isCloud) {
      const { data } = await supabase.from('board_cards').select('id, board_id, author_nickname, content, card_type, media_url, url, color, column_id, position_x, position_y, sort_order, is_pinned, is_approved, likes_count, created_at').eq('board_id', board.id).order('sort_order', { ascending: true });
      setCards((data as any[] || []) as BoardCard[]);
    } else {
      setCards(getLocalCards(board.id));
    }
  };

  const deleteBoard = async (board: Board) => {
    if (!confirm(t('board.deleteConfirm'))) return;
    if (isCloud) {
      const token = getCreatorToken(board.id);
      if (token) {
        await supabase.rpc('delete_board', { p_board_id: board.id, p_token: token });
      }
    }
    const updated = boards.filter(b => b.id !== board.id);
    if (!isCloud) saveLocalBoards(updated);
    setBoards(updated);
    if (activeBoard?.id === board.id) setActiveBoard(null);
  };

  const updateBoardSetting = async (key: string, value: any) => {
    if (!activeBoard) return;
    const updated = { ...activeBoard, [key]: value };
    setActiveBoard(updated);
    setBoards(prev => prev.map(b => b.id === updated.id ? updated : b));
    if (isCloud) {
      const token = getCreatorToken(activeBoard.id);
      if (token) {
        await supabase.rpc('update_board', {
          p_board_id: activeBoard.id,
          p_token: token,
          [`p_${key}`]: value,
          // Omitted while the roster is still unknown, so the saved one is kept.
          p_student_names: updated.student_names,
        } as any);
      }
    } else {
      saveLocalBoards(boards.map(b => b.id === updated.id ? updated : b));
    }
  };

  const updateBoardSettings = useCallback(async (patch: Partial<Board>): Promise<boolean> => {
    if (!activeBoard) return false;

    const previousBoard = activeBoard;
    const updated = { ...activeBoard, ...patch };
    setActiveBoard(updated);
    setBoards(prev => prev.map(b => b.id === updated.id ? updated : b));

    if (isCloud) {
      const token = getCreatorToken(activeBoard.id);
      if (!token) {
        // 没有创建者凭证时无法写库：回滚乐观更新，避免"看似生效实则没保存"
        setActiveBoard(previousBoard);
        setBoards(prev => prev.map(b => b.id === previousBoard.id ? previousBoard : b));
        toast({ title: t('board.settingsSaveFailed'), variant: 'destructive' });
        return false;
      }

      const { error } = await supabase.rpc('update_board', {
        p_board_id: activeBoard.id,
        p_token: token,
        p_title: patch.title,
        p_description: patch.description,
        p_view_mode: patch.view_mode,
        p_is_locked: patch.is_locked,
        p_moderation_enabled: patch.moderation_enabled,
        p_columns: patch.columns,
        p_background_color: patch.background_color,
        p_banned_words: patch.banned_words,
        p_allow_multiple_submissions: patch.allow_multiple_submissions,
        p_student_names: patch.student_names ?? activeBoard.student_names,
      } as any);

      if (error) {
        setActiveBoard(previousBoard);
        setBoards(prev => prev.map(b => b.id === previousBoard.id ? previousBoard : b));
        toast({ title: error.message, variant: 'destructive' });
        return false;
      }
      return true;
    }

    saveLocalBoards(boards.map(b => b.id === updated.id ? updated : b));
    return true;
  }, [activeBoard, boards, isCloud, t]);

  const switchViewMode = async (mode: string) => {
    if (!activeBoard) return;
    const patch: Partial<Board> = { view_mode: mode };
    if (mode === 'storyboard' && (!activeBoard.columns || activeBoard.columns.length < 2)) {
      const lastGroups = loadLastGroups();
      if (lastGroups.length >= 2) {
        patch.columns = buildGroupPanelNames(lastGroups.length);
      } else {
        patch.columns = DEFAULT_STORYBOARD;
      }
    }
    await updateBoardSettings(patch);
  };

  const syncStoryboardFromGroups = async (options?: { persist?: boolean; silent?: boolean }) => {
    const persist = options?.persist ?? false;
    const lastGroups = loadLastGroups();
    setLatestGroupCount(lastGroups.length);
    if (lastGroups.length < 2) {
      if (!options?.silent) {
        toast({ title: '暂无可同步的分组，请先在"分组"里生成分组', variant: 'destructive' });
      }
      return;
    }
    const count = Math.max(2, Math.min(12, lastGroups.length));
    const names = buildGroupPanelNames(count);
    setStoryCount(count);
    setStoryThemes(names.join('\n'));
    if (persist && activeBoard) {
      await updateBoardSetting('columns', names);
      if (!options?.silent) toast({ title: `已按最新分组重新同步：${count} 个"第X组"面板` });
    } else if (!options?.silent) {
      toast({ title: `已同步 ${count} 个分组，点击"确认"保存` });
    }
  };

  const saveStoryboardLayout = async () => {
    if (!activeBoard) return;
    const targetCount = Math.max(2, Math.min(12, storyCount));
    const rawThemes = storyThemes.split('\n').map(s => s.trim()).filter(Boolean);
    const normalized = Array.from({ length: targetCount }, (_, idx) => rawThemes[idx] || `${t('board.storyPanel')} ${idx + 1}`);
    await updateBoardSetting('columns', normalized);
    setShowSettings(false);
  };

  const addCard = async (card: Partial<BoardCard>) => {
    if (!activeBoard) return;
    // Check banned words
    if (activeBoard.banned_words) {
      const words = activeBoard.banned_words.split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
      const content = (card.content || '').toLowerCase();
      if (words.some(w => content.includes(w))) {
        card.is_approved = false;
        toast({ title: t('board.blockedWord') });
      }
    }
    if (activeBoard.moderation_enabled) {
      card.is_approved = false;
    }

    if (isCloud) {
      const { data, error } = await supabase.from('board_cards').insert({
        board_id: activeBoard.id,
        content: card.content || '',
        card_type: card.card_type || 'text',
        media_url: card.media_url || '',
        url: card.url || '',
        color: card.color || '#ffffff',
        author_nickname: card.author_nickname || t('board.anonymous'),
        is_approved: card.is_approved !== false,
        column_id: card.column_id || '',
        position_x: card.position_x ?? Math.random() * 600,
        position_y: card.position_y ?? Math.random() * 400,
        sort_order: cards.length,
      }).select('id, board_id, author_nickname, content, card_type, media_url, url, color, column_id, position_x, position_y, sort_order, is_pinned, is_approved, likes_count, created_at').single();
      if (data) setCards(prev => [...prev, data as any as BoardCard]);
    } else {
      const newCard: BoardCard = {
        id: crypto.randomUUID(),
        board_id: activeBoard.id,
        content: card.content || '',
        card_type: card.card_type || 'text',
        media_url: card.media_url || '',
        url: card.url || '',
        color: card.color || '#ffffff',
        author_nickname: card.author_nickname || t('board.anonymous'),
        is_pinned: false,
        is_approved: card.is_approved !== false,
        likes_count: 0,
        column_id: card.column_id || '',
        position_x: card.position_x ?? Math.random() * 600,
        position_y: card.position_y ?? Math.random() * 400,
        sort_order: cards.length,
        created_at: new Date().toISOString(),
      };
      const updated = [...cards, newCard];
      setCards(updated);
      saveLocalCards(activeBoard.id, updated);
    }
  };

  const manageCard = useCallback(async (cardId: string, action: 'approve' | 'reject' | 'pin' | 'unpin' | 'delete') => {
    const board = activeBoardRef.current;
    if (!board) return;
    if (isCloud) {
      const token = getCreatorToken(board.id);
      if (token) {
        await supabase.rpc('manage_board_card', {
          p_board_id: board.id,
          p_token: token,
          p_card_id: cardId,
          p_action: action,
        });
      }
    }
    setCards(prev => {
      const updated = applyCardAction(prev, cardId, action);
      if (!isCloud) saveLocalCards(board.id, updated);
      return updated;
    });
  }, [isCloud]);

  const likeCard = useCallback(async (cardId: string) => {
    // Idempotent: one liker token can only add one like per card.
    const likerToken = getLikerToken();
    if (!markLiked(cardId)) return;
    if (isCloud) {
      const { error } = await supabase.from('board_likes').insert({ card_id: cardId, liker_token: likerToken });
      if (error) return;
    }
    setCards(prev => {
      const updated = likeCardLocal(prev, cardId);
      const board = activeBoardRef.current;
      if (!isCloud && board) saveLocalCards(board.id, updated);
      return updated;
    });
  }, [isCloud]);

  const exportCSV = async () => {
    const approvedCards = cards.filter(c => c.is_approved);
    // Fetch comments for all approved cards
    const cardIds = approvedCards.map(c => c.id);
    let commentsMap: Record<string, string[]> = {};
    if (cardIds.length > 0) {
      const { data: comments } = await supabase
        .from('board_comments')
        .select('card_id, content, author_nickname')
        .in('card_id', cardIds)
        .order('created_at', { ascending: true });
      if (comments) {
        for (const cm of comments) {
          if (!commentsMap[cm.card_id]) commentsMap[cm.card_id] = [];
          commentsMap[cm.card_id].push(`${cm.author_nickname}: ${cm.content}`);
        }
      }
    }
    const BOM = '\uFEFF';
    const header = '作者,内容,类型,链接,颜色,置顶,点赞数,评论,创建时间\n';
    const rows = approvedCards.map(c => {
      const cmts = (commentsMap[c.id] || []).join(' | ').replace(/"/g, '""');
      return `"${c.author_nickname}","${c.content.replace(/"/g, '""')}","${c.card_type}","${c.url || c.media_url}","${c.color}",${c.is_pinned},${c.likes_count},"${cmts}","${new Date(c.created_at).toLocaleString()}"`;
    }).join('\n');
    const blob = new Blob([BOM + header + rows], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `board-${activeBoard?.title || 'export'}.csv`;
    a.click();
  };

  const [archiving, setArchiving] = useState(false);

  const archiveZip = async () => {
    const approvedCards = cards.filter(c => c.is_approved);
    const fileCards = approvedCards.filter(c => c.media_url || (c.url && c.card_type !== 'text'));
    if (fileCards.length === 0) {
      toast({ title: t('board.archiveEmpty'), variant: 'destructive' });
      return;
    }
    setArchiving(true);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();

      // Fetch comments for summary
      const cardIds = approvedCards.map(c => c.id);
      let commentsMap: Record<string, string[]> = {};
      if (cardIds.length > 0) {
        const { data: comments } = await supabase
          .from('board_comments')
          .select('card_id, content, author_nickname')
          .in('card_id', cardIds)
          .order('created_at', { ascending: true });
        if (comments) {
          for (const cm of comments) {
            if (!commentsMap[cm.card_id]) commentsMap[cm.card_id] = [];
            commentsMap[cm.card_id].push(`${cm.author_nickname}: ${cm.content}`);
          }
        }
      }
      // Add CSV summary
      const BOM = '\uFEFF';
      const csvHeader = '作者,内容,类型,链接,点赞数,评论,创建时间\n';
      const csvRows = approvedCards.map(c => {
        const cmts = (commentsMap[c.id] || []).join(' | ').replace(/"/g, '""');
        return `"${c.author_nickname}","${c.content.replace(/"/g, '""')}","${c.card_type}","${c.url || c.media_url}",${c.likes_count},"${cmts}","${new Date(c.created_at).toLocaleString()}"`;
      }).join('\n');
      zip.file('summary.csv', BOM + csvHeader + csvRows);

      // Download and add files
      let idx = 0;
      for (const card of fileCards) {
        const fileUrl = card.media_url || card.url;
        if (!fileUrl) continue;
        try {
          const resp = await fetch(fileUrl);
          if (!resp.ok) continue;
          const blob = await resp.blob();
          const ext = fileUrl.split('.').pop()?.split('?')[0] || 'bin';
          const safeName = (card.author_nickname || 'anon').replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, '_');
          zip.file(`files/${safeName}_${++idx}.${ext}`, blob);
        } catch { /* skip failed downloads */ }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = `board-${activeBoard?.title || 'archive'}.zip`;
      a.click();
      toast({ title: t('board.archiveDone') });
    } catch (err) {
      toast({ title: String(err), variant: 'destructive' });
    } finally {
      setArchiving(false);
    }
  };

  // Realtime subscription for cloud boards
  useEffect(() => {
    if (!isCloud || !activeBoard) return;
    const boardId = activeBoard.id;
    let disposed = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let reconnectTimer: number | undefined;
    let retry = 0;
    let busy = false;
    // A burst of submissions becomes one list update instead of one per card.
    const batcher = createCardEventBatcher(events => {
      if (!disposed) setCards(prev => applyCardEvents(prev, events));
    });

    const poll = async () => {
      if (busy || document.hidden || disposed) return;
      busy = true;
      try {
        const { data, error } = await supabase.from('board_cards').select('id, board_id, author_nickname, content, card_type, media_url, url, color, column_id, position_x, position_y, sort_order, is_pinned, is_approved, likes_count, created_at').eq('board_id', boardId).order('sort_order', { ascending: true });
        if (!error && data && !disposed) {
          setCards(prev => {
            const next = data as any[] as BoardCard[];
            if (prev.length === next.length && prev.every((c, i) => c.id === next[i].id && c.likes_count === next[i].likes_count && c.is_pinned === next[i].is_pinned && c.is_approved === next[i].is_approved && c.column_id === next[i].column_id && c.content === next[i].content)) return prev;
            return next;
          });
        }
      } finally { busy = false; }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) return;
      // Exponential backoff with jitter, capped at 15s.
      const delay = Math.min(15000, 1000 * 2 ** retry) + Math.random() * 500;
      retry += 1;
      reconnectTimer = window.setTimeout(() => { reconnectTimer = undefined; connect(); }, delay);
    };

    const connect = () => {
      if (disposed) return;
      if (channel) { void supabase.removeChannel(channel); channel = null; }
      const ch = supabase
        .channel(`board-cards-${boardId}-${Date.now()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'board_cards', filter: `board_id=eq.${boardId}` }, (payload) => {
          batcher.push({ type: 'insert', card: payload.new as any as BoardCard });
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'board_cards', filter: `board_id=eq.${boardId}` }, (payload) => {
          batcher.push({ type: 'update', card: payload.new as any as BoardCard });
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'board_cards', filter: `board_id=eq.${boardId}` }, (payload) => {
          batcher.push({ type: 'delete', id: (payload.old as any).id });
        })
        .subscribe((status) => {
          if (disposed || ch !== channel) return;
          if (status === 'SUBSCRIBED') {
            // Catch up on anything missed while disconnected.
            if (retry > 0) void poll();
            retry = 0;
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            scheduleReconnect();
          }
        });
      channel = ch;
    };

    connect();

    // Polling safety net in case the socket silently stalls.
    const timer = window.setInterval(poll, 4000);
    const wake = () => {
      if (document.hidden) return;
      void poll();
      if (channel && (channel as any).state !== 'joined') { retry = 0; connect(); }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);

    return () => {
      disposed = true;
      batcher.dispose();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (channel) void supabase.removeChannel(channel);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
    };
  }, [isCloud, activeBoard?.id]);

  // 班级筛选：展开时才读取学院/班级目录（不含学生名单）
  const openClassFilter = async () => {
    setFilterOpen(true);
    if (!user || directoryState === 'loading' || directoryState === 'ready') return;
    setDirectoryState('loading');
    try {
      const { colleges, classes } = await fetchClassDirectory();
      setFilterColleges(colleges);
      setFilterClasses(classes.map(c => ({ id: c.id, name: c.name, college_id: c.college_id, students: [] })));
      setDirectoryState('ready');
    } catch {
      setDirectoryState('error');
    }
  };

  // 选定学院/班级后，才读取所选班级的名单与各白板关联的名单，用于名单重叠匹配
  useEffect(() => {
    if (!user || directoryState !== 'ready') return;
    if (filterCollegeId === 'all' && filterClassId === 'all') return;
    const missing = filterClassesRef.current
      .filter(c => (filterClassId !== 'all' ? c.id === filterClassId : c.college_id === filterCollegeId))
      .map(c => c.id)
      .filter(id => !rosterLoadedIds.current.has(id));
    const needBoardNames = !boardNamesLoaded.current;
    if (missing.length === 0 && !needBoardNames) return;
    let cancelled = false;
    setFilterNamesLoading(true);
    const loadRosters = async () => {
      if (missing.length === 0) return;
      const rosters = await fetchClassRosterNames(missing);
      if (cancelled) return;
      missing.forEach(id => rosterLoadedIds.current.add(id));
      setFilterClasses(prev => prev.map(c => (rosters[c.id] ? { ...c, students: rosters[c.id] ?? [] } : c)));
    };
    const loadNames = async () => {
      if (!needBoardNames) return;
      const names = new Map<string, string[]>();
      for (let from = 0; ;) {
        const { data, error } = await (supabase.from('boards').select('id, student_names') as any)
          .eq('user_id', user.id).order('id', { ascending: true }).range(from, from + 199);
        if (error) throw error;
        const page = (data || []) as Array<{ id: string; student_names: string[] | null }>;
        for (const r of page) names.set(r.id, r.student_names || []);
        if (page.length === 0) break;
        from += page.length;
        if (page.length < 200) break;
      }
      if (cancelled) return;
      boardNamesLoaded.current = true;
      setBoards(prev => applyBoardNames(prev, names));
    };
    void Promise.all([loadRosters(), loadNames()])
      .catch(() => { /* title and class-tag matches still apply */ })
      .finally(() => { if (!cancelled) setFilterNamesLoading(false); });
    return () => { cancelled = true; };
  }, [user, directoryState, filterCollegeId, filterClassId]);

  const filterClassOptions = filterCollegeId === 'all'
    ? filterClasses
    : filterClasses.filter(c => c.college_id === filterCollegeId);

  // 白板历史过滤：标题包含班级名，或名单与班级名册有重叠（跨班级也能命中）
  const filteredBoards = (filterCollegeId === 'all' && filterClassId === 'all')
    ? boards
    : filterHistorySessions(
        boards.map(b => ({ board: b, class_name: b.title, student_names: (b.student_names || []) as string[] })),
        filterClasses,
        { collegeId: filterCollegeId === 'all' ? undefined : filterCollegeId, classId: filterClassId === 'all' ? undefined : filterClassId },
      ).map(x => x.board)
      .concat(filterClassId !== 'all'
        ? boards.filter(b => (b as any).class_id === filterClassId)
        : [])
      .filter((b, i, arr) => arr.findIndex(x => x.id === b.id) === i);

  // 白板历史分页：超过10条自动分页，每页数量可选
  // The list can grow while it refreshes, so the page is clamped rather than reset.
  const currentBoardPage = Math.min(boardPage, totalPages(filteredBoards.length, boardPageSize));
  const pagedBoards = paginate(filteredBoards, currentBoardPage, boardPageSize);
  useEffect(() => { setBoardPage(1); }, [filterCollegeId, filterClassId, boardPageSize]);

  // Load classes for roster selection
  const loadClassesForSelect = async () => {
    if (!user) return;
    // Read to the end in pages; a single request stops at 1000 students.
    let library: Awaited<ReturnType<typeof fetchClassLibrary>>;
    try { library = await fetchClassLibrary(); } catch { return; }
    const { colleges, classes, classStudents } = library;
    const namesByClass = new Map<string, string[]>();
    for (const st of classStudents) {
      const list = namesByClass.get(st.class_id);
      if (list) list.push(st.name); else namesByClass.set(st.class_id, [st.name]);
    }
    const result = classes.map(cls => ({
      id: cls.id,
      name: cls.name,
      collegeName: colleges.find(c => c.id === cls.college_id)?.name || '',
      students: namesByClass.get(cls.id) || [],
    }));
    setClassesForSelect(result);
  };

  // Saves the roster together with the class it came from, so later
  // "add to roster" actions can reach that class in the class library.
  const handleSelectClass = async (studentNames: string[], classId: string | null = null) => {
    if (!activeBoard) return;
    if (!isCloud) {
      await updateBoardSetting('student_names', studentNames);
    } else {
      const boardId = activeBoard.id;
      const token = getCreatorToken(boardId);
      if (!token) {
        toast({ title: t('board.settingsSaveFailed'), variant: 'destructive' });
        return;
      }
      const { data, error } = await (supabase as any).rpc('set_board_roster', {
        p_board_id: boardId,
        p_token: token,
        p_student_names: studentNames,
        p_class_id: classId,
      });
      if (error) {
        toast({ title: error.message, variant: 'destructive' });
        return;
      }
      // The server decides the link: only the board owner's own class is kept.
      const saved = (data || {}) as { class_id?: unknown };
      const boundClassId = typeof saved.class_id === 'string' ? saved.class_id : null;
      setActiveBoard(prev => (prev?.id === boardId
        ? { ...prev, student_names: studentNames, class_id: boundClassId }
        : prev));
      setBoards(prev => prev.map(b => (b.id === boardId
        ? { ...b, student_names: studentNames, class_id: boundClassId }
        : b)));
    }
    setShowRoster(false);
    toast({ title: t('board.classLinked'), description: tFormat(t('board.studentCount'), studentNames.length) });
  };

  const handleClearRoster = async () => {
    if (!activeBoard) return;
    await updateBoardSetting('student_names', []);
    setShowRoster(false);
  };

  const addCardAuthorToRoster = useCallback(async (author: string) => {
    if (!activeBoard || addingRosterAuthorRef.current) return;
    const boardId = activeBoard.id;
    const knownClassId = activeBoard.class_id ?? null;
    const currentNames = Array.isArray(activeBoard.student_names) ? activeBoard.student_names : [];
    const nextNames = appendRosterName(currentNames, author);
    if (nextNames === currentNames) return;

    addingRosterAuthorRef.current = author;
    setAddingRosterAuthor(author);
    try {
      const token = getCreatorToken(boardId);
      if (!token) {
        toast({ title: t('board.settingsSaveFailed'), variant: 'destructive' });
        return;
      }

      const { data, error } = await (supabase as any).rpc('add_board_roster_student', {
        p_board_id: boardId,
        p_token: token,
        p_student_name: author,
      });
      if (error) {
        toast({ title: error.message, variant: 'destructive' });
        return;
      }

      const result = (data || {}) as { name?: unknown; class_synced?: unknown; class_id?: unknown; board_ids?: unknown };
      const savedName = typeof result.name === 'string' ? result.name : author;
      const syncedBoardIds = Array.isArray(result.board_ids)
        ? result.board_ids.filter((id): id is string => typeof id === 'string')
        : [];
      if (!syncedBoardIds.includes(boardId)) syncedBoardIds.push(boardId);
      const classSynced = result.class_synced === true;
      // Older boards get their class recognised on the server; trust its answer.
      const classId = typeof result.class_id === 'string' ? result.class_id : knownClassId;

      setActiveBoard(prev => prev?.id === boardId
        ? {
            ...prev,
            student_names: appendRosterName(Array.isArray(prev.student_names) ? prev.student_names : [], savedName),
            ...(classSynced && classId ? { class_id: classId } : {}),
          }
        : prev);
      setBoards(prev => applyRosterAddition(prev, syncedBoardIds, savedName)
        .map(b => (classSynced && classId && b.id === boardId && b.class_id !== classId ? { ...b, class_id: classId } : b)));

      if (classSynced && classId) {
        // Other class pickers and the library must not keep serving the old roster.
        if (user?.id) {
          invalidateClassLibraryRoster(user.id, classId);
          invalidateClassLibraryCounts(user.id);
        }
        setClassesForSelect(prev => prev.map(cls => cls.id === classId
          ? { ...cls, students: appendRosterName(cls.students, savedName) }
          : cls));
        setFilterClasses(prev => prev.map(cls => cls.id === classId
          ? { ...cls, students: appendRosterName(cls.students, savedName) }
          : cls));
        notifyClassLibraryChanged();
      }

      toast({
        title: t(classSynced ? 'board.rosterStudentAddedToClass' : 'board.rosterStudentAdded'),
        description: tFormat(t('board.studentCount'), nextNames.length),
      });
    } finally {
      addingRosterAuthorRef.current = null;
      setAddingRosterAuthor(null);
    }
  }, [activeBoard, t, user?.id]);

  const pendingCount = useMemo(() => cards.filter(c => !c.is_approved).length, [cards]);
  // Stable between unrelated re-renders so the card views are not re-laid out.
  const sortedCards = useMemo(() => sortCards(cards.filter(c => c.is_approved)), [cards]);
  // 关联了名单的白板：给名单外同学的卡片加“名单外”标记，方便核对
  const activeRoster = activeBoard?.student_names;
  const rosterKeys = useMemo(() => rosterKeySet(Array.isArray(activeRoster) ? activeRoster : []), [activeRoster]);
  const rosterContextValue = useMemo(() => ({
    rosterKeys,
    onAddToRoster: addCardAuthorToRoster,
    addingAuthor: addingRosterAuthor,
  }), [rosterKeys, addCardAuthorToRoster, addingRosterAuthor]);
  const currentViewMode = activeBoard?.view_mode === 'columns' || activeBoard?.view_mode === 'kanban' || activeBoard?.view_mode === 'map'
    ? 'wall'
    : activeBoard?.view_mode;

  // Word cloud mode
  if (showWordCloud && activeBoard) {
    return <BoardWordCloud cards={sortedCards} onClose={() => setShowWordCloud(false)} />;
  }

  // Smart report mode
  if (showReport && activeBoard) {
    return <BoardReport cards={sortedCards} boardTitle={activeBoard.title} onClose={() => setShowReport(false)} />;
  }

  // PPT mode
  if (showPPT && activeBoard) {
    return <BoardPPTMode cards={sortedCards} onExit={() => setShowPPT(false)} />;
  }

  const startEditTitle = () => {
    if (!activeBoard) return;
    const isCreator = !!getCreatorToken(activeBoard.id) || (!!user && (activeBoard as any).user_id === user.id);
    if (!isCreator) {
      toast({ title: '只有白板创建者可以编辑名称', variant: 'destructive' });
      return;
    }
    setTitleDraft(activeBoard.title || '');
    setEditingTitle(true);
  };
  const cancelEditTitle = () => { setEditingTitle(false); setTitleDraft(''); };
  const commitEditTitle = async () => {
    if (!activeBoard) { cancelEditTitle(); return; }
    const isCreator = !!getCreatorToken(activeBoard.id) || (!!user && (activeBoard as any).user_id === user.id);
    if (!isCreator) {
      cancelEditTitle();
      toast({ title: '只有白板创建者可以编辑名称', variant: 'destructive' });
      return;
    }
    const next = titleDraft.trim();
    if (!next || next === activeBoard.title) { cancelEditTitle(); return; }
    setEditingTitle(false);
    await updateBoardSetting('title', next);
    toast({ title: '白板名称已更新' });
  };

  const renderEditableTitle = (canEdit: boolean) => {
    if (!activeBoard) return null;
    if (editingTitle && canEdit) {
      return (
        <div className="flex items-center gap-1 min-w-0">
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); commitEditTitle(); }
              else if (e.key === 'Escape') { e.preventDefault(); cancelEditTitle(); }
            }}
            maxLength={80}
            className="h-7 text-sm font-semibold bg-background border border-input rounded px-2 focus:outline-hidden focus:ring-2 focus:ring-primary min-w-0 w-40 sm:w-56"
          />
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={commitEditTitle} title="保存">
            <Check className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={cancelEditTitle} title="取消">
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1 min-w-0">
        <h2 className="font-semibold text-foreground text-sm truncate">{activeBoard.title}</h2>
        {canEdit && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-foreground"
            onClick={startEditTitle}
            title="重命名白板"
            aria-label="重命名白板"
          >
            <Pencil className="w-3 h-3" />
          </Button>
        )}
      </div>
    );
  };

  const isBoardCreator = (board: Board) => {
    return !!getCreatorToken(board.id) || (!!user && (board as any).user_id === user.id);
  };


  // Collaborative board view
  if (activeBoard && activeBoard.is_collaborative) {
    const submitUrl = `${getShareOrigin()}/board/${activeBoard.id}/collab?lang=${lang}`;
    const isCreator = isBoardCreator(activeBoard);
    return (
      <div data-testid="board-panel-session" className="flex-1 flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-card flex-wrap">
          <Button data-testid="board-back" variant="ghost" size="sm" onClick={() => setActiveBoard(null)} className="gap-1">
            <ArrowLeft className="w-4 h-4" /> {t('board.back')}
          </Button>
          {renderEditableTitle(isCreator)}
          <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full flex items-center gap-1">
            <Palette className="w-3 h-3" /> 在线协同
          </span>
          {activeBoard.is_locked && (
            <span className="text-xs bg-warning/10 text-warning px-2 py-0.5 rounded-full flex items-center gap-1">
              <Lock className="w-3 h-3" /> {t('board.locked')}
            </span>
          )}
          <div className="ml-auto flex items-center gap-1 flex-wrap justify-end">
            {isCreator && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => window.open(`/board/${activeBoard.id}/collab?lang=${lang}`, '_blank', 'noopener,noreferrer')}
                >
                  <ExternalLink className="w-3 h-3" /> 独立页
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowQR(true)}>
                  <QrCode className="w-3 h-3" /> {t('board.qrcode')}
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1"
                  onClick={() => { loadClassesForSelect(); setShowRoster(true); }}
                >
                  <Users className="w-3 h-3" />
                  {activeBoard.student_names?.length > 0
                    ? tFormat(t('board.studentCount'), activeBoard.student_names.length)
                    : t('board.selectClass')}
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  data-testid="board-lock-toggle"
                  data-locked={String(!!activeBoard.is_locked)}
                  onClick={() => updateBoardSetting('is_locked', !activeBoard.is_locked)}
                >
                  {activeBoard.is_locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {activeBoard.is_locked ? t('board.unlock') : t('board.lock')}
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4 p-8">
          <div className="text-center space-y-2">
            <Palette className="w-12 h-12 text-primary mx-auto" />
            <h3 className="text-lg font-semibold text-foreground">{activeBoard.title}</h3>
            <p className="text-sm text-muted-foreground">点击下方按钮在独立页面中打开协同白板</p>
          </div>
          <Button
            size="lg"
            className="gap-2"
            onClick={() => window.open(`/board/${activeBoard.id}/collab?lang=${lang}`, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="w-4 h-4" /> 打开协同白板
          </Button>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" size="sm" className="gap-1" onClick={() => setShowQR(true)}>
              <QrCode className="w-3 h-3" /> {t('board.qrcode')}
            </Button>
          </div>
        </div>

        {/* QR dialog */}
        <Dialog open={showQR} onOpenChange={setShowQR}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>{t('board.qrcode')}</DialogTitle></DialogHeader>
            <QRActionPanel url={submitUrl} qrContainerRef={qrPreviewRef} />
          </DialogContent>
        </Dialog>

        {/* Roster dialog */}
        <Dialog open={showRoster} onOpenChange={setShowRoster}>
          <DialogContent className="max-w-md max-h-[70vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{t('board.selectClass')}</DialogTitle></DialogHeader>
            <div className="space-y-2">
              {sidebarStudents.length > 0 && (
                <button onClick={() => handleSelectClass(sidebarStudents.map(s => typeof s === 'string' ? s : s.name))} className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-primary" />
                      <span className="text-sm font-medium text-foreground">{t('board.useSidebarList')}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{sidebarStudents.length} {t('sidebar.persons')}</span>
                  </div>
                </button>
              )}
              {classesForSelect.map(cls => (
                <button key={cls.id} onClick={() => handleSelectClass(cls.students, cls.id)} className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted transition-colors" disabled={cls.students.length === 0}>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm font-medium text-foreground">{cls.name}</span>
                      {cls.collegeName && <span className="text-xs text-muted-foreground ml-2">{cls.collegeName}</span>}
                    </div>
                    <span className="text-xs text-muted-foreground">{cls.students.length} {t('sidebar.persons')}</span>
                  </div>
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Board detail view
  if (activeBoard) {
    const submitUrl = `${getShareOrigin()}/board/${activeBoard.id}/submit`;
    const isCreator = isBoardCreator(activeBoard);

    return (
      <BoardRosterContext.Provider value={rosterContextValue}>
      <div data-testid="board-panel-session" className="flex-1 flex flex-col overflow-hidden">
        {/* Board header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-card flex-wrap">
          <Button data-testid="board-back" variant="ghost" size="sm" onClick={() => setActiveBoard(null)} className="gap-1">
            <ArrowLeft className="w-4 h-4" /> {t('board.back')}
          </Button>
          {renderEditableTitle(isCreator)}
          {activeBoard.is_locked && (
            <span className="text-xs bg-warning/10 text-warning px-2 py-0.5 rounded-full flex items-center gap-1">
              <Lock className="w-3 h-3" /> {t('board.locked')}
            </span>
          )}
          {pendingCount > 0 && isCreator && (
            <span className="text-xs bg-destructive/10 text-destructive px-2 py-0.5 rounded-full">
              {tFormat(t('board.pendingCount'), pendingCount)}
            </span>
          )}

          <div className="ml-auto flex items-center gap-1 flex-wrap justify-end">
            {/* View mode switcher */}
            {(['wall', 'timeline', 'canvas', 'storyboard'] as const).map(mode => (
              <Button
                key={mode}
                variant={currentViewMode === mode ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-xs px-2"
                data-testid="board-view-mode"
                data-view-mode={mode}
                data-active={String(currentViewMode === mode)}
                onClick={() => switchViewMode(mode)}
              >
                {mode === 'wall' && <LayoutGrid className="w-3 h-3 mr-1" />}
                {mode === 'timeline' && <Clock className="w-3 h-3 mr-1" />}
                {mode === 'canvas' && <PenBox className="w-3 h-3 mr-1" />}
                {mode === 'storyboard' && <Clapperboard className="w-3 h-3 mr-1" />}
                {t(`board.view${mode.charAt(0).toUpperCase() + mode.slice(1)}` as any)}
              </Button>
            ))}

            {isCreator && currentViewMode === 'storyboard' && (
              <>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowSettings(true)}>
                  <Settings className="w-3 h-3" /> {t('board.layoutSettings')}
                </Button>
                {latestGroupCount >= 2 && (
                  <Button
                    variant={latestGroupCount !== (activeBoard.columns?.length || 0) ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => syncStoryboardFromGroups({ persist: true })}
                    title='按最新分组重新同步故事板数量与"第X组"名称'
                  >
                    <Users className="w-3 h-3" />
                    同步分组（{latestGroupCount}）
                    {latestGroupCount !== (activeBoard.columns?.length || 0) && (
                      <span className="ml-1 px-1 rounded bg-amber-500/20 text-amber-700 text-[10px]">变更</span>
                    )}
                  </Button>
                )}
              </>
            )}

            {isCreator && (
              <>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => { setShowQR(true); }}>
                  <QrCode className="w-3 h-3" /> {t('board.qrcode')}
                </Button>
                <Button
                  variant={activeBoard.student_names?.length > 0 ? 'default' : 'outline'}
                  size="sm" className="h-7 text-xs gap-1"
                  onClick={() => { loadClassesForSelect(); setShowRoster(true); }}
                >
                  <Users className="w-3 h-3" />
                  {activeBoard.student_names?.length > 0
                    ? tFormat(t('board.studentCount'), activeBoard.student_names.length)
                    : t('board.selectClass')}
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowPPT(true)}>
                  <Play className="w-3 h-3" /> {t('board.pptMode')}
                </Button>
                <Button data-testid="board-wordcloud-btn" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowWordCloud(true)}>
                  <CloudIcon className="w-3 h-3" /> {t('board.wordCloud')}
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowReport(true)}>
                  <FileText className="w-3 h-3" /> {t('board.smartReport')}
                </Button>
                <Button data-testid="board-export-csv" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={exportCSV}>
                  <Download className="w-3 h-3" /> {t('board.exportCSV')}
                </Button>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={archiveZip} disabled={archiving}>
                  {archiving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Archive className="w-3 h-3" />} {archiving ? t('board.archiving') : t('board.archiveZip')}
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  data-testid="board-lock-toggle"
                  data-locked={String(!!activeBoard.is_locked)}
                  onClick={() => updateBoardSetting('is_locked', !activeBoard.is_locked)}
                >
                  {activeBoard.is_locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {activeBoard.is_locked ? t('board.unlock') : t('board.lock')}
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  onClick={() => updateBoardSetting('moderation_enabled', !activeBoard.moderation_enabled)}
                >
                  <Eye className="w-3 h-3" />
                  {activeBoard.moderation_enabled ? t('board.moderationOn') : t('board.moderationOff')}
                </Button>
                <label className="h-7 px-2 text-xs flex items-center gap-1.5 rounded-md border border-border cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="w-3.5 h-3.5 accent-primary"
                    checked={!activeBoard.allow_multiple_submissions}
                    onChange={e => updateBoardSetting('allow_multiple_submissions', !e.target.checked)}
                  />
                  {activeBoard.allow_multiple_submissions ? t('board.multipleAllowed') : t('board.onceOnly')}
                </label>
              </>
            )}
          </div>
        </div>

        {/* Add card form */}
        {!activeBoard.is_locked && (
          <div className="px-4 py-2 border-b border-border bg-card">
            <BoardCardForm
              onSubmit={addCard}
              columns={activeBoard.columns}
              viewMode={currentViewMode}
              isCloud={isCloud}
              boardId={activeBoard.id}
            />
          </div>
        )}

        {/* Pending cards (creator only) */}
        {isCreator && pendingCount > 0 && (
          <div className="px-4 py-2 bg-warning/5 border-b border-border">
            <div className="text-xs font-semibold text-warning mb-2">{t('board.pending')} ({pendingCount})</div>
            <div className="flex flex-wrap gap-2">
              {cards.filter(c => !c.is_approved).map(card => (
                <div key={card.id} className="bg-card border border-border rounded-lg p-2 text-xs max-w-[200px]">
                  <p className="text-foreground truncate">{card.content}</p>
                  <p className="text-muted-foreground">
                    {card.author_nickname}
                    <span className="ml-1"><BoardRosterStatus author={card.author_nickname} isCreator={isCreator} /></span>
                  </p>
                  <div className="flex gap-1 mt-1">
                    <Button size="sm" className="h-5 text-[10px] px-1.5" onClick={() => manageCard(card.id, 'approve')}>{t('board.approve')}</Button>
                    <Button size="sm" variant="destructive" className="h-5 text-[10px] px-1.5" onClick={() => manageCard(card.id, 'reject')}>{t('board.reject')}</Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Board content */}
        <div className="flex-1 overflow-auto p-4">
          {currentViewMode === 'wall' && (
            <BoardWallView cards={sortedCards} onManage={manageCard} onLike={likeCard} isCreator={isCreator} isCloud={isCloud} />
          )}
          {currentViewMode === 'timeline' && (
            <BoardTimelineView cards={sortedCards} onManage={manageCard} onLike={likeCard} isCreator={isCreator} isCloud={isCloud} />
          )}
          {currentViewMode === 'canvas' && (
            <BoardCanvasView cards={sortedCards} onManage={manageCard} onLike={likeCard} isCreator={isCreator} />
          )}
          {currentViewMode === 'storyboard' && (
            <BoardStoryboardView cards={sortedCards} panels={activeBoard.columns} onManage={manageCard} onLike={likeCard} isCreator={isCreator} isCloud={isCloud} />
          )}
        </div>

        <Dialog open={showSettings} onOpenChange={setShowSettings}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t('board.layoutSettings')}</DialogTitle>
            </DialogHeader>
            {currentViewMode === 'storyboard' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{t('board.storyboardHint')}</p>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-foreground">{t('board.storyboardCount')}</span>
                  <Input
                    type="number"
                    min={2}
                    max={12}
                    value={storyCount}
                    onChange={(e) => setStoryCount(Number(e.target.value) || 2)}
                    className="w-24 h-9"
                  />
                </div>
                <textarea
                  value={storyThemes}
                  onChange={(e) => setStoryThemes(e.target.value)}
                  className="w-full min-h-[180px] rounded-md border border-border bg-background p-3 text-sm"
                  placeholder={t('board.storyboardThemesPlaceholder')}
                />
                <div className="rounded-md border border-dashed border-border bg-muted/30 p-3 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    自动关联"分组"：将故事板数量设为分组数，并按"第X组"命名每个面板。当前最新分组：{latestGroupCount || 0} 组
                    {latestGroupCount >= 2 && latestGroupCount !== (activeBoard?.columns?.length || 0) && (
                      <span className="ml-1 text-amber-600">（与当前故事板 {activeBoard?.columns?.length || 0} 个面板不一致）</span>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => syncStoryboardFromGroups()}>
                      同步到编辑框（{latestGroupCount || 0} 组）
                    </Button>
                    <Button size="sm" onClick={() => syncStoryboardFromGroups({ persist: true })}>
                      一键重新同步并保存
                    </Button>
                  </div>
                </div>
                <Button onClick={saveStoryboardLayout}>{t('common.confirm')}</Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* QR Code Dialog */}
        <Dialog open={showQR} onOpenChange={setShowQR}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{t('board.scanToJoin')}</DialogTitle>
            </DialogHeader>
            <QRActionPanel
              url={submitUrl}
              qrSize={200}
              qrContainerRef={qrPreviewRef}
              actions={(
                <>
                  <Button size="sm" variant="outline" className="h-8 px-2.5 gap-1 text-xs whitespace-nowrap" onClick={() => {
                    navigator.clipboard.writeText(submitUrl);
                    toast({ title: t('board.shareLink') });
                  }}>
                    {t('board.shareLink')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 gap-1 text-xs whitespace-nowrap"
                    onClick={async () => {
                      try {
                        await downloadQrFromContainer(qrPreviewRef.current, `board-${activeBoard?.id || 'qrcode'}.png`);
                        toast({ title: t('board.downloadPng') });
                      } catch {
                        toast({ title: '下载PNG失败', variant: 'destructive' });
                      }
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> {t('board.downloadPng')}
                  </Button>
                </>
              )}
            />
          </DialogContent>
        </Dialog>

        {/* Roster Selection Dialog */}
        <Dialog open={showRoster} onOpenChange={setShowRoster}>
          <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t('board.selectClass')}</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{t('board.selectClassDesc')}</p>
            <div className="space-y-2 mt-2">
              {/* Use sidebar list option */}
              {sidebarStudents.length > 0 && (
                <button
                  onClick={() => handleSelectClass(sidebarStudents.map(s => s.name))}
                  className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-primary" />
                      <span className="text-sm font-medium text-foreground">{t('board.useSidebarList')}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{sidebarStudents.length} {t('sidebar.persons')}</span>
                  </div>
                </button>
              )}

              {/* Class library options */}
              {classesForSelect.map(cls => (
                <button
                  key={cls.id}
                  onClick={() => handleSelectClass(cls.students, cls.id)}
                  className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted transition-colors"
                  disabled={cls.students.length === 0}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm font-medium text-foreground">{cls.name}</span>
                      {cls.collegeName && <span className="text-xs text-muted-foreground ml-2">{cls.collegeName}</span>}
                    </div>
                    <span className="text-xs text-muted-foreground">{cls.students.length} {t('sidebar.persons')}</span>
                  </div>
                </button>
              ))}

              {classesForSelect.length === 0 && sidebarStudents.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">{t('sidebar.noStudents')}</p>
              )}

              {/* Clear roster */}
              {activeBoard?.student_names?.length > 0 && (
                <button
                  onClick={handleClearRoster}
                  className="w-full text-left p-3 rounded-lg border border-destructive/30 hover:bg-destructive/5 transition-colors"
                >
                  <span className="text-sm text-destructive">{t('board.noClass')}</span>
                </button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
      </BoardRosterContext.Provider>
    );
  }

  // Board list view
  return (
    <div data-testid="board-panel" className="flex-1 overflow-auto p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="max-w-4xl mx-auto">
        <h3 className="font-semibold text-foreground mb-5 flex items-center gap-2 text-lg">
          🎨 {t('board.title')}
        </h3>

        {/* Create new board */}
        <div className="flex flex-col gap-2 mb-4">
          <div className="flex gap-3">
            <Input
              data-testid="board-create-input"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder={t('board.boardTitle')}
              className="h-10"
              onKeyDown={e => e.key === 'Enter' && createBoard()}
            />
            <Button data-testid="board-create-btn" onClick={createBoard} className="h-10 gap-1.5 px-5 shrink-0">
              <Plus className="w-4 h-4" /> {t('board.create')}
            </Button>
          </div>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={newCollaborative}
              onChange={e => setNewCollaborative(e.target.checked)}
              className="w-4 h-4 rounded border-primary accent-primary"
            />
            <span className="text-sm text-foreground">🎨 在线协同白板</span>
            <span className="text-xs text-muted-foreground">（支持多人实时绘图协作）</span>
          </label>
        </div>

        {!isCloud && (
          <p className="text-xs text-muted-foreground mb-4">💡 {t('settings.localOnly')}</p>
        )}
        {isCloud && (
          <p className="text-xs text-muted-foreground mb-4">{t('board.cloudSync')}</p>
        )}

        {/* 按学校/班级过滤白板历史 */}
        {isCloud && user && boards.length > 0 && !filterOpen && (
          <Button data-testid="board-filter-open" variant="outline" size="sm" className="h-8 gap-1.5 text-xs mb-4" onClick={openClassFilter}>
            <Filter className="w-3.5 h-3.5" /> {t('seatCheckinDialog.filterByClass') || '按班级筛选'}
          </Button>
        )}
        {isCloud && user && boards.length > 0 && filterOpen && directoryState !== 'ready' && (
          <div data-testid="board-filter-status" className="flex items-center gap-2 mb-4 text-xs text-muted-foreground h-8">
            {directoryState === 'error' ? (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={openClassFilter}>班级读取失败，点击重试</Button>
            ) : (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('common.loading')}</>
            )}
          </div>
        )}
        {isCloud && user && boards.length > 0 && filterOpen && directoryState === 'ready' && filterClasses.length === 0 && (
          <p className="text-xs text-muted-foreground mb-4">班级库中还没有班级，添加班级后即可按班级筛选。</p>
        )}
        {isCloud && user && filterOpen && directoryState === 'ready' && filterClasses.length > 0 && boards.length > 0 && (
          <div data-testid="board-filter-bar" className="flex items-center gap-2 mb-4 flex-wrap">
            <span className="text-xs text-muted-foreground">{t('seatCheckinDialog.filterByClass') || '按班级筛选'}:</span>
            <Select value={filterCollegeId} onValueChange={(v) => { setFilterCollegeId(v); setFilterClassId('all'); }}>
              <SelectTrigger className="h-8 w-[140px] text-xs">
                <SelectValue placeholder={t('seatCheckinDialog.allColleges') || '全部学校/学院'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('seatCheckinDialog.allColleges') || '全部学校/学院'}</SelectItem>
                {filterColleges.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterClassId} onValueChange={setFilterClassId}>
              <SelectTrigger className="h-8 w-[140px] text-xs">
                <SelectValue placeholder={t('seatCheckinDialog.allClasses') || '全部班级'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('seatCheckinDialog.allClasses') || '全部班级'}</SelectItem>
                {filterClassOptions.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(filterCollegeId !== 'all' || filterClassId !== 'all') && (
              <>
                <span data-testid="board-filter-count" className="text-xs text-muted-foreground">{filteredBoards.length}/{boards.length}</span>
                {filterNamesLoading && <Loader2 data-testid="board-filter-names-loading" className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
                <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => { setFilterCollegeId('all'); setFilterClassId('all'); }}>
                  {t('seatCheckinDialog.clearFilter') || '清除筛选'}
                </Button>
              </>
            )}
          </div>
        )}

        {/* Board list - grid layout */}
        {boards.length === 0 && loading ? (
          <div data-testid="board-list-loading" className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
          </div>
        ) : boards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-28 h-28 mb-6 rounded-full bg-primary/5 flex items-center justify-center">
              <svg viewBox="0 0 80 80" className="w-16 h-16 text-primary/40">
                <rect x="10" y="14" width="24" height="30" rx="4" fill="currentColor" opacity="0.3" />
                <rect x="40" y="8" width="24" height="36" rx="4" fill="currentColor" opacity="0.5" />
                <rect x="25" y="28" width="24" height="28" rx="4" fill="currentColor" opacity="0.4" />
                <circle cx="22" cy="24" r="3" fill="currentColor" opacity="0.7" />
                <circle cx="52" cy="18" r="3" fill="currentColor" opacity="0.7" />
                <line x1="16" y1="34" x2="28" y2="34" stroke="currentColor" strokeWidth="2" opacity="0.5" />
                <line x1="46" y1="28" x2="58" y2="28" stroke="currentColor" strokeWidth="2" opacity="0.5" />
                <line x1="46" y1="33" x2="55" y2="33" stroke="currentColor" strokeWidth="2" opacity="0.4" />
              </svg>
            </div>
            <p className="text-base font-medium text-foreground mb-2">{t('board.noBoards')}</p>
            <p className="text-sm text-muted-foreground mb-6 max-w-xs">
              {t('board.emptyHint')}
            </p>
          </div>
        ) : (
          filteredBoards.length === 0 && !filterNamesLoading ? (
            <div className="text-center text-sm text-muted-foreground py-12">
              {t('seatCheckinDialog.noMatch') || '没有匹配该班级的白板记录'}
            </div>
          ) : (
          <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pagedBoards.map(board => (
              <div
                key={board.id}
                className="flex flex-col justify-between p-4 border border-border rounded-xl bg-card hover:bg-muted/50 hover:shadow-md transition-all cursor-pointer group"
                data-testid="board-item"
                data-board-id={board.id}
                data-board-title={board.title}
                onClick={() => openBoard(board)}
              >
                <div className="min-w-0 mb-3">
                  <div className="text-sm font-medium text-foreground truncate mb-1">{board.title}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1 flex-wrap">
                    {new Date(board.created_at).toLocaleDateString()}
                    {board.is_collaborative && <span className="bg-primary/10 text-primary px-1.5 py-0.5 rounded text-[10px]">🎨 协同</span>}
                    {board.is_locked && <span className="ml-1">🔒</span>}
                    {board.moderation_enabled && <span className="ml-1">👁</span>}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground capitalize">{board.is_collaborative ? '协同画布' : board.view_mode}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 text-destructive"
                    data-testid="board-delete"
                    onClick={(e) => { e.stopPropagation(); deleteBoard(board); }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <AdminPagination
            total={filteredBoards.length}
            page={currentBoardPage}
            pageSize={boardPageSize}
            onPageChange={setBoardPage}
            onPageSizeChange={setBoardPageSize}
          />
          </div>
          )
        )}
      </div>
    </div>
  );
}
