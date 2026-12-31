import { useEffect, useRef, useState, Suspense } from 'react';
import { StudentProvider, useStudents } from '@/contexts/StudentContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import StudentSidebar from '@/components/StudentSidebar';
import TabNavigation, { TabId } from '@/components/TabNavigation';
import RandomPicker from '@/components/RandomPicker';
import SettingsPanel from '@/components/SettingsPanel';
import WeChatBanner from '@/components/WeChatBanner';
import ClassLibrary from '@/components/ClassLibrary';
import LanguageSelector from '@/components/LanguageSelector';
import { Link } from '@tanstack/react-router';
import { lazyRetry } from '@/lib/lazy-retry';
// Lazy-load heavy non-default tab panels to improve LCP on the landing route.
// The default 'random' tab uses RandomPicker (eager) so first paint is unaffected.
const TeamworkPanel = lazyRetry(() => import('@/components/TeamworkPanel'));
const SeatChart = lazyRetry(() => import('@/components/SeatChart'));
const ToolkitPanel = lazyRetry(() => import('@/components/ToolkitPanel'));
const BoardPanel = lazyRetry(() => import('@/components/BoardPanel'));
const QuizPanel = lazyRetry(() => import('@/components/QuizPanel'));
const AchievementPanel = lazyRetry(() => import('@/components/AchievementPanel'));
const TeacherCommunity = lazyRetry(() => import('@/components/TeacherCommunity'));
const StoryboardPanel = lazyRetry(() => import('@/components/StoryboardPanel'));
const PPTPanel = lazyRetry(() => import('@/components/PPTPanel'));
const VisualizationPanel = lazyRetry(() => import('@/components/VisualizationPanel'));
const VocabPanel = lazyRetry(() => import('@/components/VocabPanel'));
import { LogIn, ClipboardList, Upload, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from '@/lib/router-compat';
import { useAIQuota } from '@/hooks/useAIQuota';
import { useAIOrderNotifier } from '@/hooks/useAIOrderNotifier';
import RechargeDialog from '@/components/RechargeDialog';

const AIQuotaBadge = () => {
  const { remaining, limit, purchasedRemaining, purchasedExpiresAt, loading, refreshPurchased } = useAIQuota();
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const navigate = useNavigate();
  useAIOrderNotifier(() => { void refreshPurchased(); });
  if (loading) return null;
  const unlimited = limit === -1;
  const freeLabel = unlimited ? '∞' : `${remaining}/${limit}`;
  return (
    <>
      <span
        className="text-xs text-muted-foreground font-light hidden sm:inline"
        title={
          unlimited
            ? 'AI 次数：无限制'
            : `今日免费剩余 ${remaining}/${limit} 次${purchasedRemaining > 0 ? ` · 总次数余额 ${purchasedRemaining} 次（${purchasedExpiresAt ? `${purchasedExpiresAt} 到期` : '永不过期'}）` : ''}`
        }
      >
        · AI 剩余 {freeLabel}
        {purchasedRemaining > 0 && <span className="text-primary"> +{purchasedRemaining}</span>}
      </span>
      <button
        type="button"
        onClick={() => setRechargeOpen(true)}
        className="text-xs text-primary hover:underline font-light"
        title="充值 AI 算力"
      >
        充值
      </button>
      <button
        type="button"
        onClick={() => navigate('/my-recharge-orders')}
        className="text-xs text-muted-foreground hover:text-foreground hover:underline font-light hidden sm:inline"
        title="查看我的充值订单"
      >
        订单
      </button>
      <RechargeDialog
        open={rechargeOpen}
        onOpenChange={setRechargeOpen}
        onOrderSubmitted={() => { void refreshPurchased(); }}
      />
    </>
  );
};

const PanelFallback = () => (
  <div className="flex items-center justify-center h-full min-h-[300px] text-sm text-muted-foreground">
    <div className="w-6 h-6 rounded-full border-2 border-muted border-t-primary animate-spin" />
  </div>
);

const EmptyRosterAction = ({ onOpen }: { onOpen: () => void }) => {
  const { students } = useStudents();
  if (students.length > 0) return null;
  return (
    <div className="px-4 pt-4 lg:hidden">
      <Button variant="outline" onClick={onOpen} className="max-w-full whitespace-normal h-auto min-h-10">
        <Upload className="w-4 h-4 shrink-0" /> 导入 / 粘贴学生名单
      </Button>
    </div>
  );
};

const Index = () => {
  const { user, approvalStatus, isAdmin, nickname } = useAuth();
  const { t } = useLanguage();
  const isApproved = user && approvalStatus === 'approved';
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabId>('random');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarMode, setSidebarMode] = useState<'list' | 'library'>('list');
  const [sidebarModeTransitioning, setSidebarModeTransitioning] = useState(false);
  const [sidebarModeEntering, setSidebarModeEntering] = useState(false);
  const [sidebarTransitionDirection, setSidebarTransitionDirection] = useState<'to-library' | 'to-list'>('to-library');
  const modeTimerRef = useRef<number | null>(null);
  const enterFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (modeTimerRef.current !== null) {
        window.clearTimeout(modeTimerRef.current);
      }
      if (enterFrameRef.current !== null) {
        window.cancelAnimationFrame(enterFrameRef.current);
      }
    };
  }, []);

  const switchSidebarMode = (nextMode: 'list' | 'library') => {
    if (sidebarMode === nextMode) return;

    if (modeTimerRef.current !== null) {
      window.clearTimeout(modeTimerRef.current);
    }
    if (enterFrameRef.current !== null) {
      window.cancelAnimationFrame(enterFrameRef.current);
    }

    setSidebarTransitionDirection(nextMode === 'library' ? 'to-library' : 'to-list');

    setSidebarModeTransitioning(true);
    modeTimerRef.current = window.setTimeout(() => {
      setSidebarMode(nextMode);
      setSidebarModeEntering(true);

      enterFrameRef.current = window.requestAnimationFrame(() => {
        setSidebarModeEntering(false);
        enterFrameRef.current = null;
      });

      setSidebarModeTransitioning(false);
      modeTimerRef.current = null;
    }, 150);
  };

  const handleTabChange = (tab: TabId) => {
    setActiveTab(tab);
    // Keep collapse state stable across tabs; only normalize mode for consistency.
    setSidebarMode('list');
    setSidebarModeTransitioning(false);
    setSidebarModeEntering(false);
    setSidebarOpen(false);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'random': return <RandomPicker />;
      case 'teamwork': return <TeamworkPanel />;
      case 'seats': return <SeatChart />;
      case 'board': return <BoardPanel />;
      case 'quiz': return <QuizPanel />;
      case 'sketch': return <StoryboardPanel />;
      case 'ppt': return <PPTPanel />;
      case 'visual': return <VisualizationPanel />;
      case 'achieve': return <AchievementPanel />;
      case 'community': return <TeacherCommunity />;
      case 'vocab': return <VocabPanel />;
      case 'toolkit': return <ToolkitPanel />;
    }
  };
  return (
    <ThemeProvider>
      <StudentProvider>
        <div className={`app-shell-safe flex flex-col min-h-[100dvh] lg:h-[100dvh] bg-surface lg:overflow-hidden ${activeTab === 'seats' ? 'seat-workspace-shell' : ''}`}>
          <WeChatBanner />

          {/* Header */}
          <header className="app-header-safe sticky top-0 z-30 lg:static flex flex-wrap items-center justify-between px-3 sm:px-4 py-0 bg-card border-b border-border">
            <h1 className="sr-only">教创搭子 TeacherMate — 教师智能教学辅助平台：随机点名、座位编排、小组管理、互动签到、白板协作、AI 测验生成</h1>
            <div className="flex items-center gap-2 sm:gap-3">
              <picture>
                <source srcSet="/logo.webp" type="image/webp" />
                <img src="/logo.png" alt="教创搭子 TeacherMate 平台 Logo" width="160" height="56" decoding="async" fetchPriority="high" className="h-14 w-auto transition-[filter] duration-300" style={{ filter: 'hue-rotate(var(--logo-hue-rotate, 0deg))' }} />
              </picture>
              <span className="text-xs sm:text-sm text-muted-foreground font-light hidden sm:inline">
                {isApproved && nickname ? `--${nickname}| 的课堂创新平台` : t('app.subtitle')}
              </span>
              {isApproved && <AIQuotaBadge />}
            </div>
            <div className="flex items-center gap-1">
              {/* Mobile sidebar toggle */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setSidebarMode('list'); setSidebarCollapsed(false); setSidebarOpen(!sidebarOpen); }}
                className="lg:hidden gap-1 px-2 text-foreground"
                aria-label="打开学生名单侧边栏"
                aria-expanded={sidebarOpen}
                title="学生名单"
              >
                <ClipboardList className="w-4 h-4" aria-hidden="true" /> 名单
              </Button>
              {/* Auth button */}
              {isApproved && (
                <button
                  onClick={() => navigate('/pages')}
                  className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground"
                  title="Page 发布"
                  aria-label="进入 Page 发布管理"
                >
                  <span aria-hidden="true">🌐</span>
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => navigate('/admin')}
                  className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground"
                  title={t('header.admin')}
                  aria-label={t('header.admin')}
                >
                  <span aria-hidden="true">🛡️</span>
                </button>
              )}
              {user ? (
                <span className="text-xs text-muted-foreground hidden sm:inline mr-1 truncate max-w-[120px]">
                  {user.email}
                </span>
              ) : (
                <button
                  onClick={() => navigate('/auth')}
                  className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground"
                  title={t('header.login')}
                  aria-label={t('header.login')}
                >
                  <LogIn className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
              <SettingsPanel />
              <Link
                to="/guide"
                title="官方用户指南（中文版）"
                aria-label="官方用户指南"
                className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground flex items-center gap-1.5 shrink-0 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <BookOpen className="w-5 h-5" aria-hidden="true" />
                <span className="text-xs hidden sm:inline">用户指南</span>
              </Link>
              <LanguageSelector />
            </div>
          </header>


          {/* Tab Navigation */}
          <TabNavigation activeTab={activeTab} onTabChange={handleTabChange} isLoggedIn={!!isApproved} userEmail={user?.email} />

          {/* Main Content */}
          <div className="flex flex-1 min-h-0 lg:overflow-hidden relative">
            {/* Mobile sidebar overlay */}
            {sidebarOpen && (
              <div className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />
            )}

            {/* Sidebar area */}
            {true ? (
              <div className={`
                app-sidebar-safe roster-drawer fixed top-0 left-0 lg:relative lg:top-auto lg:left-auto z-50 lg:z-auto lg:h-full min-h-0
                transition-transform duration-300 ease-in-out
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
              `}>
                <div
                  className={`h-full min-h-0 flex flex-col transition-all duration-150 ease-out will-change-transform ${
                    sidebarModeTransitioning
                      ? sidebarTransitionDirection === 'to-library'
                        ? 'opacity-0 -translate-x-2'
                        : 'opacity-0 translate-x-2'
                      : sidebarModeEntering
                        ? sidebarTransitionDirection === 'to-library'
                          ? 'opacity-0 translate-x-2'
                          : 'opacity-0 -translate-x-2'
                        : 'opacity-100 translate-x-0'
                  }`}
                >
                  {isApproved && sidebarMode === 'library' ? (
                    <div className="h-full min-h-0 flex flex-col w-[min(100vw,500px)] max-w-[100vw] lg:w-[560px] lg:max-w-[560px]">
                      <ClassLibrary onBackToList={() => switchSidebarMode('list')} />
                    </div>
                  ) : (
                    <StudentSidebar
                      onClose={() => setSidebarOpen(false)}
                      collapsed={sidebarCollapsed}
                      onToggleCollapse={() => setSidebarCollapsed(c => !c)}
                      onOpenLibrary={isApproved ? () => switchSidebarMode('library') : undefined}
                    />
                  )}
                </div>
              </div>
            ) : null}

            <div className="app-content-safe flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto overflow-x-hidden transition-[width] duration-150 ease-out">
              {['random', 'teamwork', 'seats'].includes(activeTab) && <EmptyRosterAction onOpen={() => { setSidebarMode('list'); setSidebarCollapsed(false); setSidebarOpen(true); }} />}
              {/* 积分面板后，工具箱前插入社区 */}
              <Suspense fallback={<PanelFallback />}>{renderContent()}</Suspense>
            </div>
          </div>
        </div>
      </StudentProvider>
    </ThemeProvider>
  );
};

export default Index;
