export type FocusTimerMode = 'pomodoro-25' | 'pomodoro-50' | 'stopwatch';

export interface FocusTimerTaskRef {
  id: string;
  title: string;
  dateKey: string;
}

export interface FocusTimerState {
  mode: FocusTimerMode;
  running: boolean;
  /** 之前各段运行已累计的毫秒数 */
  accumulatedMs: number;
  /** 当前运行段的真实开始时间戳（Date.now()）；非运行状态为 null */
  startedAtMs: number | null;
  /** 绑定专注任务的 ID */
  taskId: string | null;
  /** 绑定专注任务所属的日期 YYYY-MM-DD */
  taskDateKey: string | null;
  /** 绑定专注任务标题快照 */
  taskTitle: string | null;
  /** 上次完成或入账的反馈文案 */
  lastCompletedMsg: string;
}

export interface SettleTimerResult {
  nextState: FocusTimerState;
  settledMinutes: number;
  taskId: string | null;
  taskDateKey: string | null;
  taskTitle: string | null;
}

export const FOCUS_TIMER_STORAGE_KEY = 'yinkai_plan_focus_timer_v1';

const VALID_MODES: FocusTimerMode[] = ['pomodoro-25', 'pomodoro-50', 'stopwatch'];

export function getTimerTargetSeconds(mode: FocusTimerMode): number {
  if (mode === 'pomodoro-25') return 25 * 60;
  if (mode === 'pomodoro-50') return 50 * 60;
  return 0;
}

export function createInitialFocusTimerState(
  mode: FocusTimerMode = 'pomodoro-25'
): FocusTimerState {
  return {
    mode,
    running: false,
    accumulatedMs: 0,
    startedAtMs: null,
    taskId: null,
    taskDateKey: null,
    taskTitle: null,
    lastCompletedMsg: '',
  };
}

export function sanitizeFocusTimerState(raw: unknown): FocusTimerState {
  const fallback = createInitialFocusTimerState();
  if (!raw || typeof raw !== 'object') return fallback;

  const obj = raw as Record<string, unknown>;
  const mode: FocusTimerMode = VALID_MODES.includes(obj.mode as FocusTimerMode)
    ? (obj.mode as FocusTimerMode)
    : 'pomodoro-25';

  const accumulatedMs =
    typeof obj.accumulatedMs === 'number' &&
    Number.isFinite(obj.accumulatedMs) &&
    obj.accumulatedMs >= 0
      ? obj.accumulatedMs
      : 0;

  const rawStartedAt =
    typeof obj.startedAtMs === 'number' &&
    Number.isFinite(obj.startedAtMs) &&
    obj.startedAtMs > 0
      ? obj.startedAtMs
      : null;

  const running = Boolean(obj.running) && rawStartedAt !== null;

  return {
    mode,
    running,
    accumulatedMs,
    startedAtMs: running ? rawStartedAt : null,
    taskId: typeof obj.taskId === 'string' && obj.taskId ? obj.taskId : null,
    taskDateKey:
      typeof obj.taskDateKey === 'string' && obj.taskDateKey ? obj.taskDateKey : null,
    taskTitle: typeof obj.taskTitle === 'string' && obj.taskTitle ? obj.taskTitle : null,
    lastCompletedMsg:
      typeof obj.lastCompletedMsg === 'string' ? obj.lastCompletedMsg : '',
  };
}

export function loadFocusTimerState(storage?: Pick<Storage, 'getItem'>): FocusTimerState {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const raw = store?.getItem(FOCUS_TIMER_STORAGE_KEY);
    if (!raw) return createInitialFocusTimerState();
    return sanitizeFocusTimerState(JSON.parse(raw));
  } catch {
    return createInitialFocusTimerState();
  }
}

export function saveFocusTimerState(
  state: FocusTimerState,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    store?.setItem(FOCUS_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略隐私模式或配额限制错误
  }
}

/**
 * 基于真实墙钟时间戳（Date.now）计算已专注毫秒数，彻底免疫后台标签页降频/休眠
 */
export function getTimerElapsedMs(state: FocusTimerState, nowMs: number): number {
  const runningDelta =
    state.running && state.startedAtMs !== null
      ? Math.max(0, nowMs - state.startedAtMs)
      : 0;
  return Math.max(0, state.accumulatedMs + runningDelta);
}

export function getTimerElapsedSeconds(state: FocusTimerState, nowMs: number): number {
  return Math.floor(getTimerElapsedMs(state, nowMs) / 1000);
}

export function getTimerDisplaySeconds(state: FocusTimerState, nowMs: number): number {
  const targetSeconds = getTimerTargetSeconds(state.mode);
  const elapsedSeconds = getTimerElapsedSeconds(state, nowMs);
  if (targetSeconds > 0) {
    return Math.max(0, targetSeconds - elapsedSeconds);
  }
  return elapsedSeconds;
}

export function getTimerProgress(state: FocusTimerState, nowMs: number): number {
  const targetSeconds = getTimerTargetSeconds(state.mode);
  const elapsedSeconds = getTimerElapsedSeconds(state, nowMs);
  if (targetSeconds > 0) {
    return Math.min(1, elapsedSeconds / targetSeconds);
  }
  return (elapsedSeconds % 3600) / 3600;
}

export function isFocusTimerCompleted(state: FocusTimerState, nowMs: number): boolean {
  if (!state.running) return false;
  const targetSeconds = getTimerTargetSeconds(state.mode);
  if (targetSeconds <= 0) return false;
  return getTimerElapsedMs(state, nowMs) >= targetSeconds * 1000;
}

export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function startFocusTimer(
  state: FocusTimerState,
  nowMs: number,
  task?: FocusTimerTaskRef | null
): FocusTimerState {
  if (state.running) return state;
  return {
    ...state,
    running: true,
    startedAtMs: nowMs,
    taskId: task?.id ?? state.taskId,
    taskDateKey: task?.dateKey ?? state.taskDateKey,
    taskTitle: task?.title ?? state.taskTitle,
    lastCompletedMsg: '',
  };
}

export function pauseFocusTimer(
  state: FocusTimerState,
  nowMs: number
): FocusTimerState {
  if (!state.running) return state;
  const targetMs = getTimerTargetSeconds(state.mode) * 1000;
  const rawElapsed = getTimerElapsedMs(state, nowMs);
  const clamped = targetMs > 0 ? Math.min(targetMs, rawElapsed) : rawElapsed;
  return {
    ...state,
    running: false,
    accumulatedMs: clamped,
    startedAtMs: null,
  };
}

export function resetFocusTimer(state: FocusTimerState): FocusTimerState {
  return {
    ...state,
    running: false,
    accumulatedMs: 0,
    startedAtMs: null,
    lastCompletedMsg: '',
  };
}

export function switchFocusTimerMode(
  state: FocusTimerState,
  nextMode: FocusTimerMode
): FocusTimerState {
  if (nextMode === state.mode) return state;
  return {
    ...state,
    mode: nextMode,
    running: false,
    accumulatedMs: 0,
    startedAtMs: null,
    lastCompletedMsg: '',
  };
}

export function bindFocusTimerTask(
  state: FocusTimerState,
  task: FocusTimerTaskRef | null
): FocusTimerState {
  return {
    ...state,
    taskId: task?.id ?? null,
    taskDateKey: task?.dateKey ?? null,
    taskTitle: task?.title ?? null,
  };
}

/**
 * 结算当前专注记录：
 * - autoComplete = true：倒计时自然走完，按目标时长（25/50m）准确入账
 * - autoComplete = false：手动提前入账/正计时结束入账，按实际已专注分钟数四舍五入（至少 1 分钟）
 */
export function settleFocusTimer(
  state: FocusTimerState,
  nowMs: number,
  options?: {
    autoComplete?: boolean;
    fallbackTask?: FocusTimerTaskRef | null;
  }
): SettleTimerResult {
  const autoComplete = Boolean(options?.autoComplete);
  const targetSeconds = getTimerTargetSeconds(state.mode);
  const elapsedMs = getTimerElapsedMs(state, nowMs);

  const settledMinutes =
    autoComplete && targetSeconds > 0
      ? Math.round(targetSeconds / 60)
      : Math.max(1, Math.round(elapsedMs / 60000));

  const taskId = state.taskId ?? options?.fallbackTask?.id ?? null;
  const taskDateKey = state.taskDateKey ?? options?.fallbackTask?.dateKey ?? null;
  const taskTitle = state.taskTitle ?? options?.fallbackTask?.title ?? null;

  const msg = taskTitle
    ? autoComplete
      ? `已完成 ${settledMinutes} 分钟专注并记入「${taskTitle}」`
      : `已记录 ${settledMinutes} 分钟至「${taskTitle}」`
    : `已完成 ${settledMinutes} 分钟专注`;

  return {
    nextState: {
      ...state,
      running: false,
      accumulatedMs: 0,
      startedAtMs: null,
      lastCompletedMsg: msg,
    },
    settledMinutes,
    taskId,
    taskDateKey,
    taskTitle,
  };
}
