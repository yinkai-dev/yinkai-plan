import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { TaskItem } from '../types/plan';

type TimerMode = 'pomodoro-25' | 'pomodoro-50' | 'stopwatch';

interface FocusTimerCardProps {
  tasks: TaskItem[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  onRecordFocusMinutes: (taskId: string, minutes: number) => void;
}

/**
 * 专注节奏舱（Braun × Apple 极简环形时钟）
 */
export function FocusTimerCard({
  tasks,
  selectedTaskId,
  onSelectTask,
  onRecordFocusMinutes,
}: FocusTimerCardProps) {
  const [mode, setMode] = useState<TimerMode>('pomodoro-25');
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastCompletedMsg, setLastCompletedMsg] = useState('');

  const targetSeconds =
    mode === 'pomodoro-25' ? 25 * 60 : mode === 'pomodoro-50' ? 50 * 60 : 0;

  const unfinishedTasks = tasks.filter((t) => !t.completed);
  const activeTask =
    tasks.find((t) => t.id === selectedTaskId) ?? unfinishedTasks[0] ?? null;

  const activeTaskIdRef = useRef<string | null>(null);
  activeTaskIdRef.current = activeTask?.id ?? null;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (targetSeconds > 0 && next >= targetSeconds) {
          window.clearInterval(timer);
          setRunning(false);
          const mins = Math.round(targetSeconds / 60);
          if (activeTaskIdRef.current) {
            onRecordFocusMinutes(activeTaskIdRef.current, mins);
          }
          setLastCompletedMsg(`已完成 ${mins} 分钟专注并自动记入任务`);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, targetSeconds, onRecordFocusMinutes]);

  const handleChangeMode = (nextMode: TimerMode) => {
    setRunning(false);
    setElapsedSeconds(0);
    setLastCompletedMsg('');
    setMode(nextMode);
  };

  const handleSettleNow = () => {
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    if (activeTask) {
      onRecordFocusMinutes(activeTask.id, mins);
      setLastCompletedMsg(`已记录 ${mins} 分钟至「${activeTask.title}」`);
    }
    setRunning(false);
    setElapsedSeconds(0);
  };

  const displaySeconds =
    targetSeconds > 0 ? Math.max(0, targetSeconds - elapsedSeconds) : elapsedSeconds;
  const mm = String(Math.floor(displaySeconds / 60)).padStart(2, '0');
  const ss = String(displaySeconds % 60).padStart(2, '0');

  // 时钟进度环计算
  const ringR = 68;
  const ringCirc = 2 * Math.PI * ringR;
  const ringProgress =
    targetSeconds > 0
      ? Math.min(1, elapsedSeconds / targetSeconds)
      : (elapsedSeconds % 3600) / 3600;

  return (
    <section className="card" aria-label="任务专注计时器">
      <div className="card-header">
        <h2 className="card-title">专注节奏舱</h2>
        <div className="segmented">
          <button
            type="button"
            className={mode === 'pomodoro-25' ? 'active-core' : ''}
            onClick={() => handleChangeMode('pomodoro-25')}
          >
            25m
          </button>
          <button
            type="button"
            className={mode === 'pomodoro-50' ? 'active-core' : ''}
            onClick={() => handleChangeMode('pomodoro-50')}
          >
            50m
          </button>
          <button
            type="button"
            className={mode === 'stopwatch' ? 'active-core' : ''}
            onClick={() => handleChangeMode('stopwatch')}
          >
            正计时
          </button>
        </div>
      </div>

      <select
        className="text-input"
        style={{ width: '100%', padding: '8px 11px', fontSize: '0.83rem' }}
        value={activeTask?.id ?? ''}
        onChange={(e) => onSelectTask(e.target.value || null)}
        aria-label="选择要专注的任务"
      >
        {tasks.length === 0 ? (
          <option value="">请先在左侧添加今日任务</option>
        ) : (
          tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.tier === 'core' ? '核心 · ' : '弹性 · '}
              {t.title} {t.completed ? '(已完成)' : ''}
            </option>
          ))
        )}
      </select>

      <div className="timer-ring-shell">
        <svg className="timer-ring-svg" viewBox="0 0 156 156" aria-hidden="true">
          <circle className="timer-ring-bg" cx="78" cy="78" r={ringR} strokeWidth="5" />
          <circle
            className="timer-ring-fg"
            cx="78"
            cy="78"
            r={ringR}
            strokeWidth="5"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringCirc * (1 - ringProgress)}
          />
        </svg>
        <div className="timer-center-content">
          <div className="timer-clock">
            {mm}:{ss}
          </div>
          <div className="timer-sub-mode">
            {running ? '专注进行中' : mode === 'stopwatch' ? '自由正计时' : '番茄倒计时'}
          </div>
        </div>
      </div>

      <div className="timer-task-caption">
        {activeTask ? activeTask.title : '选择一个任务进入专注状态'}
      </div>

      <div className="timer-actions">
        <button
          type="button"
          className="btn btn-accent"
          disabled={!activeTask}
          onClick={() => {
            setLastCompletedMsg('');
            setRunning((r) => !r);
          }}
        >
          {running ? <Pause size={14} /> : <Play size={14} />}
          {running ? '暂停' : elapsedSeconds > 0 ? '继续专注' : '开始专注'}
        </button>

        {elapsedSeconds >= 60 && activeTask && (
          <button type="button" className="btn btn-sage" onClick={handleSettleNow}>
            <Check size={14} />
            入账
          </button>
        )}

        {elapsedSeconds > 0 && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setRunning(false);
              setElapsedSeconds(0);
            }}
            title="重置计时"
          >
            <RotateCcw size={14} />
          </button>
        )}
      </div>

      {lastCompletedMsg && (
        <div
          style={{
            marginTop: 11,
            fontSize: '0.76rem',
            color: 'var(--sage)',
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
