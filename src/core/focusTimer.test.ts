import { describe, expect, it } from 'vitest';
import {
  bindFocusTimerTask,
  createInitialFocusTimerState,
  FOCUS_TIMER_STORAGE_KEY,
  formatTimerClock,
  getTimerDisplaySeconds,
  getTimerElapsedMs,
  isFocusTimerCompleted,
  loadFocusTimerState,
  pauseFocusTimer,
  resetFocusTimer,
  saveFocusTimerState,
  settleFocusTimer,
  startFocusTimer,
  switchFocusTimerMode,
} from './focusTimer';

describe('专注计时器（墙钟时间戳与持久化引擎）', () => {
  const sampleTask = {
    id: 'task-1',
    title: '精读论文第 3 章',
    dateKey: '2026-12-30',
  };

  it('50 分钟番茄钟在后台长时间休眠后仍按真实墙钟准确计时', () => {
    const t0 = 1_700_000_000_000;
    let state = createInitialFocusTimerState('pomodoro-50');
    state = startFocusTimer(state, t0, sampleTask);

    // 模拟浏览器后台休眠 32 分 15 秒（期间没有任何 setInterval 触发）
    const t1 = t0 + (32 * 60 + 15) * 1000;
    expect(getTimerElapsedMs(state, t1)).toBe((32 * 60 + 15) * 1000);
    expect(getTimerDisplaySeconds(state, t1)).toBe(17 * 60 + 45);
    expect(formatTimerClock(getTimerDisplaySeconds(state, t1))).toBe('17:45');
    expect(isFocusTimerCompleted(state, t1)).toBe(false);

    // 模拟继续在后台经过完整 50 分钟（甚至超过到 55 分钟后才回到页面）
    const t2 = t0 + 55 * 60 * 1000;
    expect(isFocusTimerCompleted(state, t2)).toBe(true);
    expect(getTimerDisplaySeconds(state, t2)).toBe(0);

    const settled = settleFocusTimer(state, t2, { autoComplete: true });
    expect(settled.settledMinutes).toBe(50);
    expect(settled.taskId).toBe('task-1');
    expect(settled.taskDateKey).toBe('2026-12-30');
    expect(settled.nextState.running).toBe(false);
    expect(settled.nextState.accumulatedMs).toBe(0);
    expect(settled.nextState.startedAtMs).toBeNull();
    expect(settled.nextState.mode).toBe('pomodoro-50');
  });

  it('暂停后再恢复计时能正确累加多段时长，不丢失也不跳变', () => {
    const t0 = 1_700_000_000_000;
    let state = startFocusTimer(createInitialFocusTimerState('pomodoro-50'), t0, sampleTask);

    // 专注 10 分钟后暂停
    const tPause = t0 + 10 * 60 * 1000;
    state = pauseFocusTimer(state, tPause);
    expect(state.running).toBe(false);
    expect(state.accumulatedMs).toBe(10 * 60 * 1000);

    // 休息 20 分钟期间时间不应增加
    const tResume = tPause + 20 * 60 * 1000;
    expect(getTimerDisplaySeconds(state, tResume)).toBe(40 * 60);

    // 恢复后继续专注 15 分钟
    state = startFocusTimer(state, tResume, sampleTask);
    const tCheck = tResume + 15 * 60 * 1000;
    expect(getTimerElapsedMs(state, tCheck)).toBe(25 * 60 * 1000);
    expect(getTimerDisplaySeconds(state, tCheck)).toBe(25 * 60);
  });

  it('点击当前已选中的模式不会意外重置正在进行的计时', () => {
    const t0 = 1_700_000_000_000;
    const runningState = startFocusTimer(
      createInitialFocusTimerState('pomodoro-50'),
      t0,
      sampleTask
    );

    const sameMode = switchFocusTimerMode(runningState, 'pomodoro-50');
    expect(sameMode).toBe(runningState);
    expect(sameMode.running).toBe(true);

    const otherMode = switchFocusTimerMode(runningState, 'pomodoro-25');
    expect(otherMode.mode).toBe('pomodoro-25');
    expect(otherMode.running).toBe(false);
    expect(otherMode.accumulatedMs).toBe(0);
  });

  it('能正确持久化到 storage 并在刷新/重新打开后恢复运行中状态', () => {
    const map = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    const t0 = 1_700_000_000_000;
    const state = startFocusTimer(
      createInitialFocusTimerState('pomodoro-50'),
      t0,
      sampleTask
    );
    saveFocusTimerState(state, mockStorage);

    expect(map.has(FOCUS_TIMER_STORAGE_KEY)).toBe(true);

    const restored = loadFocusTimerState(mockStorage);
    expect(restored.mode).toBe('pomodoro-50');
    expect(restored.running).toBe(true);
    expect(restored.startedAtMs).toBe(t0);
    expect(restored.taskId).toBe('task-1');
    expect(restored.taskDateKey).toBe('2026-12-30');

    // 恢复后经过 12 分钟，剩余应为 38:00
    expect(formatTimerClock(getTimerDisplaySeconds(restored, t0 + 12 * 60 * 1000))).toBe(
      '38:00'
    );
  });

  it('正计时模式不会触发自动完成，且手动入账按实际分钟数结算', () => {
    const t0 = 1_700_000_000_000;
    let state = startFocusTimer(createInitialFocusTimerState('stopwatch'), t0, sampleTask);
    const tAfter = t0 + 67 * 60 * 1000;

    expect(isFocusTimerCompleted(state, tAfter)).toBe(false);
    expect(formatTimerClock(getTimerDisplaySeconds(state, tAfter))).toBe('67:00');

    const settled = settleFocusTimer(state, tAfter, { autoComplete: false });
    expect(settled.settledMinutes).toBe(67);
    expect(settled.nextState.running).toBe(false);
    expect(settled.nextState.accumulatedMs).toBe(0);

    // 改绑任务与重置行为正常
    state = bindFocusTimerTask(state, {
      id: 'task-2',
      title: '写实验代码',
      dateKey: '2026-12-30',
    });
    expect(state.taskId).toBe('task-2');
    const reset = resetFocusTimer(state);
    expect(reset.running).toBe(false);
    expect(reset.accumulatedMs).toBe(0);
    expect(reset.taskId).toBe('task-2');
  });

  it('损坏的 storage 数据不会导致崩溃，会安全回退到初始状态', () => {
    const badStorage = {
      getItem: () => '{bad json',
    };
    const loaded = loadFocusTimerState(badStorage);
    expect(loaded.mode).toBe('pomodoro-25');
    expect(loaded.running).toBe(false);
    expect(loaded.accumulatedMs).toBe(0);
  });
});
