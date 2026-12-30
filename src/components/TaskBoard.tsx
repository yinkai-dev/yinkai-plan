import { FormEvent, useState } from 'react';
import {
  ArrowDownUp,
  CalendarArrowUp,
  Check,
  Clock,
  Play,
  Plus,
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
 * Apple Reminders 风格 Inset Grouped 每日行动清单：
 * - 视图内仅保留 1 个 Prominent 主按钮（加入计划），遵循 buttons.md
 * - 列表行最小高度 52px，行间 0.5px 缩进分隔线，所有操作触控可达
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

  const renderTaskRow = (task: TaskItem) => {
    const isFocusing = activeTimerTaskId === task.id;
    return (
      <div
        key={task.id}
        className={`grouped-row ${task.completed ? 'completed' : ''} ${
          isFocusing ? 'active-focus' : ''
        }`}
      >
        <button
          type="button"
          className="check-hit"
          onClick={() => onToggleTask(task.id)}
          aria-label={task.completed ? `取消完成「${task.title}」` : `完成「${task.title}」`}
        >
          <span className={`check-circle ${task.tier} ${task.completed ? 'checked' : ''}`}>
            {task.completed && <Check size={13} strokeWidth={3} />}
          </span>
        </button>

        <div className="task-body">
          <div className="task-title">{task.title}</div>
          <div className="task-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={12} />
              预计 {formatMinutes(task.estimateMinutes)}
            </span>
            {task.focusedMinutes > 0 && (
              <span style={{ color: 'var(--green-text)', fontWeight: 600 }}>
                已专注 {formatMinutes(task.focusedMinutes)}
              </span>
            )}
            {isFocusing && (
              <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>专注中</span>
            )}
          </div>
        </div>

        <div className="row-actions">
          {!task.completed && (
            <button
              type="button"
              className="row-icon-btn"
              onClick={() => onStartFocusTask(task.id)}
              title="前往专注节奏舱开始计时"
              aria-label={`专注「${task.title}」`}
            >
              <Play size={15} />
            </button>
          )}
          <button
            type="button"
            className="row-icon-btn"
            onClick={() => onSwitchTier(task.id)}
            title={task.tier === 'core' ? '降级为弹性加分项' : '提升为核心必做'}
            aria-label={task.tier === 'core' ? '降级为弹性加分项' : '提升为核心必做'}
          >
            <ArrowDownUp size={15} />
          </button>
          {!task.completed && (
            <button
              type="button"
              className="row-icon-btn"
              onClick={() => onPostponeTask(task.id)}
              title="顺延到明天"
              aria-label={`将「${task.title}」顺延到明天`}
            >
              <CalendarArrowUp size={15} />
            </button>
          )}
          <button
            type="button"
            className="row-icon-btn danger"
            onClick={() => onDeleteTask(task.id)}
            title="删除任务"
            aria-label={`删除「${task.title}」`}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div>
      {yesterdayUnfinishedCount > 0 && (
        <div className="carryover-card">
          <span>
            昨日有 <strong>{yesterdayUnfinishedCount}</strong> 项未完成，是否顺延到今天？
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-tinted btn-compact"
              onClick={() => onCarryOverYesterday('bonus')}
            >
              移入弹性区
            </button>
            <button
              type="button"
              className="btn btn-plain btn-compact"
              onClick={() => onCarryOverYesterday('core')}
            >
              移入核心区
            </button>
          </div>
        </div>
      )}

      {/* 新建任务卡片 */}
      <form className="composer-card" onSubmit={handleSubmit}>
        <div className="composer-top">
          <input
            type="text"
            className="apple-field"
            placeholder="添加一条具体可执行的新任务..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="新任务名称"
          />
          <button type="submit" className="btn btn-prominent">
            <Plus size={16} />
            加入计划
          </button>
        </div>

        <div className="composer-bottom">
          <div className="segmented" role="group" aria-label="选择任务分层">
            <button
              type="button"
              aria-pressed={tier === 'core'}
              onClick={() => setTier('core')}
            >
              核心必做
            </button>
            <button
              type="button"
              aria-pressed={tier === 'bonus'}
              onClick={() => setTier('bonus')}
            >
              弹性加分
            </button>
          </div>

          <div className="duration-chips" role="group" aria-label="预计耗时">
            {ESTIMATE_PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                className={`duration-chip ${estimate === min ? 'selected' : ''}`}
                onClick={() => setEstimate(min)}
              >
                {formatMinutes(min)}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* 核心必做分组列表 */}
      <div className="section-header-row">
        <h3 className="section-header-title">核心必做 · {coreTasks.length}</h3>
        <span className="section-header-meta">全部完成即守住当日防破窗底线</span>
      </div>
      <div className="grouped-list">
        {coreTasks.length === 0 ? (
          <div className="empty-row">写下 2~3 件今天真正要完成的事，建立适度紧迫感。</div>
        ) : (
          coreTasks.map(renderTaskRow)
        )}
      </div>

      {/* 弹性加分分组列表 */}
      <div className="section-header-row">
        <h3 className="section-header-title">弹性加分 · {bonusTasks.length}</h3>
        <span className="section-header-meta">有余力再做，未完成绝不破窗</span>
      </div>
      <div className="grouped-list">
        {bonusTasks.length === 0 ? (
          <div className="empty-row">将「顺手可做」的事项放在这里，避免把核心排满。</div>
        ) : (
          bonusTasks.map(renderTaskRow)
        )}
      </div>

      {/* 今日手记分组卡片 */}
      <div className="section-header-row">
        <h3 className="section-header-title">今日手记</h3>
        <span className="section-header-meta">记录节奏感受，自动同步至云端</span>
      </div>
      <section className="apple-card" aria-label="今日微复盘">
        <div className="segmented" style={{ marginBottom: 12 }} role="group" aria-label="今日状态">
          {MOOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={mood === opt.id}
              onClick={() => onUpdateReflection(reflection, mood === opt.id ? undefined : opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <textarea
          className="apple-textarea"
          placeholder="今天的余量安排是否舒适？在图书馆的专注度如何？明天想微调什么？"
          value={reflection}
          onChange={(e) => onUpdateReflection(e.target.value, mood)}
          aria-label="今日手记内容"
        />
      </section>
    </div>
  );
}
