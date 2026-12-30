import { FormEvent, useState } from 'react';
import {
  ArrowDownUp,
  CalendarArrowUp,
  Check,
  Clock,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MoodTag, TaskItem, TaskTier } from '../types/plan';
import { formatMinutes } from '../utils/date';

const ESTIMATE_PRESETS = [15, 30, 45, 60, 90, 120];

const MOOD_OPTIONS: { id: MoodTag; label: string }[] = [
  { id: 'flow', label: '进入心流' },
  { id: 'steady', label: '节奏稳健' },
  { id: 'tight', label: '略微紧绷' },
  { id: 'recover', label: '休整蓄力' },
];

interface TaskBoardProps {
  tasks: TaskItem[];
  yesterdayUnfinishedCount: number;
  activeTimerTaskId: string | null;
  reflection: string;
  mood?: MoodTag;
  onAddTask: (title: string, tier: TaskTier, estimateMinutes: number) => void;
  onToggleTask: (taskId: string) => void;
  onSwitchTier: (taskId: string) => void;
  onPostponeTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocusTask: (taskId: string) => void;
  onCarryOverYesterday: (asTier: TaskTier) => void;
  onUpdateReflection: (reflection: string, mood?: MoodTag) => void;
}

/**
 * 每日行动清单（借鉴 Things 3 × Apple Reminders 的克制留白与清晰分层）
 */
export function TaskBoard({
  tasks,
  yesterdayUnfinishedCount,
  activeTimerTaskId,
  reflection,
  mood,
  onAddTask,
  onToggleTask,
  onSwitchTier,
  onPostponeTask,
  onDeleteTask,
  onStartFocusTask,
  onCarryOverYesterday,
  onUpdateReflection,
}: TaskBoardProps) {
  const [title, setTitle] = useState('');
  const [tier, setTier] = useState<TaskTier>('core');
  const [estimate, setEstimate] = useState(45);

  const coreTasks = tasks.filter((t) => t.tier === 'core');
  const bonusTasks = tasks.filter((t) => t.tier === 'bonus');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    onAddTask(cleaned, tier, estimate);
    setTitle('');
  };

  const renderTaskCard = (task: TaskItem) => {
    const isFocusing = activeTimerTaskId === task.id;
    return (
      <div
        key={task.id}
        className={`task-item ${task.completed ? 'completed' : ''} ${
          isFocusing ? 'active-focus' : ''
        }`}
      >
        <button
          type="button"
          className={`task-check ${task.tier} ${task.completed ? 'checked' : ''}`}
          onClick={() => onToggleTask(task.id)}
          aria-label={task.completed ? '取消完成' : '标记完成'}
        >
          {task.completed && <Check size={12} strokeWidth={3} />}
        </button>

        <div className="task-body">
          <div className="task-title">{task.title}</div>
          <div className="task-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={11} />
              {formatMinutes(task.estimateMinutes)}
            </span>
            {task.focusedMinutes > 0 && (
              <span style={{ color: 'var(--sage)', fontWeight: 500 }}>
                已专注 {formatMinutes(task.focusedMinutes)}
              </span>
            )}
            {isFocusing && (
              <span style={{ color: 'var(--terracotta)', fontWeight: 600 }}>· 专注中</span>
            )}
          </div>
        </div>

        <div className="task-actions">
          {!task.completed && (
            <button
              type="button"
              className="mini-action"
              onClick={() => onStartFocusTask(task.id)}
              title="对此任务开启专注计时"
            >
              <Play size={14} />
            </button>
          )}
          <button
            type="button"
            className="mini-action"
            onClick={() => onSwitchTier(task.id)}
            title={task.tier === 'core' ? '降级为弹性加分项' : '提升为核心必做'}
          >
            <ArrowDownUp size={14} />
          </button>
          {!task.completed && (
            <button
              type="button"
              className="mini-action"
              onClick={() => onPostponeTask(task.id)}
              title="顺延到明天（保持今日余量）"
            >
              <CalendarArrowUp size={14} />
            </button>
          )}
          <button
            type="button"
            className="mini-action danger"
            onClick={() => onDeleteTask(task.id)}
            title="删除任务"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <section className="card" aria-label="每日任务清单">
      <div className="card-header">
        <h2 className="card-title">今日行动清单</h2>
        <span className="card-kicker">先守核心底线，再做弹性加分</span>
      </div>

      {yesterdayUnfinishedCount > 0 && (
        <div className="carryover-banner">
          <span>
            昨日有 <strong>{yesterdayUnfinishedCount}</strong> 项未完成，需要平滑接力到今天吗？
          </span>
          <div className="carryover-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onCarryOverYesterday('bonus')}
            >
              放入弹性区
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onCarryOverYesterday('core')}
            >
              放入核心区
            </button>
          </div>
        </div>
      )}

      <form className="task-composer" onSubmit={handleSubmit}>
        <div className="composer-row">
          <input
            type="text"
            className="composer-input-bare"
            placeholder="写下一件具体可执行的事，回车直接加入..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} />
            加入
          </button>
        </div>

        <div className="composer-controls">
          <div className="segmented" role="group" aria-label="任务分层">
            <button
              type="button"
              className={tier === 'core' ? 'active-core' : ''}
              onClick={() => setTier('core')}
            >
              <Flame size={13} />
              核心必做
            </button>
            <button
              type="button"
              className={tier === 'bonus' ? 'active-bonus' : ''}
              onClick={() => setTier('bonus')}
            >
              <Sparkles size={13} />
              弹性加分
            </button>
          </div>

          <div className="chip-group" aria-label="预计耗时">
            {ESTIMATE_PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                className={`chip ${estimate === min ? 'selected' : ''}`}
                onClick={() => setEstimate(min)}
              >
                {formatMinutes(min)}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* 核心必做分区 */}
      <div className="tier-section">
        <div className="tier-header">
          <div className="tier-title">
            <Flame size={14} style={{ color: 'var(--sage)' }} />
            核心必做
            <span className="tier-count">{coreTasks.length}</span>
          </div>
          <span className="tier-desc">全部完成即守住防破窗底线</span>
        </div>
        {coreTasks.length === 0 ? (
          <div className="empty-box">写下 2~3 件真正重要的事，让今天有清晰的支点。</div>
        ) : (
          <div className="task-list">{coreTasks.map(renderTaskCard)}</div>
        )}
      </div>

      {/* 弹性加分分区 */}
      <div className="tier-section">
        <div className="tier-header">
          <div className="tier-title">
            <Sparkles size={14} style={{ color: 'var(--terracotta)' }} />
            弹性加分
            <span className="tier-count">{bonusTasks.length}</span>
          </div>
          <span className="tier-desc">有余力再做，未完成不破窗</span>
        </div>
        {bonusTasks.length === 0 ? (
          <div className="empty-box">把「顺手可做」的事项放进这里，不给核心计划施压。</div>
        ) : (
          <div className="task-list">{bonusTasks.map(renderTaskCard)}</div>
        )}
      </div>

      {/* 今日手记微复盘 */}
      <div className="reflection-box">
        <div className="tier-header" style={{ marginBottom: 10 }}>
          <div className="tier-title">今日手记</div>
          <span className="tier-desc">记录节奏与状态，自动云同步</span>
        </div>
        <div className="mood-row">
          {MOOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`mood-chip ${mood === opt.id ? 'active' : ''}`}
              onClick={() => onUpdateReflection(reflection, mood === opt.id ? undefined : opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <textarea
          className="reflection-input"
          placeholder="今天的余量安排舒服吗？在图书馆的状态如何？明天想微调什么？"
          value={reflection}
          onChange={(e) => onUpdateReflection(e.target.value, mood)}
        />
      </div>
    </section>
  );
}
