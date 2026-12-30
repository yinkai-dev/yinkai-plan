import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import {
  FocusTimerMode,
  FocusTimerState,
  formatTimerClock,
  getTimerDisplaySeconds,
  getTimerElapsedSeconds,
  getTimerProgress,
} from '../core/focusTimer';
import { TaskItem } from '../types/plan';

interface FocusTimerCardProps {
  tasks: TaskItem[];
  selectedDate: string;
  selectedTaskId: string | null;
  timerState: FocusTimerState;
  nowMs: number;
  onSelectTask: (taskId: string | null) => void;
  onChangeMode: (mode: FocusTimerMode) => void;
  onToggleRun: () => void;
  onSettleNow: () => void;
  onReset: () => void;
}

/**
 * Apple Clock 风格专注节奏舱（完全由 App 顶层状态与墙钟时间戳驱动，切换页面/后台均不重置）
 */
export function FocusTimerCard({
  tasks,
  selectedDate,
  selectedTaskId,
  timerState,
  nowMs,
  onSelectTask,
  onChangeMode,
  onToggleRun,
  onSettleNow,
  onReset,
}: FocusTimerCardProps) {
  const { mode, running, lastCompletedMsg } = timerState;

  const elapsedSeconds = getTimerElapsedSeconds(timerState, nowMs);
  const displaySeconds = getTimerDisplaySeconds(timerState, nowMs);
  const ringProgress = getTimerProgress(timerState, nowMs);
  const hasProgress = running || elapsedSeconds > 0;

  const unfinishedTasks = tasks.filter((t) => !t.completed);
  const matchedTask =
    tasks.find((t) => t.id === (hasProgress ? timerState.taskId ?? selectedTaskId : selectedTaskId)) ??
    unfinishedTasks[0] ??
    null;

  // 若计时器正在为另一天（如今天）的任务计时，而当前查看的是别的日期，仍保留原任务名称与操作能力
  const isCrossDateSession =
    hasProgress &&
    Boolean(timerState.taskId) &&
    Boolean(timerState.taskDateKey) &&
    timerState.taskDateKey !== selectedDate;

  const displayTaskTitle = isCrossDateSession
    ? `${timerState.taskTitle ?? '进行中的专注任务'}（${timerState.taskDateKey}）`
    : matchedTask?.title ?? timerState.taskTitle ?? null;

  const canToggleRun = running || Boolean(matchedTask) || Boolean(timerState.taskId);
  const canSettle = elapsedSeconds >= 60 && (Boolean(matchedTask) || Boolean(timerState.taskId));

  const ringR = 80;
  const ringCirc = 2 * Math.PI * ringR;

  return (
    <section className="apple-card" aria-label="专注节奏舱">
      <div className="capacity-header" style={{ marginBottom: 14 }}>
        <h2 className="card-headline">专注节奏舱</h2>
        <div className="segmented" role="group" aria-label="计时模式">
          <button
            type="button"
            aria-pressed={mode === 'pomodoro-25'}
            onClick={() => onChangeMode('pomodoro-25')}
          >
            25m
          </button>
          <button
            type="button"
            aria-pressed={mode === 'pomodoro-50'}
            onClick={() => onChangeMode('pomodoro-50')}
          >
            50m
          </button>
          <button
            type="button"
            aria-pressed={mode === 'stopwatch'}
            onClick={() => onChangeMode('stopwatch')}
          >
            正计时
          </button>
        </div>
      </div>

      <select
        className="apple-field"
        value={isCrossDateSession ? '' : matchedTask?.id ?? ''}
        onChange={(e) => onSelectTask(e.target.value || null)}
        aria-label="选择要专注的任务"
        disabled={isCrossDateSession}
      >
        {isCrossDateSession ? (
          <option value="">
            正在为 {timerState.taskDateKey} 的「{timerState.taskTitle ?? '专注任务'}」计时
          </option>
        ) : tasks.length === 0 ? (
          <option value="">请先在「今日计划」中添加任务</option>
        ) : (
          tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.tier === 'core' ? '核心 · ' : '弹性 · '}
              {t.title} {t.completed ? '(已完成)' : ''}
            </option>
          ))
        )}
      </select>

      <div className="timer-ring-wrap">
        <svg viewBox="0 0 184 184" aria-hidden="true">
          <circle className="ring-bg" cx="92" cy="92" r={ringR} strokeWidth="6" />
          <circle
            className="timer-ring-fg"
            cx="92"
            cy="92"
            r={ringR}
            strokeWidth="6"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringCirc * (1 - ringProgress)}
          />
        </svg>
        <div className="ring-center-text">
          <div className="timer-digits">{formatTimerClock(displaySeconds)}</div>
          <span className="ring-sub">
            {running
              ? '专注进行中'
              : elapsedSeconds > 0
                ? '已暂停 · 进度已保留'
                : mode === 'stopwatch'
                  ? '自由正计时'
                  : '番茄倒计时'}
          </span>
        </div>
      </div>

      <div
        style={{
          textAlign: 'center',
          fontSize: 'var(--text-footnote)',
          color: 'var(--label-2)',
          marginBottom: 16,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {displayTaskTitle ?? '选择一个任务进入专注状态'}
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-prominent"
          disabled={!canToggleRun}
          onClick={onToggleRun}
        >
          {running ? <Pause size={16} /> : <Play size={16} />}
          {running ? '暂停专注' : elapsedSeconds > 0 ? '继续专注' : '开始专注'}
        </button>

        {canSettle && (
          <button type="button" className="btn btn-tinted" onClick={onSettleNow}>
            <Check size={16} />
            {mode === 'stopwatch' ? '结束入账' : '提前入账'}
          </button>
        )}

        {hasProgress && (
          <button
            type="button"
            className="btn btn-tinted"
            style={{ padding: '0 12px' }}
            onClick={onReset}
            aria-label="重置计时"
            title="重置计时"
          >
            <RotateCcw size={16} />
          </button>
        )}
      </div>

      {lastCompletedMsg && (
        <div
          style={{
            marginTop: 12,
            fontSize: 'var(--text-footnote)',
            color: 'var(--green-text)',
            textAlign: 'center',
            fontWeight: 600,
          }}
        >
          {lastCompletedMsg}
        </div>
      )}
    </section>
  );
}
