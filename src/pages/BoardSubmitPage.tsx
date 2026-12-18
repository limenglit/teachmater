import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from '@/lib/router-compat';
import { useLanguage, tFormat } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import {
  CheckCircle2, Lock, Send, User, Users, Paperclip, X, Search, Plus,
  Heart, MessageCircle, ChevronDown, RefreshCw, Mic, Square,
} from 'lucide-react';
import type { Board } from '@/components/BoardPanel';
import { getFileCategory, getCardType, getDocIcon, getCodeIcon, getCodeLanguage, ACCEPT_ALL_MEDIA } from '@/lib/board-file-utils';
import { compressImage, validateFile, UPLOAD_CONFIG } from '@/lib/upload-queue';
import { uploadBoardMediaFile } from '@/lib/board-media-upload';
import StudentClassWall from '@/components/board/StudentClassWall';
import { boardThumbUrl } from '@/lib/board-thumb';
import { getBoardAuthorTokenHash } from '@/lib/board-author-token';
import { useUploadProgress, UploadProgressPanel } from '@/components/board/UploadProgressPanel';
import { prefetchOr, retryRead } from '@/lib/student-route';
import { BOARD_NAME_MAX, cleanBoardName, directJoinName, filterRosterNames, isOffRosterAuthor, rosterKeySet } from '@/lib/board-roster-name';

const CARD_COLORS = ['#ffffff', '#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3', '#f3e8ff', '#fed7aa'];
const RECORDING_MAX_SECONDS = 60;

const formatSeconds = (seconds: number) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
};

/* ───── Mobile Board Page: Browse + FAB Submit ───── */
export default function BoardSubmitPage() {
  const { boardId } = useParams<{ boardId: string }>();
  const { t, lang } = useLanguage();

  /* ── board & auth state ── */
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [nickname, setNickname] = useState('');
  const [nicknameConfirmed, setNicknameConfirmed] = useState(false);
  const [nameSearch, setNameSearch] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  /* ── browse state ── */
  // 全班作品只在学生主动点开时才读取（不订阅实时、不自动拉图）。
  const [wallOpen, setWallOpen] = useState(false);
  const [wallNonce, setWallNonce] = useState(0);
  const [filterColumn, setFilterColumn] = useState<string>('');

  /* ── submit sheet state ── */
  const [showSubmit, setShowSubmit] = useState(false);
  const [columnId, setColumnId] = useState('');
  const [columnStep, setColumnStep] = useState(false); // picking column for storyboard
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [color, setColor] = useState('#ffffff');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [hasSubmittedBefore, setHasSubmittedBefore] = useState(false);
  // 提交后的分享提示：shared=全班可见，pending=等待老师审核
  const [shareNotice, setShareNotice] = useState<'shared' | 'pending' | null>(null);
  const [myCards, setMyCards] = useState<any[]>([]);
  const [myOpen, setMyOpen] = useState(true);
  const [mediaUrl, setMediaUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileCategory, setFileCategory] = useState<'image' | 'video' | 'audio' | 'code' | 'document'>('image');
  const [uploading, setUploading] = useState(false);
  const uploadProgress = useUploadProgress();
  const [isRecording, setIsRecording] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(() => Array.from({ length: 20 }, () => 12));
  const [asrPreview, setAsrPreview] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<number | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const reachedMaxDurationRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const asrFinalTextRef = useRef('');
  const asrCombinedTextRef = useRef('');

  const isStoryboard = board?.view_mode === 'storyboard' && Array.isArray(board?.columns) && (board?.columns?.length || 0) > 0;

  /* ── Load board ── */
  useEffect(() => {
    if (!boardId) return;
    let alive = true;
    setLoading(true);
    setLoadFailed(false);
    setLoadAttempt(0);
    // Use security-definer RPC so anonymous students never receive
    // sensitive columns (creator_token, user_id) from the boards row.
    // 首帧预取 + 断网自动重试：避免手机网络抖动被误判为"没有白板"。
    prefetchOr('get_board_for_student', boardId, () => retryRead(async () => {
      if (alive) setLoadAttempt(n => n + 1);
      return await supabase.rpc('get_board_for_student', { p_board_id: boardId });
    }, 45000))
      .then(({ data, error }) => {
        if (!alive) return;
        if (data) {
          setBoard(data as any);
          const cols = (data as any).columns;
          if (Array.isArray(cols) && cols.length > 0) setColumnId(cols[0]);
        } else if (error) {
          setLoadFailed(true);
        }
        setLoading(false);
      }, () => { if (alive) { setLoadFailed(true); setLoading(false); } });

    const saved = localStorage.getItem(`board-nick-${boardId}`);
    if (saved) {
      setNickname(saved);
      setNicknameConfirmed(true);
    }
    return () => { alive = false; };
  }, [boardId, reloadKey]);

  /* ── One-submission-per-student check ── */
  const allowMultiple = !!(board as any)?.allow_multiple_submissions;
  const loadMyCards = useCallback(async () => {
    if (!boardId || !nickname.trim()) { setMyCards([]); return []; }
    const { data } = await supabase.rpc('get_my_board_cards' as any, {
      p_board_id: boardId,
      p_nickname: nickname.trim(),
      p_token_hash: await getBoardAuthorTokenHash(boardId),
    });
    const list = (data as any[]) || [];
    setMyCards(list);
    setHasSubmittedBefore(list.length > 0);
    return list;
  }, [boardId, nickname]);

  const checkAlreadySubmitted = useCallback(async () => {
    const list = await loadMyCards();
    return list.length > 0;
  }, [loadMyCards]);

  useEffect(() => {
    if (!nicknameConfirmed) return;
    loadMyCards();
  }, [nicknameConfirmed, loadMyCards]);

  const cancelMyCard = useCallback(async (cardId: string, reupload = false) => {
    if (!boardId || !window.confirm(t('board.cancelConfirm'))) return;
    const { data, error } = await supabase.rpc('delete_own_board_card' as any, {
      p_board_id: boardId,
      p_card_id: cardId,
      p_nickname: nickname.trim(),
      p_token_hash: await getBoardAuthorTokenHash(boardId),
    });
    if (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    // The RPC returns false when no row matched (submitted from another browser,
    // cleared storage, or an older card without an ownership token).
    if (data !== true) {
      toast({ title: t('board.cancelUnavailable'), variant: 'destructive' });
      await loadMyCards();
      return;
    }
    toast({ title: t('board.cancelled') });
    await loadMyCards();
    setWallNonce(n => n + 1);
    if (reupload) setShowSubmit(true);
  }, [boardId, nickname, t, loadMyCards]);

  /* ── Pull-to-refresh ── */
  const feedRef = useRef<HTMLDivElement>(null);
  const pullStartY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const PULL_THRESHOLD = 64;

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (feedRef.current && feedRef.current.scrollTop <= 0) {
      pullStartY.current = e.touches[0].clientY;
    } else {
      pullStartY.current = null;
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (pullStartY.current === null || refreshing) return;
    const dy = e.touches[0].clientY - pullStartY.current;
    if (dy > 0) {
      setPullDistance(Math.min(dy * 0.5, 120));
    }
  }, [refreshing]);

  const handleTouchEnd = useCallback(async () => {
    if (pullStartY.current === null) return;
    if (pullDistance >= PULL_THRESHOLD && !refreshing) {
      setRefreshing(true);
      await loadMyCards();
      setWallNonce(n => n + 1);
      setRefreshing(false);
    }
    pullStartY.current = null;
    setPullDistance(0);
  }, [pullDistance, refreshing, loadMyCards]);

  /* ── Nickname helpers ── */
  const joinAs = (raw: string) => {
    const name = cleanBoardName(raw);
    if (!name) return;
    setNickname(name);
    setNicknameConfirmed(true);
    localStorage.setItem(`board-nick-${boardId}`, name);
  };
  const confirmNickname = () => joinAs(nickname);
  const selectName = (name: string) => {
    setNickname(name);
    setNicknameConfirmed(true);
    localStorage.setItem(`board-nick-${boardId}`, name);
  };

  /* ── FAB tap ── */
  const openSubmit = () => {
    if (!allowMultiple && hasSubmittedBefore) {
      toast({ title: t('board.alreadySubmitted'), variant: 'destructive' });
      return;
    }
    if (isStoryboard) {
      setColumnStep(true);
      setShowSubmit(false);
    } else {
      setShowSubmit(true);
      setColumnStep(false);
    }
  };
  const pickColumn = (col: string) => {
    setColumnId(col);
    setColumnStep(false);
    setShowSubmit(true);
  };

  /* ── Upload ── */
  const uploadFileToBoardMedia = useCallback(async (file: File) => {
    if (!boardId) return;
    const validationError = validateFile(file);
    if (validationError) { toast({ title: validationError, variant: 'destructive' }); return; }

    setUploading(true);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const category = file.type.startsWith('audio/') ? 'audio'
      : file.type.startsWith('image/') ? 'image'
      : file.type.startsWith('video/') ? 'video'
      : getFileCategory(ext);

    const { promise } = uploadProgress.addUpload(file, { boardId });
    try {
      const result = await promise;
      if (result) {
        setMediaUrl(result.publicUrl);
        setFileName(file.name);
        setFileCategory(category);
      }
    } finally {
      setUploading(false);
    }
  }, [boardId, uploadProgress]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await uploadFileToBoardMedia(file);
    } finally {
      // Allow re-selecting the same photo after a failure (HarmonyOS/WeChat keep the old value).
      try { input.value = ''; } catch { /* ignore */ }
    }
  };

  const stopRecordingTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const clearRecordingTimer = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }, []);

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const stopAudioAnalysis = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    sourceRef.current?.disconnect();
    analyserRef.current?.disconnect();
    sourceRef.current = null;
    analyserRef.current = null;
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  const stopSpeechRecognition = useCallback((hard = false) => {
    if (!speechRecognitionRef.current) return;
    try {
      speechRecognitionRef.current.stop();
    } catch {
      // Ignore stop errors from browser speech engine.
    }

    if (hard) {
      speechRecognitionRef.current.onresult = null;
      speechRecognitionRef.current.onerror = null;
      speechRecognitionRef.current.onend = null;
      speechRecognitionRef.current = null;
    }
  }, []);

  const startSpeechRecognition = useCallback(() => {
    if (speechRecognitionRef.current) return true;

    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      return false;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang === 'zh' ? 'zh-CN' : 'en-US';
      asrFinalTextRef.current = '';
      asrCombinedTextRef.current = '';
      setAsrPreview('');

      recognition.onresult = (event: any) => {
        let finalText = asrFinalTextRef.current;
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript?.trim();
          if (!transcript) continue;
          if (event.results[i].isFinal) {
            finalText = `${finalText} ${transcript}`.trim();
          } else {
            interimText = `${interimText} ${transcript}`.trim();
          }
        }
        asrFinalTextRef.current = finalText;
        const combined = `${finalText} ${interimText}`.trim();
        asrCombinedTextRef.current = combined;
        setAsrPreview(combined);
      };

      recognition.onerror = (event: any) => {
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setAsrPreview(t('board.asrPermissionDenied'));
          return;
        }
        setAsrPreview(asrCombinedTextRef.current || asrFinalTextRef.current);
      };

      recognition.onend = () => {
        if (speechRecognitionRef.current === recognition) {
          speechRecognitionRef.current = null;
        }
      };

      recognition.start();
      speechRecognitionRef.current = recognition;
      return true;
    } catch {
      return false;
    }
  }, [lang, t]);

  const startAudioAnalysis = useCallback((stream: MediaStream) => {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;

      const audioContext = new AudioContextCtor();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.85;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      sourceRef.current = source;

      const freq = new Uint8Array(analyser.frequencyBinCount);
      const update = () => {
        const currentAnalyser = analyserRef.current;
        if (!currentAnalyser) return;
        currentAnalyser.getByteFrequencyData(freq);

        const avg = freq.reduce((sum, val) => sum + val, 0) / (freq.length || 1);
        const normalized = Math.min(100, Math.round((avg / 255) * 100 * 2.2));
        setAudioLevel(normalized);

        const nextBars = Array.from({ length: 20 }, (_, i) => {
          const idx = Math.floor((i / 20) * freq.length);
          const val = freq[idx] || 0;
          return 8 + Math.round((val / 255) * 28);
        });
        setWaveBars(nextBars);

        rafRef.current = requestAnimationFrame(update);
      };

      rafRef.current = requestAnimationFrame(update);
    } catch {
      // Level meter is optional enhancement, fail silently.
    }
  }, []);

  const resetRecordingVisuals = useCallback(() => {
    setRecordingSeconds(0);
    setAudioLevel(0);
    setWaveBars(Array.from({ length: 20 }, () => 12));
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  const startRecordingInternal = useCallback(async () => {
    if (isRecording || uploading) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast({ title: t('board.recordNotSupported'), variant: 'destructive' });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredMimeTypes.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      reachedMaxDurationRef.current = false;

      recordedChunksRef.current = [];
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        clearRecordingTimer();
        stopAudioAnalysis();
        stopSpeechRecognition();
        stopRecordingTracks();

        if (recordedChunksRef.current.length === 0) {
          setIsRecording(false);
          resetRecordingVisuals();
          return;
        }

        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        const ext = mime.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `recording-${Date.now()}.${ext}`, { type: mime });

        await uploadFileToBoardMedia(file);
        const transcript = asrFinalTextRef.current.trim() || asrCombinedTextRef.current.trim();
        if (transcript) {
          setContent(prev => prev.trim() ? `${prev.trim()}\n${transcript}` : transcript);
          toast({ title: t('board.asrFilled') });
        }
        toast({ title: reachedMaxDurationRef.current ? t('board.recordMaxDurationReached') : t('board.audioUploaded') });
        setIsRecording(false);
        reachedMaxDurationRef.current = false;
        asrFinalTextRef.current = '';
        asrCombinedTextRef.current = '';
        setAsrPreview('');
        resetRecordingVisuals();
        mediaRecorderRef.current = null;
      };

      recorder.onerror = () => {
        clearRecordingTimer();
        stopAudioAnalysis();
        stopSpeechRecognition();
        stopRecordingTracks();
        setIsRecording(false);
        resetRecordingVisuals();
        toast({ title: t('board.recordStartFailed'), variant: 'destructive' });
      };

      setRecordingSeconds(0);
      resetRecordingVisuals();
      startAudioAnalysis(stream);
      const asrStarted = startSpeechRecognition();
      if (!asrStarted) {
        setAsrPreview(t('board.asrNotSupported'));
      }

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);

      clearRecordingTimer();
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(prev => {
          const next = prev + 1;
          if (next >= RECORDING_MAX_SECONDS) {
            reachedMaxDurationRef.current = true;
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      clearRecordingTimer();
      stopAudioAnalysis();
      stopSpeechRecognition();
      stopRecordingTracks();
      resetRecordingVisuals();
      toast({ title: t('board.recordPermissionDenied'), variant: 'destructive' });
    }
  }, [
    isRecording,
    uploading,
    stopRecordingTracks,
    t,
    uploadFileToBoardMedia,
    clearRecordingTimer,
    stopAudioAnalysis,
    stopSpeechRecognition,
    resetRecordingVisuals,
    startAudioAnalysis,
    startSpeechRecognition,
    stopRecording,
  ]);

  const cancelCountdown = useCallback(() => {
    clearCountdownTimer();
    setCountdownSeconds(0);
    stopSpeechRecognition(true);
    asrFinalTextRef.current = '';
    asrCombinedTextRef.current = '';
    setAsrPreview('');
  }, [clearCountdownTimer, stopSpeechRecognition]);

  const startRecordingWithCountdown = useCallback(() => {
    if (isRecording || uploading || countdownSeconds > 0) return;

    const asrSupported = startSpeechRecognition();
    if (!asrSupported) {
      setAsrPreview(t('board.asrNotSupported'));
    }

    setCountdownSeconds(3);
    clearCountdownTimer();
    countdownTimerRef.current = window.setInterval(() => {
      setCountdownSeconds(prev => {
        const next = prev - 1;
        if (next <= 0) {
          clearCountdownTimer();
          window.setTimeout(() => { void startRecordingInternal(); }, 0);
          return 0;
        }
        return next;
      });
    }, 1000);
  }, [clearCountdownTimer, countdownSeconds, isRecording, startRecordingInternal, startSpeechRecognition, t, uploading]);

  useEffect(() => {
    return () => {
      clearCountdownTimer();
      clearRecordingTimer();
      stopSpeechRecognition(true);
      stopAudioAnalysis();
      stopRecording();
      stopRecordingTracks();
    };
  }, [clearCountdownTimer, clearRecordingTimer, stopRecording, stopRecordingTracks, stopSpeechRecognition, stopAudioAnalysis]);

  const clearMedia = () => { setMediaUrl(''); setFileName(''); };

  /* ── Submit ── */
  const handleSubmit = async () => {
    if ((!content.trim() && !mediaUrl) || !boardId || !board) return;
    setSubmitting(true);
    if (!allowMultiple && await checkAlreadySubmitted()) {
      setSubmitting(false);
      setHasSubmittedBefore(true);
      setShowSubmit(false);
      toast({ title: t('board.alreadySubmitted'), variant: 'destructive' });
      return;
    }
    let isApproved = !board.moderation_enabled;
    if (board.banned_words) {
      const words = board.banned_words.split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
      if (words.some(w => content.toLowerCase().includes(w))) isApproved = false;
    }
    const authorTokenHash = await getBoardAuthorTokenHash(boardId);
    const { error } = await supabase.from('board_cards').insert({
      board_id: boardId,
      author_token_hash: authorTokenHash,
      content: content.trim(),
      card_type: mediaUrl ? getCardType(fileCategory) : url.trim() ? 'url' : 'text',
      url: url.trim(),
      color,
      author_nickname: nickname.trim() || t('board.anonymous'),
      is_approved: isApproved,
      column_id: columnId,
      media_url: mediaUrl,
      position_x: Math.random() * 600,
      position_y: Math.random() * 400,
      sort_order: 0,
    });
    setSubmitting(false);
    if (error) {
      toast({ title: error.message, variant: 'destructive' });
    } else {
      setSubmitted(true);
      setShareNotice(isApproved ? 'shared' : 'pending');
      if (!allowMultiple) setHasSubmittedBefore(true);
      loadMyCards();
      setContent(''); setUrl(''); clearMedia(); setColor('#ffffff');
      toast({ title: !isApproved ? t('board.blockedWord') : t('board.submitSuccess') });
      setTimeout(() => { setSubmitted(false); setShowSubmit(false); }, 1500);
    }
  };

  /* ── Loading / Not Found / Locked ── */
  if (loading) return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-2 text-muted-foreground">
      <div>正在连接白板…</div>
      {loadAttempt > 1 && <div className="text-xs">网络不稳定，正在自动重试 第 {loadAttempt} 次</div>}
    </div>
  );
  if (!board && loadFailed) return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
      <div>网络不稳定，暂时没连上白板（白板本身没问题）。</div>
      <Button onClick={() => setReloadKey(k => k + 1)}>重新连接</Button>
      <div className="text-xs">仍打不开：切换 4G/5G 与 Wi-Fi 后再试</div>
    </div>
  );
  if (!board) return <div className="min-h-[100dvh] flex items-center justify-center text-muted-foreground">{t('board.noBoards')}</div>;
  if (board.is_locked) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background p-4">
        <div className="text-center space-y-4" data-testid="board-locked-screen">
          <Lock className="w-12 h-12 text-muted-foreground mx-auto" />
          <h1 className="text-xl font-bold text-foreground">{t('board.locked')}</h1>
          <p className="text-sm text-muted-foreground">{t('board.lockedMsg')}</p>
        </div>
      </div>
    );
  }

  /* ── Name selection screen ── */
  const studentNames: string[] = Array.isArray(board.student_names) ? board.student_names : [];
  const hasRoster = studentNames.length > 0;
  const offRoster = isOffRosterAuthor(rosterKeySet(studentNames), nickname);

  if (!nicknameConfirmed) {
    const matchedNames = filterRosterNames(studentNames, nameSearch);
    const directName = directJoinName(studentNames, nameSearch);
    const directJoinButton = directName && (
      <button
        data-testid="board-direct-join"
        onClick={() => joinAs(directName)}
        className="w-full text-left px-3 py-3 rounded-lg border border-primary/40 bg-primary/10 text-primary text-sm font-medium flex items-center gap-2 min-w-0"
      >
        <Send className="w-4 h-4 shrink-0" />
        <span className="min-w-0 break-words">{tFormat(t('board.joinWithName'), directName)}</span>
      </button>
    );
    return (
      <div className="min-h-[100dvh] bg-background overflow-y-auto px-4 py-[max(1rem,env(safe-area-inset-top))]">
        <div className="w-full max-w-sm space-y-6 text-center mx-auto min-h-[calc(100dvh-max(2rem,env(safe-area-inset-top))-env(safe-area-inset-bottom))] flex flex-col justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div>
            <div className="text-4xl mb-3">🎨</div>
            <h1 className="text-xl font-bold text-foreground">{board.title}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('board.joinHintName')}</p>
          </div>
          {hasRoster && !showManualInput ? (
            <div className="space-y-3 text-left">
              <p className="text-sm font-medium text-foreground text-center">{t('board.selectYourName')}</p>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  data-testid="board-name-search"
                  value={nameSearch}
                  onChange={e => setNameSearch(e.target.value.slice(0, BOARD_NAME_MAX))}
                  onKeyDown={e => { if (e.key === 'Enter' && directName && matchedNames.length === 0) joinAs(directName); }}
                  placeholder={t('board.searchName')}
                  className="pl-9"
                  maxLength={BOARD_NAME_MAX}
                  autoFocus
                />
              </div>
              <div className="max-h-[40vh] overflow-y-auto space-y-1 border border-border rounded-lg p-2">
                {matchedNames.length === 0 && directJoinButton}
                {matchedNames.map(name => (
                  <button key={name} onClick={() => selectName(name)} className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-primary/10 hover:text-primary transition-colors text-sm flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground shrink-0" />{name}
                  </button>
                ))}
                {matchedNames.length > 0 && directJoinButton}
              </div>
              <Button
                data-testid="board-manual-entry"
                variant="outline"
                onClick={() => { setNickname(cleanBoardName(nameSearch)); setShowManualInput(true); }}
                className="w-full h-auto min-h-10 whitespace-normal py-2"
              >
                {t('board.notOnRosterBtn')}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input data-testid="board-submit-nickname" value={nickname} onChange={e => setNickname(e.target.value.slice(0, BOARD_NAME_MAX))} placeholder={t('board.realNamePlaceholder')} className="pl-9" maxLength={BOARD_NAME_MAX} onKeyDown={e => e.key === 'Enter' && confirmNickname()} autoFocus />
              </div>
              <Button data-testid="board-submit-join" onClick={confirmNickname} disabled={!nickname.trim()} className="w-full gap-2">{t('board.joinBoard')} 🚀</Button>
              {hasRoster && showManualInput && (
                <button onClick={() => setShowManualInput(false)} className="w-full text-center text-sm text-primary hover:underline py-2">{t('board.backToRoster')}</button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ── Filtered cards ── */
  const columns = Array.isArray(board.columns) ? board.columns as string[] : [];

  /* ── Main browse + FAB UI ── */
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {/* ── Header ── */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b border-border px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <div className="flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-foreground truncate">{board.title}</h1>
            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span className="flex items-center gap-1">
                <User className="w-3 h-3" />{nickname}
              </span>
              {offRoster && (
                <span data-testid="board-off-roster-badge" className="shrink-0 px-1.5 py-0.5 rounded bg-muted text-[10px] text-muted-foreground">{t('board.offRoster')}</span>
              )}
              <button onClick={() => { setNicknameConfirmed(false); setShowManualInput(offRoster); setNameSearch(''); }} className="text-primary hover:underline">{t('common.edit')}</button>
            </div>
          </div>
        </div>

        {/* Column filter tabs (storyboard or kanban) */}
        {wallOpen && columns.length > 1 && (
          <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
            <button
              onClick={() => setFilterColumn('')}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${!filterColumn ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
            >
              {t('board.clear') === '清除' ? '全部' : 'All'}
            </button>
            {columns.map(col => (
              <button
                key={col}
                onClick={() => setFilterColumn(col)}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${filterColumn === col ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
              >
                {col}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Card feed with pull-to-refresh ── */}
      <div
        ref={feedRef}
        className="flex-1 overflow-y-auto px-3 py-3 pb-24 space-y-3"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Pull indicator */}
        <div
          className="flex flex-col items-center justify-center overflow-hidden transition-all duration-200"
          style={{ height: pullDistance > 0 || refreshing ? Math.max(pullDistance, refreshing ? 48 : 0) : 0 }}
        >
          <RefreshCw
            className={`w-5 h-5 text-primary transition-transform ${refreshing ? 'animate-spin' : ''}`}
            style={{ transform: !refreshing ? `rotate(${pullDistance * 3}deg)` : undefined }}
          />
          <span className="text-xs text-muted-foreground mt-1">
            {refreshing ? t('common.loading') : pullDistance >= PULL_THRESHOLD ? (t('board.releaseToRefresh') || '松开刷新') : (t('board.pullToRefresh') || '下拉刷新')}
          </span>
        </div>
        {/* ── 提交后的分享提示 ── */}
        {shareNotice && (
          <div data-testid="board-share-notice" className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 text-sm text-foreground">
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
              <p className="min-w-0 break-words">{shareNotice === 'shared' ? t('board.sharedToWall') : t('board.sharedPending')}</p>
              <button onClick={() => setShareNotice(null)} aria-label={t('common.close')} className="shrink-0 text-muted-foreground p-0.5"><X className="w-4 h-4" /></button>
            </div>
            {shareNotice === 'shared' && !wallOpen && (
              <Button
                data-testid="board-share-view-wall"
                size="sm"
                className="w-full gap-2"
                onClick={() => { setWallOpen(true); setWallNonce(n => n + 1); setShareNotice(null); }}
              >
                <Users className="w-4 h-4" />{t('board.viewClassWall')}
              </Button>
            )}
          </div>
        )}

        {/* ── My uploads ── */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => setMyOpen(o => !o)}
            className="w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium text-foreground"
          >
            <span className="flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              {t('board.myUploads')}
              <span className="text-xs text-muted-foreground">({myCards.length})</span>
            </span>
            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${myOpen ? 'rotate-180' : ''}`} />
          </button>
          {myOpen && (
            <div className="border-t border-border divide-y divide-border">
              {myCards.length === 0 && (
                <div className="px-3 py-4 text-xs text-muted-foreground text-center">{t('board.myUploadsEmpty')}</div>
              )}
              {myCards.map(mc => (
                <div key={mc.id} className="px-3 py-2.5 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground line-clamp-2 break-words">
                        {mc.content?.trim() || (mc.media_url ? '📎' : '—')}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                        <span>{new Date(mc.created_at).toLocaleString()}</span>
                        {mc.column_id && <span>· {mc.column_id}</span>}
                        {!mc.is_approved && <span className="text-warning">· {t('board.pendingReview')}</span>}
                      </div>
                    </div>
                    {mc.media_url && mc.card_type === 'image' && (
                      <img src={boardThumbUrl(mc.media_url, 128) ?? mc.media_url} alt="" loading="lazy" width={48} height={48} className="w-12 h-12 rounded-lg object-cover shrink-0 bg-muted" />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(mc.media_url || mc.url) && (
                      <a
                        href={mc.media_url || mc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 inline-flex items-center rounded-md border border-border text-xs"
                      >
                        {t('board.viewContent')}
                      </a>
                    )}
                    {mc.can_delete === false ? (
                      <span className="text-[11px] text-muted-foreground self-center">
                        {t('board.cancelUnavailable')}
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => cancelMyCard(mc.id)}
                          className="h-8 px-3 inline-flex items-center rounded-md border border-destructive/40 text-destructive text-xs"
                        >
                          {t('board.cancelUpload')}
                        </button>
                        <button
                          onClick={() => cancelMyCard(mc.id, true)}
                          className="h-8 px-3 inline-flex items-center rounded-md border border-border text-xs"
                        >
                          {t('board.reupload')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Whole-class wall: fetched only on demand ── */}
        <button
          data-testid="class-wall-toggle"
          onClick={() => setWallOpen(o => !o)}
          aria-expanded={wallOpen}
          className="w-full h-11 rounded-xl border border-border bg-card text-sm font-medium text-foreground inline-flex items-center justify-center gap-2"
        >
          <Users className="w-4 h-4 text-primary" />
          {wallOpen ? t('board.hideClassWall') : t('board.viewClassWall')}
        </button>
        {wallOpen && boardId && (
          <StudentClassWall boardId={boardId} filterColumn={filterColumn} refreshNonce={wallNonce} />
        )}
      </div>

      {/* ── FAB ── */}
      {!showSubmit && !columnStep && (
        <div className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 z-40">
          <div className="relative group">
            <div className="absolute bottom-full right-0 mb-2 px-3 py-1.5 bg-foreground text-background text-xs rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg">
              {t('board.fabHint')}
              <div className="absolute top-full right-4 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-foreground" />
            </div>
            <button
              data-testid="board-submit-fab"
              onClick={openSubmit}
              className="w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
            >
              <Plus className="w-7 h-7" />
            </button>
          </div>
        </div>
      )}

      {/* ── Column picker overlay (storyboard) ── */}
      {columnStep && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-end" onClick={() => setColumnStep(false)}>
          <div className="w-full bg-background rounded-t-2xl border-t border-border shadow-xl max-h-[70vh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-background px-4 pt-4 pb-2 border-b border-border">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-3" />
              <h2 className="text-base font-bold text-foreground">{t('board.chooseColumnFirst')}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{t('board.chooseColumnHint')}</p>
            </div>
            <div className="p-4 space-y-2">
              {columns.map((col, idx) => (
                <button
                  key={col}
                  onClick={() => pickColumn(col)}
                  className="w-full text-left rounded-xl border border-border p-4 hover:bg-muted/60 active:bg-muted transition-colors"
                >
                  <div className="text-xs text-muted-foreground">{t('board.storyPanel')} {idx + 1}</div>
                  <div className="text-sm font-semibold text-foreground mt-0.5">{col}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Submit sheet ── */}
      {showSubmit && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-end" onClick={() => setShowSubmit(false)}>
          <div className="w-full bg-background rounded-t-2xl border-t border-border shadow-xl max-h-[85vh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-background px-4 pt-4 pb-2 border-b border-border z-10">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-3" />
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-foreground">{t('board.submitPage')}</h2>
                <button onClick={() => setShowSubmit(false)} className="p-1 rounded-full hover:bg-muted">
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>
              {isStoryboard && columnId && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-muted-foreground">{t('board.selectedColumn')}:</span>
                  <span className="text-xs font-medium text-foreground">{columnId}</span>
                  <button onClick={() => { setShowSubmit(false); setColumnStep(true); }} className="text-xs text-primary hover:underline">{t('common.edit')}</button>
                </div>
              )}
            </div>

            <div className="p-4 space-y-4">
              <Textarea
                data-testid="board-submit-content"
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder={t('board.cardContent')}
                className="min-h-[100px] text-base"
                rows={4}
                autoFocus
              />

              {mediaUrl && (
                <div className="relative inline-block">
                  {fileCategory === 'image' && <img src={mediaUrl} alt="" className="h-24 rounded-lg object-cover" />}
                  {fileCategory === 'video' && <video src={mediaUrl} className="h-24 rounded-lg object-cover" controls={false} />}
                  {fileCategory === 'audio' && (
                    <div className="h-16 px-3 rounded-lg bg-muted flex items-center text-sm">
                      <audio src={mediaUrl} controls preload="metadata" className="max-w-[250px]" />
                    </div>
                  )}
                  {fileCategory === 'document' && (
                    <div className="h-16 px-4 rounded-lg bg-muted flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="text-lg">{getDocIcon(fileName.split('.').pop() || '')}</span>
                      <span className="truncate max-w-[200px]">{fileName}</span>
                    </div>
                  )}
                  {fileCategory === 'code' && (
                    <div className="h-16 px-4 rounded-lg bg-muted flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="text-lg">{getCodeIcon(fileName.split('.').pop() || '')}</span>
                      <span className="truncate max-w-[160px]">{fileName}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono">{getCodeLanguage(fileName.split('.').pop() || '')}</span>
                    </div>
                  )}
                  <button onClick={clearMedia} className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center"><X className="w-3 h-3" /></button>
                </div>
              )}

              <div className="flex gap-2">
                <Input value={url} onChange={e => setUrl(e.target.value)} placeholder={t('board.cardUrl')} className="flex-1" />
                <input ref={fileRef} type="file" accept={ACCEPT_ALL_MEDIA} onChange={handleUpload} className="hidden" />
                <input ref={photoRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
                <Button data-testid="board-submit-photo" variant="outline" size="sm" onClick={() => photoRef.current?.click()} disabled={uploading} className="gap-1 shrink-0">
                  🖼️ 照片
                </Button>
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading} className="gap-1 shrink-0">
                  <Paperclip className="w-4 h-4" />
                  {uploading ? t('board.uploading') : t('board.uploadFile')}
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={isRecording ? 'destructive' : countdownSeconds > 0 ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={isRecording ? stopRecording : (countdownSeconds > 0 ? cancelCountdown : startRecordingWithCountdown)}
                  disabled={uploading || submitting}
                  className="gap-1"
                >
                  {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {isRecording
                    ? t('board.stopRecording')
                    : countdownSeconds > 0
                      ? `${t('board.countdownCancel')} (${countdownSeconds})`
                      : t('board.recordAudio')}
                </Button>
                {isRecording && (
                  <span className="text-xs text-destructive">{t('board.recording')}</span>
                )}
                {!isRecording && countdownSeconds > 0 && (
                  <span className="text-xs text-muted-foreground">{t('board.recordCountdownHint')}</span>
                )}
              </div>

              {(isRecording || asrPreview) && (
                <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t('board.recordingTime')}</span>
                    <span>{formatSeconds(recordingSeconds)} / {formatSeconds(RECORDING_MAX_SECONDS)}</span>
                  </div>
                  <div className="h-9 flex items-end gap-1">
                    {waveBars.map((bar, idx) => (
                      <span
                        key={`wave-${idx}`}
                        className="flex-1 rounded-sm bg-primary/70 transition-all"
                        style={{ height: `${bar}px` }}
                      />
                    ))}
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${audioLevel}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground break-words">
                    {t('board.asrPreview')}: {asrPreview || t('board.asrListening')}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t('board.cardColor')}:</span>
                {CARD_COLORS.map(c => (
                  <button key={c} onClick={() => setColor(c)} className={`w-6 h-6 rounded-full border-2 transition-all ${color === c ? 'border-primary scale-110' : 'border-border'}`} style={{ backgroundColor: c }} />
                ))}
              </div>

              {uploading && (
                <p className="text-xs text-muted-foreground text-center">图片/文件上传中，请稍候，完成后即可提交</p>
              )}
              <Button data-testid="board-submit-btn" onClick={handleSubmit} disabled={(!content.trim() && !mediaUrl) || submitting} className="w-full h-12 text-base gap-2">
                <Send className="w-4 h-4" />
                {submitting ? t('board.submitting') : t('board.submit')}
              </Button>

              {submitted && (
                <div className="flex items-center justify-center gap-2 text-primary font-medium animate-pulse">
                  <CheckCircle2 className="w-5 h-5" /> {t('board.submitSuccess')}
                </div>
              )}
              <UploadProgressPanel
                items={uploadProgress.items}
                onRetry={(id) => uploadProgress.retryUpload(id)}
                onRemove={(id) => uploadProgress.removeItem(id)}
                onClearCompleted={() => uploadProgress.clearCompleted()}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
