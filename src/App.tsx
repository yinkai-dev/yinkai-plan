import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Library,
  MapPin,
  PanelLeft,
  Pause,
  RefreshCw,
  Repeat,
  Settings,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { CapacityBar } from './components/CapacityBar';
import { AppearanceMode, CloudSyncModal } from './components/CloudSyncModal';
import { EveningHandoffCard } from './components/EveningHandoffCard';
import { FirstActionCard } from './components/FirstActionCard';
import { FocusTimerCard } from './components/FocusTimerCard';
import { GamificationCard } from './components/GamificationCard';
import { HeatmapAndBadges } from './components/HeatmapAndBadges';
import { LocationCheckInCard } from './components/LocationCheckInCard';
import { ProtocolsView } from './components/ProtocolsView';
import { ReflectionCard } from './components/ReflectionCard';
import { TaskBoard } from './components/TaskBoard';
import { buildDemoState } from './core/demoData';
import {
  calculateDayCapacity,
  calculateGamificationStats,
  createEmptyDay,
  createStarterProtocols,
  DEFAULT_ENV_CHECKLIST,
  getActiveFrictionLogs,
  getActiveProtocols,
  getActiveTasks,
  LOCATION_META,
  mergePlanState,
} from './core/engine';
import {
  bindFocusTimerTask,
  FOCUS_TIMER_STORAGE_KEY,
  FocusTimerMode,
  FocusTimerState,
  FocusTimerTaskRef,
  formatTimerClock,
  getTimerDisplaySeconds,
  getTimerElapsedSeconds,
  isFocusTimerCompleted,
  loadFocusTimerState,
  pauseFocusTimer,
  resetFocusTimer,
  saveFocusTimerState,
  settleFocusTimer,
  startFocusTimer,
  switchFocusTimerMode,
} from './core/focusTimer';
import { loadLocalState, saveLocalState } from './services/githubSync';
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
  DecisionProtocol,
  EnvChecklist,
  FrictionLogItem,
  LocationCheckIn,
  MoodTag,
  PlanState,
  ProtocolCategory,
  SupabaseProjectConfig,
  SyncStatus,
  TaskItem,
  TaskTier,
} from './types/plan';
import { formatReadableDate, getTodayKey, shiftDateKey } from './utils/date';

type NavSection = 'today' | 'focus' | 'protocols' | 'insights';

const APPEARANCE_KEY = 'yinkai_plan_appearance_v2';
const DEFAULT_DOCUMENT_TITLE = 'Yinkai Plan · 余量计划与图书馆出征舱';

function loadAppearance(): AppearanceMode {
  try {
    const v = localStorage.getItem(APPEARANCE_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    // ignore
  }
  return 'system';
}

function createTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const todayKey = getTodayKey();
  const initialResolved = useMemo(() => resolveSupabaseConfig(), []);

  const [section, setSection] = useState<NavSection>('today');
  const [workMode, setWorkMode] = useState<'plan' | 'execute'>('plan');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  const [appearance, setAppearance] = useState<AppearanceMode>(() => loadAppearance());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timerState, setTimerState] = useState<FocusTimerState>(() => loadFocusTimerState());
  const [timerNowMs, setTimerNowMs] = useState<number>(() => Date.now());
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(
    () => loadFocusTimerState().taskId
  );
  const [toast, setToast] = useState<string | null>(null);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => ({
    phase: isSupabaseConfigured(initialResolved.config) ? 'signed_out' : 'unconfigured',
    message: isSupabaseConfigured(initialResolved.config) ? '登录同步' : '连接云同步',
  }));

  const latestStateRef = useRef<PlanState>(planState);
  latestStateRef.current = planState;

  const authUserRef = useRef<AuthUserSummary | null>(authUser);
  authUserRef.current = authUser;

  const realtimeConnectedRef = useRef(realtimeConnected);
  realtimeConnectedRef.current = realtimeConnected;

  const isSyncingRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  const lastSettledRunRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // 遵循 dark-mode.md：默认跟随系统外观，仅用户手动选择浅色/深色时覆写 data-theme
  useEffect(() => {
    if (appearance === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', appearance);
    }
    try {
      localStorage.setItem(APPEARANCE_KEY, appearance);
    } catch {
      // ignore
    }
  }, [appearance]);

  // Local-First：任何改动即时持久化本地
  useEffect(() => {
    saveLocalState(planState);
  }, [planState]);

  // 专注计时器状态持久化到本地，刷新页面、切换应用或浏览器休眠后均不会丢失进度
  useEffect(() => {
    saveFocusTimerState(timerState);
  }, [timerState]);

  // 同设备多标签页同步计时器状态
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== FOCUS_TIMER_STORAGE_KEY) return;
      setTimerState(loadFocusTimerState());
      setTimerNowMs(Date.now());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // 运行期间按真实墙钟刷新，切回标签页 / 窗口聚焦 / 恢复前台时立即校准
  useEffect(() => {
    if (!timerState.running) return;
    const syncClock = () => setTimerNowMs(Date.now());
    syncClock();

    const intervalId = window.setInterval(syncClock, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
    };
  }, [timerState.running]);

  const runCloudSync = useCallback(
    async (
      overrideUser?: AuthUserSummary | null,
      overrideConfig?: SupabaseProjectConfig,
      options?: { showSpinner?: boolean }
    ) => {
      const cfg = overrideConfig ?? supabaseConfig;
      const user = overrideUser !== undefined ? overrideUser : authUserRef.current;

      if (!isSupabaseConfigured(cfg)) {
        setSyncStatus({ phase: 'unconfigured', message: '连接云同步' });
        return;
      }
      if (!user) {
        setSyncStatus({ phase: 'signed_out', message: '登录同步' });
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus({ phase: 'offline', message: '离线暂存' });
        return;
      }
      if (isSyncingRef.current) return;

      isSyncingRef.current = true;
      if (options?.showSpinner) {
        setSyncStatus((prev) => ({ ...prev, phase: 'syncing', message: '同步中...' }));
      }
      try {
        const res = await syncPlanWithSupabase(cfg, user.id, latestStateRef.current);
        if (JSON.stringify(res.state) !== JSON.stringify(latestStateRef.current)) {
          setPlanState(res.state);
        }
        setSyncStatus({
          phase: realtimeConnectedRef.current ? 'realtime' : 'synced',
          message: `已同步 · ${new Date().toTimeString().slice(0, 5)}`,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch (err) {
        setSyncStatus({
          phase: 'error',
          message: err instanceof Error ? err.message : '同步失败',
        });
      } finally {
        isSyncingRef.current = false;
      }
    },
    [supabaseConfig]
  );

  const scheduleCloudPush = useCallback(() => {
    const user = authUserRef.current;
    if (!isSupabaseConfigured(supabaseConfig) || !user) return;

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus({ phase: 'offline', message: '离线暂存' });
        return;
      }
      if (isSyncingRef.current) return;

      isSyncingRef.current = true;
      try {
        await pushPlanToSupabase(supabaseConfig, user.id, latestStateRef.current);
        setSyncStatus({
          phase: realtimeConnectedRef.current ? 'realtime' : 'synced',
          message: `已同步 · ${new Date().toTimeString().slice(0, 5)}`,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch (err) {
        setSyncStatus({
          phase: 'error',
          message: err instanceof Error ? err.message : '云端保存失败',
        });
      } finally {
        isSyncingRef.current = false;
      }
    }, 900);
  }, [supabaseConfig]);

  // 1. 仅随 Supabase 配置变更初始化一次会话监听（避免 authUser 对象引用变动造成重连循环）
  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig)) {
      setAuthUser(null);
      setRealtimeConnected(false);
      setSyncStatus({ phase: 'unconfigured', message: '连接云同步' });
      return;
    }

    let active = true;
    void getCurrentAuthUser(supabaseConfig).then((u) => {
      if (!active) return;
      setAuthUser((prev) => (prev?.id === u?.id && prev?.email === u?.email ? prev : u));
      if (u) {
        void runCloudSync(u, supabaseConfig, { showSpinner: false });
      } else {
        setSyncStatus({ phase: 'signed_out', message: '登录同步' });
      }
    });

    const unsubscribeAuth = subscribeAuthState(supabaseConfig, (u) => {
      if (!active) return;
      setAuthUser((prev) => (prev?.id === u?.id && prev?.email === u?.email ? prev : u));
      if (!u) {
        setRealtimeConnected(false);
        setSyncStatus({ phase: 'signed_out', message: '登录同步' });
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, [supabaseConfig, runCloudSync]);

  // 2. 按稳定的 authUser.id 建立 Realtime 通道，杜绝反复断连重连
  const authUserId = authUser?.id ?? null;
  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig) || !authUserId) {
      setRealtimeConnected(false);
      return;
    }

    const unsubscribeRealtime = subscribeSupabaseRealtime(
      supabaseConfig,
      authUserId,
      (incomingRemote) => {
        const merged = mergePlanState(latestStateRef.current, incomingRemote);
        if (JSON.stringify(merged) !== JSON.stringify(latestStateRef.current)) {
          setPlanState(merged);
          setSyncStatus({
            phase: 'realtime',
            message: `已同步 · ${new Date().toTimeString().slice(0, 5)}`,
            lastSyncedAt: new Date().toISOString(),
          });
        }
      },
      (connected) => {
        setRealtimeConnected(connected);
        if (connected) {
          setSyncStatus((prev) =>
            prev.phase === 'error' || prev.phase === 'syncing' || prev.phase === 'synced'
              ? prev
              : { ...prev, phase: 'realtime', message: '已同步 · 实时就绪' }
          );
        }
      }
    );

    return () => {
      unsubscribeRealtime();
    };
  }, [supabaseConfig, authUserId]);

  // 3. 切回标签页或重连网络时静默双向同步一次（不闪转圈）
  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState === 'visible' && authUserRef.current) {
        void runCloudSync(undefined, undefined, { showSpinner: false });
      }
    };
    const handleOnline = () => {
      if (authUserRef.current) {
        void runCloudSync(undefined, undefined, { showSpinner: false });
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
    };
  }, [runCloudSync]);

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

  const activeProtocols = useMemo(() => getActiveProtocols(planState), [planState]);
  const activeFrictionLogs = useMemo(() => getActiveFrictionLogs(planState), [planState]);

  const tomorrowKey = shiftDateKey(selectedDate, 1);
  const tomorrowDay = planState.days[tomorrowKey];
  const tomorrowCoreCount = useMemo(
    () => getActiveTasks(tomorrowDay).filter((t) => t.tier === 'core').length,
    [tomorrowDay]
  );

  const nextCoreTask = useMemo(
    () => activeTasks.find((t) => t.tier === 'core' && !t.completed) ?? null,
    [activeTasks]
  );
  const remainingCoreCount = useMemo(
    () => activeTasks.filter((t) => t.tier === 'core' && !t.completed).length,
    [activeTasks]
  );
  const fallbackProtocol = useMemo(
    () => activeProtocols.find((p) => p.active && p.category === 'fallback'),
    [activeProtocols]
  );

  const capacitySummary = useMemo(
    () => calculateDayCapacity(currentDay, planState.settings),
    [currentDay, planState.settings]
  );

  const gamificationStats = useMemo(
    () => calculateGamificationStats(planState, todayKey),
    [planState, todayKey]
  );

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
        showToast('今日核心底线已全部守住，成功防止破窗 +30 XP');
      } else {
        showToast(target.tier === 'core' ? '核心任务完成 +25 XP' : '弹性加分完成 +15 XP');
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
    showToast('已调整任务层级');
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
    showToast(`已将「${task.title}」顺延至明天`);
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
    showToast(`已将昨日 ${yesterdayUnfinished.length} 项任务带入今日`);
  };

  const handleSaveCheckIn = (checkIn: LocationCheckIn) => {
    mutateDay(selectedDate, (day) => ({
      ...day,
      checkIn,
    }));
    showToast(
      checkIn.location === 'library'
        ? '图书馆出征打卡成功，开启专注状态'
        : '今日专注阵地已更新'
    );
  };

  const handleRecordFocusMinutes = useCallback(
    (taskId: string, minutes: number, targetDateKey?: string, customToast?: string) => {
      const dateKey = targetDateKey ?? selectedDate;
      mutateDay(dateKey, (day, now) => ({
        ...day,
        tasks: day.tasks.map((t) =>
          t.id === taskId
            ? { ...t, focusedMinutes: (t.focusedMinutes || 0) + minutes, updatedAt: now }
            : t
        ),
      }));
      showToast(customToast ?? `已累计 ${minutes} 分钟专注时长`);
    },
    [mutateDay, selectedDate, showToast]
  );

  const defaultTimerTaskRef = useMemo<FocusTimerTaskRef | null>(() => {
    const unfinished = activeTasks.filter((t) => !t.completed);
    const task =
      activeTasks.find((t) => t.id === activeTimerTaskId) ??
      unfinished[0] ??
      activeTasks[0] ??
      null;
    if (!task) return null;
    return { id: task.id, title: task.title, dateKey: selectedDate };
  }, [activeTasks, activeTimerTaskId, selectedDate]);

  const timerDisplaySeconds = getTimerDisplaySeconds(timerState, timerNowMs);
  const timerElapsedSeconds = getTimerElapsedSeconds(timerState, timerNowMs);
  const timerHasProgress = timerState.running || timerElapsedSeconds > 0;
  const timerClockLabel = formatTimerClock(timerDisplaySeconds);

  // 倒计时自然走完（包含后台休眠或关闭网页后重开场景）：幂等自动结算入账
  useEffect(() => {
    if (!isFocusTimerCompleted(timerState, timerNowMs)) return;
    if (
      timerState.startedAtMs !== null &&
      lastSettledRunRef.current === timerState.startedAtMs
    ) {
      return;
    }
    lastSettledRunRef.current = timerState.startedAtMs;

    const settled = settleFocusTimer(timerState, timerNowMs, {
      autoComplete: true,
      fallbackTask: defaultTimerTaskRef,
    });
    setTimerState(settled.nextState);
    if (settled.taskId) {
      handleRecordFocusMinutes(
        settled.taskId,
        settled.settledMinutes,
        settled.taskDateKey ?? selectedDate,
        settled.nextState.lastCompletedMsg
      );
    } else {
      showToast(settled.nextState.lastCompletedMsg);
    }
  }, [
    timerState,
    timerNowMs,
    defaultTimerTaskRef,
    handleRecordFocusMinutes,
    selectedDate,
    showToast,
  ]);

  // 计时进行中在浏览器标签页标题显示实时剩余/已用时间
  useEffect(() => {
    if (timerState.running) {
      document.title = `${timerClockLabel} · 专注中 · Yinkai Plan`;
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [timerState.running, timerClockLabel]);

  const handleSelectTimerTask = useCallback(
    (taskId: string | null) => {
      setActiveTimerTaskId(taskId);
      const matched = taskId ? activeTasks.find((t) => t.id === taskId) ?? null : null;
      setTimerState((prev) =>
        bindFocusTimerTask(
          prev,
          matched ? { id: matched.id, title: matched.title, dateKey: selectedDate } : null
        )
      );
    },
    [activeTasks, selectedDate]
  );

  const handleChangeTimerMode = useCallback((nextMode: FocusTimerMode) => {
    setTimerState((prev) => switchFocusTimerMode(prev, nextMode));
    setTimerNowMs(Date.now());
  }, []);

  const handleToggleTimerRun = useCallback(() => {
    const now = Date.now();
    setTimerNowMs(now);
    setTimerState((prev) => {
      if (prev.running) {
        return pauseFocusTimer(prev, now);
      }
      const existingTaskRef: FocusTimerTaskRef | null =
        prev.accumulatedMs > 0 && prev.taskId && prev.taskDateKey
          ? {
              id: prev.taskId,
              title: prev.taskTitle ?? '专注任务',
              dateKey: prev.taskDateKey,
            }
          : null;
      return startFocusTimer(prev, now, existingTaskRef ?? defaultTimerTaskRef);
    });
  }, [defaultTimerTaskRef]);

  const handleSettleTimerNow = useCallback(() => {
    const now = Date.now();
    setTimerNowMs(now);
    const settled = settleFocusTimer(timerState, now, {
      autoComplete: false,
      fallbackTask: defaultTimerTaskRef,
    });
    setTimerState(settled.nextState);
    if (settled.taskId) {
      handleRecordFocusMinutes(
        settled.taskId,
        settled.settledMinutes,
        settled.taskDateKey ?? selectedDate,
        settled.nextState.lastCompletedMsg
      );
    } else {
      showToast(settled.nextState.lastCompletedMsg);
    }
  }, [timerState, defaultTimerTaskRef, handleRecordFocusMinutes, selectedDate, showToast]);

  const handleResetTimer = useCallback(() => {
    setTimerState((prev) => resetFocusTimer(prev));
    setTimerNowMs(Date.now());
  }, []);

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

  const handleSaveFirstAction = (action: string) => {
    mutateDay(selectedDate, (day) => ({
      ...day,
      firstAction: action,
      firstActionDone: action ? Boolean(day.firstActionDone) : false,
    }));
    showToast(action ? '已锁定今日第一物理动作' : '已清空第一物理动作');
  };

  const handleToggleFirstActionDone = () => {
    const nextDone = !currentDay.firstActionDone;
    mutateDay(selectedDate, (day) => ({
      ...day,
      firstActionDone: !day.firstActionDone,
    }));
    if (nextDone) {
      showToast('第一步已破冰启动，顺势进入深度状态');
    }
  };

  const handleToggleEnvItem = (key: keyof EnvChecklist) => {
    mutateDay(selectedDate, (day) => {
      const current = day.envChecklist ?? DEFAULT_ENV_CHECKLIST;
      return {
        ...day,
        envChecklist: {
          ...current,
          [key]: !current[key],
        },
      };
    });
  };

  const handleSaveTomorrowHandoff = (payload: {
    firstAction: string;
    extraCoreTitle?: string;
    extraCoreMinutes?: number;
    envChecklist: EnvChecklist;
  }) => {
    const now = new Date().toISOString();
    setPlanState((prev) => {
      const curDay =
        prev.days[selectedDate] ?? createEmptyDay(selectedDate, prev.settings.defaultBudgetMinutes, now);
      const nextDay =
        prev.days[tomorrowKey] ?? createEmptyDay(tomorrowKey, prev.settings.defaultBudgetMinutes, now);

      const extraTasks: TaskItem[] = payload.extraCoreTitle
        ? [
            ...nextDay.tasks,
            {
              id: createTaskId(),
              title: payload.extraCoreTitle,
              tier: 'core',
              estimateMinutes: payload.extraCoreMinutes ?? 45,
              focusedMinutes: 0,
              completed: false,
              createdAt: now,
              updatedAt: now,
            },
          ]
        : nextDay.tasks;

      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...curDay,
            eveningHandoffAt: now,
            updatedAt: now,
          },
          [tomorrowKey]: {
            ...nextDay,
            firstAction: payload.firstAction || nextDay.firstAction,
            firstActionDone: false,
            envChecklist: payload.envChecklist,
            tasks: extraTasks,
            updatedAt: now,
          },
        },
        updatedAt: now,
      };
    });
    scheduleCloudPush();
    showToast('已为明天铺好跑道，明早坐下只做不选');
  };

  const handleAddProtocol = (payload: {
    title: string;
    category: ProtocolCategory;
    trigger: string;
    defaultAction: string;
    cycleDays: number;
    fromFrictionId?: string;
  }) => {
    const now = new Date().toISOString();
    const newId = createTaskId();
    const newProtocol: DecisionProtocol = {
      id: newId,
      title: payload.title,
      category: payload.category,
      trigger: payload.trigger,
      defaultAction: payload.defaultAction,
      cycleDays: payload.cycleDays,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    setPlanState((prev) => ({
      ...prev,
      protocols: [...(prev.protocols ?? []), newProtocol],
      frictionLogs: payload.fromFrictionId
        ? (prev.frictionLogs ?? []).map((f) =>
            f.id === payload.fromFrictionId
              ? { ...f, resolved: true, protocolId: newId, updatedAt: now }
              : f
          )
        : prev.frictionLogs,
      updatedAt: now,
    }));
    scheduleCloudPush();
    showToast(payload.fromFrictionId ? '卡点已消灭，升级为周期默认协议' : '已新增周期默认协议');
  };

  const handleToggleProtocol = (protocolId: string) => {
    const now = new Date().toISOString();
    setPlanState((prev) => ({
      ...prev,
      protocols: (prev.protocols ?? []).map((p) =>
        p.id === protocolId ? { ...p, active: !p.active, updatedAt: now } : p
      ),
      updatedAt: now,
    }));
    scheduleCloudPush();
  };

  const handleDeleteProtocol = (protocolId: string) => {
    const now = new Date().toISOString();
    setPlanState((prev) => ({
      ...prev,
      protocols: (prev.protocols ?? []).map((p) =>
        p.id === protocolId ? { ...p, deleted: true, updatedAt: now } : p
      ),
      updatedAt: now,
    }));
    scheduleCloudPush();
  };

  const handleLoadStarterProtocols = () => {
    const now = new Date().toISOString();
    const starters = createStarterProtocols(now).map((s) => ({
      ...s,
      id: createTaskId(),
    }));
    setPlanState((prev) => ({
      ...prev,
      protocols: [...(prev.protocols ?? []), ...starters],
      updatedAt: now,
    }));
    scheduleCloudPush();
    showToast('已载入 3 条推荐 30 天默认协议');
  };

  const handleAddFrictionLog = (scenario: string, dilemma: string) => {
    const now = new Date().toISOString();
    const newItem: FrictionLogItem = {
      id: createTaskId(),
      scenario,
      dilemma,
      resolved: false,
      createdAt: now,
      updatedAt: now,
    };
    setPlanState((prev) => ({
      ...prev,
      frictionLogs: [...(prev.frictionLogs ?? []), newItem],
      updatedAt: now,
    }));
    scheduleCloudPush();
    showToast('已捕获一条决策卡点');
  };

  const handleToggleFrictionResolved = (frictionId: string) => {
    const now = new Date().toISOString();
    setPlanState((prev) => ({
      ...prev,
      frictionLogs: (prev.frictionLogs ?? []).map((f) =>
        f.id === frictionId ? { ...f, resolved: !f.resolved, updatedAt: now } : f
      ),
      updatedAt: now,
    }));
    scheduleCloudPush();
  };

  const handleDeleteFrictionLog = (frictionId: string) => {
    const now = new Date().toISOString();
    setPlanState((prev) => ({
      ...prev,
      frictionLogs: (prev.frictionLogs ?? []).map((f) =>
        f.id === frictionId ? { ...f, deleted: true, updatedAt: now } : f
      ),
      updatedAt: now,
    }));
    scheduleCloudPush();
  };

  const handleSaveSupabaseConfig = (nextConfig: SupabaseProjectConfig) => {
    setSupabaseConfig(nextConfig);
    setConfigSource('local');
    saveStoredSupabaseConfig(nextConfig);
  };

  const handleAuthSuccess = async (signedInUser: AuthUserSummary) => {
    setAuthUser((prev) =>
      prev?.id === signedInUser.id && prev?.email === signedInUser.email ? prev : signedInUser
    );
    await runCloudSync(signedInUser, supabaseConfig, { showSpinner: true });
  };

  const handleSignedOut = () => {
    setAuthUser(null);
    setRealtimeConnected(false);
    setSyncStatus({ phase: 'signed_out', message: '登录同步' });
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

  const navItems: {
    id: NavSection;
    label: string;
    shortLabel: string;
    icon: typeof CheckCircle2;
    badge?: string;
  }[] = [
    {
      id: 'today',
      label: '今日计划',
      shortLabel: '计划',
      icon: CheckCircle2,
      badge: `${capacitySummary.coreCompleted}/${capacitySummary.coreTotal}`,
    },
    {
      id: 'focus',
      label: '图书馆与专注',
      shortLabel: '专注',
      icon: Library,
      badge: timerState.running
        ? timerClockLabel
        : currentDay.checkIn
          ? LOCATION_META[currentDay.checkIn.location].shortLabel
          : '未打卡',
    },
    {
      id: 'protocols',
      label: '默认协议',
      shortLabel: '协议',
      icon: Repeat,
      badge: `${activeProtocols.filter((p) => p.active).length}条`,
    },
    {
      id: 'insights',
      label: '节奏足迹',
      shortLabel: '足迹',
      icon: BarChart3,
      badge: `${gamificationStats.currentStreak}天`,
    },
  ];

  const syncDotClass =
    syncStatus.phase === 'synced' || syncStatus.phase === 'realtime'
      ? 'ok'
      : syncStatus.phase === 'error'
        ? 'err'
        : syncStatus.phase === 'offline' || syncStatus.phase === 'syncing'
          ? 'warn'
          : '';

  return (
    <div className={`app-root ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* 宽屏左侧 260px Liquid Glass Sidebar（sidebars.md） */}
      <aside className="app-sidebar glass" aria-label="主导航侧栏">
        <div className="sidebar-brand">
          <BrandMark size={32} />
          <div>
            <div className="sidebar-brand-name">Yinkai Plan</div>
            <div className="sidebar-brand-sub">余量节奏与图书馆出征</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="视图切换">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className="sidebar-row"
                aria-current={active ? 'page' : undefined}
                onClick={() => setSection(item.id)}
              >
                <span className="sidebar-row-left">
                  <Icon
                    size={18}
                    strokeWidth={1.9}
                    style={{ color: active ? 'var(--accent-text)' : 'var(--accent)' }}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badge && <span className="sidebar-row-count">{item.badge}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-section-label">今日摘要</div>
        <div className="sidebar-summary-group">
          <div className="sidebar-stat-line">
            <span>防破窗连胜</span>
            <strong>{gamificationStats.currentStreak} 天</strong>
          </div>
          <div className="sidebar-stat-line">
            <span>可用护盾</span>
            <strong>{gamificationStats.shieldsAvailable} / 2</strong>
          </div>
          <div className="sidebar-stat-line">
            <span>近 30 天外出</span>
            <strong>{gamificationStats.recent30PublicDays} 天</strong>
          </div>
          <div className="sidebar-stat-line">
            <span>运行协议</span>
            <strong>{activeProtocols.filter((p) => p.active).length} 条</strong>
          </div>
          <div className="sidebar-stat-line">
            <span>当前等级</span>
            <strong>Lv.{gamificationStats.level}</strong>
          </div>
        </div>
      </aside>

      {/* 右侧主内容区 */}
      <div className="app-main">
        {/* 顶部 52px Liquid Glass 工具栏（toolbars.md） */}
        <header className="app-toolbar glass">
          <div className="toolbar-leading">
            <button
              type="button"
              className="toolbar-icon-btn sidebar-toggle-btn"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
              title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
            >
              <PanelLeft size={18} />
            </button>

            <span className="toolbar-title-mobile">
              <BrandMark size={26} />
              Yinkai Plan
            </span>

            <div className="date-control" role="group" aria-label="切换日期">
              <button
                type="button"
                className="date-arrow-btn"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, -1))}
                aria-label="前一天"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="date-current-btn"
                onClick={() => setSelectedDate(todayKey)}
                title="点击回到今天"
              >
                <Calendar size={14} style={{ color: 'var(--accent-text)' }} />
                {formatReadableDate(selectedDate, todayKey)}
              </button>
              <button
                type="button"
                className="date-arrow-btn"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, 1))}
                aria-label="后一天"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="toolbar-trailing">
            {timerHasProgress && section !== 'focus' && (
              <button
                type="button"
                className={`timer-toolbar-pill ${timerState.running ? 'running' : 'paused'}`}
                onClick={() => setSection('focus')}
                title={
                  timerState.running
                    ? `正在专注「${timerState.taskTitle ?? '当前任务'}」，点击返回专注节奏舱`
                    : '专注已暂停（进度已保留），点击返回继续'
                }
              >
                {timerState.running ? (
                  <span className="timer-live-dot" aria-hidden="true" />
                ) : (
                  <Pause size={12} aria-hidden="true" />
                )}
                <span>{timerClockLabel}</span>
              </button>
            )}

            <button
              type="button"
              className="sync-toolbar-btn"
              onClick={() => {
                if (authUser && isSupabaseConfigured(supabaseConfig)) {
                  void runCloudSync(undefined, undefined, { showSpinner: true });
                } else {
                  setSettingsOpen(true);
                }
              }}
              title={
                authUser
                  ? `已登录 ${authUser.email}，点击立即双向同步`
                  : '登录 Supabase 账号开启多端实时同步'
              }
            >
              {syncStatus.phase === 'syncing' ? (
                <RefreshCw size={13} className="spin" />
              ) : (
                <span className={`sync-dot ${syncDotClass}`} aria-hidden="true" />
              )}
              <span>{syncStatus.message}</span>
            </button>

            <button
              type="button"
              className="toolbar-icon-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开同步设置"
              title="云端同步、外观与备份设置"
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        <main className="screen-content">
          {section === 'today' && (
            <>
              <div className="page-header">
                <div>
                  <h1 className="page-title">
                    {workMode === 'execute' ? '纯净执行态' : '今日计划'}
                  </h1>
                  <p className="page-subtitle">
                    {workMode === 'execute'
                      ? '屏蔽杂音 · 只做不选 · 把前额叶带宽全部留给手头这一件事'
                      : '适度紧迫感 · 保留 20% 安全余量 · 守住核心底线不破窗'}
                  </p>
                </div>

                <div className="header-controls-row">
                  <div className="segmented" role="group" aria-label="切换规划态与执行态">
                    <button
                      type="button"
                      aria-pressed={workMode === 'plan'}
                      onClick={() => setWorkMode('plan')}
                    >
                      规划态
                    </button>
                    <button
                      type="button"
                      aria-pressed={workMode === 'execute'}
                      onClick={() => setWorkMode('execute')}
                    >
                      执行态
                    </button>
                  </div>

                  <button
                    type="button"
                    className="venue-quick-pill"
                    onClick={() => setSection('focus')}
                  >
                    <MapPin
                      size={15}
                      style={{
                        color: currentDay.checkIn ? 'var(--green)' : 'var(--accent)',
                      }}
                    />
                    <span>
                      {currentDay.checkIn
                        ? `${LOCATION_META[currentDay.checkIn.location].shortLabel}${
                            currentDay.checkIn.placeLabel ? ` · ${currentDay.checkIn.placeLabel}` : ''
                          }`
                        : '去图书馆打卡专注'}
                    </span>
                  </button>
                </div>
              </div>

              {workMode === 'execute' ? (
                <div className="execution-centered-wrap">
                  <FirstActionCard
                    firstAction={currentDay.firstAction ?? ''}
                    firstActionDone={Boolean(currentDay.firstActionDone)}
                    envChecklist={currentDay.envChecklist}
                    executionMode
                    nextCoreTask={nextCoreTask}
                    remainingCoreCount={remainingCoreCount}
                    fallbackProtocol={fallbackProtocol}
                    onSaveFirstAction={handleSaveFirstAction}
                    onToggleFirstActionDone={handleToggleFirstActionDone}
                    onToggleEnvItem={handleToggleEnvItem}
                    onStartFocusTask={(id) => {
                      if (timerState.running && timerState.taskId && timerState.taskId !== id) {
                        setSection('focus');
                        showToast('当前已有专注计时进行中，可先暂停或入账后再切换任务');
                        return;
                      }
                      handleSelectTimerTask(id);
                      setSection('focus');
                      showToast('已定位到专注节奏舱，点击开始专注即可');
                    }}
                    onStartQuickFocus={() => setSection('focus')}
                    onToggleTask={handleToggleTask}
                    onSwitchMode={setWorkMode}
                  />
                </div>
              ) : (
                <div className="desktop-split-layout">
                  <div className="desktop-primary-col">
                    <FirstActionCard
                      firstAction={currentDay.firstAction ?? ''}
                      firstActionDone={Boolean(currentDay.firstActionDone)}
                      envChecklist={currentDay.envChecklist}
                      executionMode={false}
                      nextCoreTask={nextCoreTask}
                      remainingCoreCount={remainingCoreCount}
                      fallbackProtocol={fallbackProtocol}
                      onSaveFirstAction={handleSaveFirstAction}
                      onToggleFirstActionDone={handleToggleFirstActionDone}
                      onToggleEnvItem={handleToggleEnvItem}
                      onStartFocusTask={(id) => {
                        if (timerState.running && timerState.taskId && timerState.taskId !== id) {
                          setSection('focus');
                          showToast('当前已有专注计时进行中，可先暂停或入账后再切换任务');
                          return;
                        }
                        handleSelectTimerTask(id);
                        setSection('focus');
                        showToast('已定位到专注节奏舱，点击开始专注即可');
                      }}
                      onStartQuickFocus={() => setSection('focus')}
                      onToggleTask={handleToggleTask}
                      onSwitchMode={setWorkMode}
                    />

                    <TaskBoard
                      tasks={activeTasks}
                      yesterdayUnfinishedCount={yesterdayUnfinished.length}
                      activeTimerTaskId={activeTimerTaskId}
                      onAddTask={handleAddTask}
                      onToggleTask={handleToggleTask}
                      onSwitchTier={handleSwitchTier}
                      onPostponeTask={handlePostponeTask}
                      onDeleteTask={handleDeleteTask}
                      onStartFocusTask={(id) => {
                        if (timerState.running && timerState.taskId && timerState.taskId !== id) {
                          setSection('focus');
                          showToast('当前已有专注计时进行中，可先暂停或入账后再切换任务');
                          return;
                        }
                        handleSelectTimerTask(id);
                        setSection('focus');
                        showToast('已定位到专注节奏舱，点击开始专注即可');
                      }}
                      onCarryOverYesterday={handleCarryOverYesterday}
                    />
                  </div>

                  <aside className="desktop-inspector-col" aria-label="余量仪表与晚间交接">
                    <CapacityBar
                      summary={capacitySummary}
                      bufferRatio={planState.settings.bufferRatio}
                      onChangeBudget={handleChangeBudget}
                    />

                    <EveningHandoffCard
                      tomorrowLabel={formatReadableDate(tomorrowKey, todayKey)}
                      tomorrowFirstAction={tomorrowDay?.firstAction ?? ''}
                      tomorrowCoreCount={tomorrowCoreCount}
                      eveningHandoffAt={currentDay.eveningHandoffAt}
                      tomorrowEnvChecklist={tomorrowDay?.envChecklist}
                      onSaveTomorrowHandoff={handleSaveTomorrowHandoff}
                    />

                    <ReflectionCard
                      reflection={currentDay.reflection ?? ''}
                      mood={currentDay.mood}
                      onUpdateReflection={handleUpdateReflection}
                    />
                  </aside>
                </div>
              )}
            </>
          )}

          {section === 'protocols' && (
            <>
              <div className="page-header">
                <div>
                  <h1 className="page-title">默认协议与减负</h1>
                  <p className="page-subtitle">
                    精准消灭高频、低乐趣、高摩擦的微决策，把前额叶留给真正重要的事
                  </p>
                </div>
              </div>

              <ProtocolsView
                protocols={activeProtocols}
                frictionLogs={activeFrictionLogs}
                onAddProtocol={handleAddProtocol}
                onToggleProtocol={handleToggleProtocol}
                onDeleteProtocol={handleDeleteProtocol}
                onLoadStarterProtocols={handleLoadStarterProtocols}
                onAddFrictionLog={handleAddFrictionLog}
                onToggleFrictionResolved={handleToggleFrictionResolved}
                onDeleteFrictionLog={handleDeleteFrictionLog}
              />
            </>
          )}

          {section === 'focus' && (
            <>
              <div className="page-header">
                <div>
                  <h1 className="page-title">图书馆与专注</h1>
                  <p className="page-subtitle">
                    走进人多的学习场，把出门打卡变成今天第一个正向胜利
                  </p>
                </div>
              </div>

              <div className="two-col-grid">
                <LocationCheckInCard
                  checkIn={currentDay.checkIn}
                  recent30PublicDays={gamificationStats.recent30PublicDays}
                  totalLibraryDays={gamificationStats.libraryDays}
                  onSaveCheckIn={handleSaveCheckIn}
                />

                <FocusTimerCard
                  tasks={activeTasks}
                  selectedDate={selectedDate}
                  selectedTaskId={activeTimerTaskId}
                  timerState={timerState}
                  nowMs={timerNowMs}
                  onSelectTask={handleSelectTimerTask}
                  onChangeMode={handleChangeTimerMode}
                  onToggleRun={handleToggleTimerRun}
                  onSettleNow={handleSettleTimerNow}
                  onReset={handleResetTimer}
                />
              </div>
            </>
          )}

          {section === 'insights' && (
            <>
              <div className="page-header">
                <div>
                  <h1 className="page-title">节奏足迹</h1>
                  <p className="page-subtitle">
                    追踪防破窗连胜、护盾储量与 16 周图书馆出勤习惯
                  </p>
                </div>
              </div>

              <GamificationCard stats={gamificationStats} />

              <HeatmapAndBadges
                stats={gamificationStats}
                selectedDate={selectedDate}
                onSelectDate={(dk) => {
                  setSelectedDate(dk);
                  setSection('today');
                }}
              />
            </>
          )}
        </main>
      </div>

      {/* 窄屏 (< 900px) 底部悬浮 Liquid Glass Tab Bar（tab-bars.md） */}
      <nav className="app-tabbar glass" aria-label="底部导航栏">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className="tab-btn"
              aria-current={active ? 'page' : undefined}
              onClick={() => setSection(item.id)}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <CloudSyncModal
        open={settingsOpen}
        config={supabaseConfig}
        configSource={configSource}
        user={authUser}
        realtimeConnected={realtimeConnected}
        appearance={appearance}
        state={planState}
        onClose={() => setSettingsOpen(false)}
        onChangeAppearance={setAppearance}
        onSaveConfig={handleSaveSupabaseConfig}
        onAuthSuccess={handleAuthSuccess}
        onSignedOut={handleSignedOut}
        onManualSync={() => runCloudSync(undefined, undefined, { showSpinner: true })}
        onImportStateJson={handleImportStateJson}
        onLoadDemoData={handleLoadDemoData}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
