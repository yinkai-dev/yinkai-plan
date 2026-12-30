import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  LogIn,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { CapacityBar } from './components/CapacityBar';
import { CloudSyncModal } from './components/CloudSyncModal';
import { FocusTimerCard } from './components/FocusTimerCard';
import { GamificationCard } from './components/GamificationCard';
import { HeatmapAndBadges } from './components/HeatmapAndBadges';
import { LocationCheckInCard } from './components/LocationCheckInCard';
import { TaskBoard } from './components/TaskBoard';
import { buildDemoState } from './core/demoData';
import {
  calculateDayCapacity,
  calculateGamificationStats,
  createEmptyDay,
  getActiveTasks,
  mergePlanState,
} from './core/engine';
import {
  loadLocalState,
  loadThemePreference,
  saveLocalState,
  saveThemePreference,
} from './services/githubSync';
import {
  getCurrentAuthUser,
  isSupabaseConfigured,
  pushPlanToSupabase,
  resolveSupabaseConfig,
  saveStoredSupabaseConfig,
  subscribeAuthState,
  subscribeSupabaseRealtime,
  syncPlanWithSupabase,
} from './services/supabaseSync';
import {
  AuthUserSummary,
  DayRecord,
  LocationCheckIn,
  MoodTag,
  PlanState,
  SupabaseProjectConfig,
  SyncStatus,
  TaskItem,
  TaskTier,
} from './types/plan';
import { formatReadableDate, getTodayKey, shiftDateKey } from './utils/date';

function createTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const todayKey = getTodayKey();
  const initialResolved = useMemo(() => resolveSupabaseConfig(), []);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [planState, setPlanState] = useState<PlanState>(() => loadLocalState());
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseProjectConfig>(
    () => initialResolved.config
  );
  const [configSource, setConfigSource] = useState<'local' | 'env' | 'none'>(
    () => initialResolved.source
  );
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => ({
    phase: isSupabaseConfigured(initialResolved.config) ? 'signed_out' : 'unconfigured',
    message: isSupabaseConfigured(initialResolved.config)
      ? '登录云端同步'
      : '连接 Supabase 云同步',
  }));

  const latestStateRef = useRef<PlanState>(planState);
  latestStateRef.current = planState;

  const authUserRef = useRef<AuthUserSummary | null>(authUser);
  authUserRef.current = authUser;

  const pushTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // 同步深浅色主题到 DOM 根属性
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
  }, [theme]);

  // 任何状态变更即时写入本地 localStorage，保障断网可用
  useEffect(() => {
    saveLocalState(planState);
  }, [planState]);

  /**
   * 与 Supabase 执行一次完整的拉取 + 确定性合并 + 必要时回写
   */
  const runCloudSync = useCallback(
    async (
      overrideUser?: AuthUserSummary | null,
      overrideConfig?: SupabaseProjectConfig
    ) => {
      const cfg = overrideConfig ?? supabaseConfig;
      const user = overrideUser !== undefined ? overrideUser : authUserRef.current;

      if (!isSupabaseConfigured(cfg)) {
        setSyncStatus({ phase: 'unconfigured', message: '连接 Supabase 云同步' });
        return;
      }
      if (!user) {
        setSyncStatus({ phase: 'signed_out', message: '登录云端同步' });
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus({ phase: 'offline', message: '离线暂存本地' });
        return;
      }

      setSyncStatus((prev) => ({ ...prev, phase: 'syncing', message: '云端同步中...' }));
      try {
        const res = await syncPlanWithSupabase(cfg, user.id, latestStateRef.current);
        setPlanState(res.state);
        setSyncStatus({
          phase: realtimeConnected ? 'realtime' : 'synced',
          message: `已同步 · ${new Date().toTimeString().slice(0, 5)}`,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch (err) {
        setSyncStatus({
          phase: 'error',
          message: err instanceof Error ? err.message : '云端同步失败',
        });
      }
    },
    [supabaseConfig, realtimeConnected]
  );

  /**
   * 防抖自动推送到 Supabase（约 800ms），兼顾实时性与请求节流
   */
  const scheduleCloudPush = useCallback(() => {
    const user = authUserRef.current;
    if (!isSupabaseConfigured(supabaseConfig) || !user) return;

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus({ phase: 'offline', message: '离线已暂存本地' });
        return;
      }
      setSyncStatus((prev) => ({ ...prev, phase: 'syncing', message: '正在保存...' }));
      try {
        await pushPlanToSupabase(supabaseConfig, user.id, latestStateRef.current);
        setSyncStatus({
          phase: realtimeConnected ? 'realtime' : 'synced',
          message: `已同步 · ${new Date().toTimeString().slice(0, 5)}`,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch (err) {
        setSyncStatus({
          phase: 'error',
          message: err instanceof Error ? err.message : '云端保存失败，点击重试',
        });
      }
    }, 800);
  }, [supabaseConfig, realtimeConnected]);

  // 1. 初始化恢复 Supabase 会话并监听账号登录/退出事件
  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig)) {
      setAuthUser(null);
      setRealtimeConnected(false);
      setSyncStatus({ phase: 'unconfigured', message: '连接 Supabase 云同步' });
      return;
    }

    let active = true;
    void getCurrentAuthUser(supabaseConfig).then((u) => {
      if (!active) return;
      setAuthUser(u);
      if (u) {
        void runCloudSync(u, supabaseConfig);
      } else {
        setSyncStatus({ phase: 'signed_out', message: '登录云端同步' });
      }
    });

    const unsubscribeAuth = subscribeAuthState(supabaseConfig, (u) => {
      if (!active) return;
      setAuthUser(u);
      if (!u) {
        setRealtimeConnected(false);
        setSyncStatus({ phase: 'signed_out', message: '登录云端同步' });
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, [supabaseConfig, runCloudSync]);

  // 2. 登录后建立 WebSocket Realtime 通道，另一台设备一改动立刻毫秒级同步合并
  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig) || !authUser) {
      setRealtimeConnected(false);
      return;
    }

    const unsubscribeRealtime = subscribeSupabaseRealtime(
      supabaseConfig,
      authUser.id,
      (incomingRemote) => {
        const merged = mergePlanState(latestStateRef.current, incomingRemote);
        if (JSON.stringify(merged) !== JSON.stringify(latestStateRef.current)) {
          setPlanState(merged);
          setSyncStatus({
            phase: 'realtime',
            message: `实时已同步 · ${new Date().toTimeString().slice(0, 5)}`,
            lastSyncedAt: new Date().toISOString(),
          });
        }
      },
      (connected) => {
        setRealtimeConnected(connected);
        if (connected) {
          setSyncStatus((prev) =>
            prev.phase === 'error' || prev.phase === 'syncing'
              ? prev
              : { ...prev, phase: 'realtime', message: '实时云同步已就绪' }
          );
        }
      }
    );

    return () => {
      unsubscribeRealtime();
    };
  }, [supabaseConfig, authUser]);

  // 3. 切回浏览器标签页或网络恢复时自动校对一次双向合并
  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState === 'visible' && authUserRef.current) {
        void runCloudSync();
      }
    };
    const handleOnline = () => {
      if (authUserRef.current) {
        void runCloudSync();
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
    };
  }, [runCloudSync]);

  /**
   * 统一状态变更入口：先即时更新本地，再触发防抖云端同步
   */
  const mutateDay = useCallback(
    (dateKey: string, updater: (day: DayRecord, now: string) => DayRecord) => {
      const now = new Date().toISOString();
      setPlanState((prev) => {
        const existing =
          prev.days[dateKey] ?? createEmptyDay(dateKey, prev.settings.defaultBudgetMinutes, now);
        const updatedDay = updater(existing, now);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: { ...updatedDay, updatedAt: now },
          },
          updatedAt: now,
        };
      });
      scheduleCloudPush();
    },
    [scheduleCloudPush]
  );

  const currentDay = useMemo(
    () =>
      planState.days[selectedDate] ??
      createEmptyDay(selectedDate, planState.settings.defaultBudgetMinutes),
    [planState.days, planState.settings.defaultBudgetMinutes, selectedDate]
  );

  const activeTasks = useMemo(() => getActiveTasks(currentDay), [currentDay]);

  const capacitySummary = useMemo(
    () => calculateDayCapacity(currentDay, planState.settings),
    [currentDay, planState.settings]
  );

  const gamificationStats = useMemo(
    () => calculateGamificationStats(planState, todayKey),
    [planState, todayKey]
  );

  // 检查昨天是否有未完成任务（仅查看今天时提示）
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const yesterdayUnfinished = useMemo(() => {
    if (selectedDate !== todayKey) return [];
    const yTasks = getActiveTasks(planState.days[yesterdayKey]);
    const todayTitles = new Set(activeTasks.map((t) => t.title));
    return yTasks.filter((t) => !t.completed && !todayTitles.has(t.title));
  }, [selectedDate, todayKey, planState.days, yesterdayKey, activeTasks]);

  const handleAddTask = (title: string, tier: TaskTier, estimateMinutes: number) => {
    mutateDay(selectedDate, (day, now) => {
      const newTask: TaskItem = {
        id: createTaskId(),
        title,
        tier,
        estimateMinutes,
        focusedMinutes: 0,
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      return { ...day, tasks: [...day.tasks, newTask] };
    });
    showToast(tier === 'core' ? '已加入核心必做底线' : '已加入弹性加分池');
  };

  const handleToggleTask = (taskId: string) => {
    const target = activeTasks.find((t) => t.id === taskId);
    const willComplete = target ? !target.completed : false;

    mutateDay(selectedDate, (day, now) => ({
      ...day,
      tasks: day.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? now : undefined,
              updatedAt: now,
            }
          : t
      ),
    }));

    if (willComplete && target) {
      const otherCoreUnfinished = activeTasks.filter(
        (t) => t.tier === 'core' && t.id !== taskId && !t.completed
      ).length;
      if (target.tier === 'core' && otherCoreUnfinished === 0) {
        showToast('今日核心底线全部守住！成功防止破窗 +30 XP');
      } else {
        showToast(target.tier === 'core' ? '核心任务完成 +25 XP' : '弹性加分达成 +15 XP');
      }
    }
  };

  const handleSwitchTier = (taskId: string) => {
    mutateDay(selectedDate, (day, now) => ({
      ...day,
      tasks: day.tasks.map((t) =>
        t.id === taskId
          ? { ...t, tier: t.tier === 'core' ? 'bonus' : 'core', updatedAt: now }
          : t
      ),
    }));
    showToast('已调整任务层级以优化今日余量');
  };

  const handlePostponeTask = (taskId: string) => {
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    const tomorrowKey = shiftDateKey(selectedDate, 1);
    const now = new Date().toISOString();

    setPlanState((prev) => {
      const curDay =
        prev.days[selectedDate] ?? createEmptyDay(selectedDate, prev.settings.defaultBudgetMinutes, now);
      const nextDay =
        prev.days[tomorrowKey] ?? createEmptyDay(tomorrowKey, prev.settings.defaultBudgetMinutes, now);

      const movedTask: TaskItem = {
        ...task,
        id: createTaskId(),
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };

      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...curDay,
            tasks: curDay.tasks.map((t) =>
              t.id === taskId ? { ...t, deleted: true, updatedAt: now } : t
            ),
            updatedAt: now,
          },
          [tomorrowKey]: {
            ...nextDay,
            tasks: [...nextDay.tasks, movedTask],
            updatedAt: now,
          },
        },
        updatedAt: now,
      };
    });
    scheduleCloudPush();
    showToast(`已将「${task.title}」顺延至明天，守住今日余量`);
  };

  const handleDeleteTask = (taskId: string) => {
    mutateDay(selectedDate, (day, now) => ({
      ...day,
      tasks: day.tasks.map((t) =>
        t.id === taskId ? { ...t, deleted: true, updatedAt: now } : t
      ),
    }));
  };

  const handleCarryOverYesterday = (asTier: TaskTier) => {
    if (yesterdayUnfinished.length === 0) return;
    mutateDay(todayKey, (day, now) => {
      const carried: TaskItem[] = yesterdayUnfinished.map((t) => ({
        id: createTaskId(),
        title: t.title,
        tier: asTier,
        estimateMinutes: t.estimateMinutes,
        focusedMinutes: 0,
        completed: false,
        createdAt: now,
        updatedAt: now,
      }));
      return { ...day, tasks: [...day.tasks, ...carried] };
    });
    showToast(`已将昨日 ${yesterdayUnfinished.length} 项任务平滑带入今日`);
  };

  const handleSaveCheckIn = (checkIn: LocationCheckIn) => {
    mutateDay(selectedDate, (day) => ({
      ...day,
      checkIn,
    }));
    showToast(
      checkIn.location === 'library'
        ? '图书馆出征通行证已激活，开启高效专注'
        : '今日专注阵地已更新'
    );
  };

  const handleRecordFocusMinutes = useCallback(
    (taskId: string, minutes: number) => {
      mutateDay(selectedDate, (day, now) => ({
        ...day,
        tasks: day.tasks.map((t) =>
          t.id === taskId
            ? { ...t, focusedMinutes: (t.focusedMinutes || 0) + minutes, updatedAt: now }
            : t
        ),
      }));
      showToast(`已累计 ${minutes} 分钟专注时长`);
    },
    [mutateDay, selectedDate, showToast]
  );

  const handleUpdateReflection = (reflection: string, mood?: MoodTag) => {
    mutateDay(selectedDate, (day) => ({
      ...day,
      reflection,
      mood,
    }));
  };

  const handleChangeBudget = (nextBudgetMinutes: number) => {
    mutateDay(selectedDate, (day) => ({
      ...day,
      budgetMinutes: nextBudgetMinutes,
    }));
  };

  const handleSaveSupabaseConfig = (nextConfig: SupabaseProjectConfig) => {
    setSupabaseConfig(nextConfig);
    setConfigSource('local');
    saveStoredSupabaseConfig(nextConfig);
  };

  const handleAuthSuccess = async (signedInUser: AuthUserSummary) => {
    setAuthUser(signedInUser);
    await runCloudSync(signedInUser, supabaseConfig);
  };

  const handleSignedOut = () => {
    setAuthUser(null);
    setRealtimeConnected(false);
    setSyncStatus({ phase: 'signed_out', message: '登录云端同步' });
  };

  const handleImportStateJson = (imported: PlanState) => {
    setPlanState((prev) => mergePlanState(prev, imported));
    scheduleCloudPush();
    showToast('已成功合并导入数据');
  };

  const handleLoadDemoData = () => {
    const demo = buildDemoState(todayKey);
    setPlanState(demo);
    setSelectedDate(todayKey);
    scheduleCloudPush();
    showToast('已载入示例计划与图书馆热力图数据');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <BrandMark size={36} />
          </div>
          <div>
            <h1 className="brand-title">Yinkai Plan</h1>
            <p className="brand-subtitle">余量节奏 · 防破窗 · 与人群同行</p>
          </div>
        </div>

        <div className="date-nav" aria-label="日期切换">
          <button
            type="button"
            className="date-nav-btn"
            onClick={() => setSelectedDate((d) => shiftDateKey(d, -1))}
            title="前一天"
          >
            <ChevronLeft size={16} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="date-label-btn"
            onClick={() => setSelectedDate(todayKey)}
            title="点击回到今天"
          >
            <Calendar size={14} strokeWidth={1.8} style={{ color: 'var(--terracotta)' }} />
            {formatReadableDate(selectedDate, todayKey)}
          </button>
          <button
            type="button"
            className="date-nav-btn"
            onClick={() => setSelectedDate((d) => shiftDateKey(d, 1))}
            title="后一天"
          >
            <ChevronRight size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`sync-pill ${syncStatus.phase}`}
            onClick={() => {
              if (authUser && isSupabaseConfigured(supabaseConfig)) {
                void runCloudSync();
              } else {
                setSettingsOpen(true);
              }
            }}
            title={
              authUser
                ? `已登录 ${authUser.email}，点击立刻双向同步`
                : '登录 Supabase 云账号实现多端毫秒级实时同步'
            }
          >
            {syncStatus.phase === 'syncing' ? (
              <RefreshCw size={13} className="spin" />
            ) : syncStatus.phase === 'offline' || syncStatus.phase === 'unconfigured' ? (
              <CloudOff size={13} strokeWidth={1.8} />
            ) : syncStatus.phase === 'signed_out' ? (
              <LogIn size={13} strokeWidth={1.8} />
            ) : (
              <span className="status-dot" aria-hidden="true" />
            )}
            <span>{syncStatus.message}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="云端账号登录、Supabase 配置与数据备份"
            aria-label="打开同步设置"
          >
            <Settings size={15} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? '切换到深炭护眼模式' : '切换到暖纸浅色模式'}
            aria-label="切换主题"
          >
            {theme === 'light' ? <Moon size={15} strokeWidth={1.8} /> : <Sun size={15} strokeWidth={1.8} />}
          </button>
        </div>
      </header>

      <main className="main-grid">
        <div className="column-stack">
          <CapacityBar
            summary={capacitySummary}
            bufferRatio={planState.settings.bufferRatio}
            onChangeBudget={handleChangeBudget}
          />

          <TaskBoard
            tasks={activeTasks}
            yesterdayUnfinishedCount={yesterdayUnfinished.length}
            activeTimerTaskId={activeTimerTaskId}
            reflection={currentDay.reflection ?? ''}
            mood={currentDay.mood}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onSwitchTier={handleSwitchTier}
            onPostponeTask={handlePostponeTask}
            onDeleteTask={handleDeleteTask}
            onStartFocusTask={(id) => {
              setActiveTimerTaskId(id);
              showToast('已绑定到右侧专注节奏舱，点击开始专注即可');
            }}
            onCarryOverYesterday={handleCarryOverYesterday}
            onUpdateReflection={handleUpdateReflection}
          />
        </div>

        <aside className="column-stack">
          <LocationCheckInCard
            checkIn={currentDay.checkIn}
            recent30PublicDays={gamificationStats.recent30PublicDays}
            totalLibraryDays={gamificationStats.libraryDays}
            onSaveCheckIn={handleSaveCheckIn}
          />

          <FocusTimerCard
            tasks={activeTasks}
            selectedTaskId={activeTimerTaskId}
            onSelectTask={setActiveTimerTaskId}
            onRecordFocusMinutes={handleRecordFocusMinutes}
          />

          <GamificationCard stats={gamificationStats} />
        </aside>
      </main>

      <HeatmapAndBadges
        stats={gamificationStats}
        selectedDate={selectedDate}
        onSelectDate={(dk) => setSelectedDate(dk)}
      />

      <CloudSyncModal
        open={settingsOpen}
        config={supabaseConfig}
        configSource={configSource}
        user={authUser}
        realtimeConnected={realtimeConnected}
        state={planState}
        onClose={() => setSettingsOpen(false)}
        onSaveConfig={handleSaveSupabaseConfig}
        onAuthSuccess={handleAuthSuccess}
        onSignedOut={handleSignedOut}
        onManualSync={() => runCloudSync()}
        onImportStateJson={handleImportStateJson}
        onLoadDemoData={handleLoadDemoData}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
