import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Edit3,
  EyeOff,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { DEFAULT_ENV_CHECKLIST } from '../core/engine';
import { DecisionProtocol, EnvChecklist, TaskItem } from '../types/plan';
import { formatMinutes } from '../utils/date';

interface FirstActionCardProps {
  firstAction: string;
  firstActionDone: boolean;
  envChecklist?: EnvChecklist;
  executionMode: boolean;
  nextCoreTask: TaskItem | null;
  remainingCoreCount: number;
  fallbackProtocol?: DecisionProtocol;
  onSaveFirstAction: (action: string) => void;
  onToggleFirstActionDone: () => void;
  onToggleEnvItem: (key: keyof EnvChecklist) => void;
  onStartFocusTask: (taskId: string) => void;
  onStartQuickFocus: () => void;
  onToggleTask: (taskId: string) => void;
  onSwitchMode: (mode: 'plan' | 'execute') => void;
}

const ENV_ITEMS: { key: keyof EnvChecklist; label: string; icon: typeof Smartphone }[] = [
  { key: 'phoneAway', label: '手机已物理隔离', icon: Smartphone },
  { key: 'tabsCleared', label: '无关标签已关闭', icon: EyeOff },
  { key: 'workspaceReady', label: '工作窗口已就位', icon: Compass },
];

/**
 * 首步物理动作卡 + 纯净执行态（Zero-Choice Mode）：
 * - 规划态下精简展示今日第一物理动作与一键进入执行态
 * - 执行态下隐藏待办杂音，只呈现唯一物理动作、下一件核心任务与物理环境检查
 */
export function FirstActionCard({
  firstAction,
  firstActionDone,
  envChecklist,
  executionMode,
  nextCoreTask,
  remainingCoreCount,
  fallbackProtocol,
  onSaveFirstAction,
  onToggleFirstActionDone,
  onToggleEnvItem,
  onStartFocusTask,
  onStartQuickFocus,
  onToggleTask,
  onSwitchMode,
}: FirstActionCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(firstAction);

  useEffect(() => {
    setDraft(firstAction);
  }, [firstAction]);

  const env = envChecklist ?? DEFAULT_ENV_CHECKLIST;
  const envReadyCount = Number(env.phoneAway) + Number(env.tabsCleared) + Number(env.workspaceReady);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveFirstAction(draft.trim());
    setEditing(false);
  };

  if (executionMode) {
    return (
      <div className="execution-shell">
        <section className="apple-card execution-hero-card" aria-label="纯净执行态">
          <div className="capacity-header" style={{ marginBottom: 12 }}>
            <div className="capacity-title-group">
              <span className="status-tag blue">
                <Zap size={12} />
                纯净执行态 · 只做不选
              </span>
              <span className="status-tag">
                环境就绪 {envReadyCount}/3
              </span>
            </div>
            <button
              type="button"
              className="btn btn-plain btn-compact"
              onClick={() => onSwitchMode('plan')}
            >
              返回规划视图
            </button>
          </div>

          {/* 1. 今日第一物理动作 */}
          <div className="execution-block">
            <div className="execution-step-label">STEP 1 · 第一物理动作（不思考，直接动手）</div>
            {editing ? (
              <form onSubmit={handleSubmit} className="inline-edit-row">
                <input
                  type="text"
                  className="apple-field"
                  placeholder="写到具体物理动作，例如：打开第 3 章草稿，写出第一段 200 字"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn btn-prominent btn-compact">
                  锁定
                </button>
                <button
                  type="button"
                  className="btn btn-tinted btn-compact"
                  onClick={() => {
                    setDraft(firstAction);
                    setEditing(false);
                  }}
                >
                  取消
                </button>
              </form>
            ) : firstAction ? (
              <div className={`first-action-display ${firstActionDone ? 'done' : ''}`}>
                <button
                  type="button"
                  className="check-hit"
                  onClick={onToggleFirstActionDone}
                  aria-label={firstActionDone ? '取消完成第一物理动作' : '完成第一物理动作'}
                >
                  <span className={`check-circle core ${firstActionDone ? 'checked' : ''}`}>
                    {firstActionDone && <Check size={13} strokeWidth={3} />}
                  </span>
                </button>
                <div className="first-action-text">{firstAction}</div>
                <button
                  type="button"
                  className="row-icon-btn"
                  onClick={() => setEditing(true)}
                  title="修改第一物理动作"
                  aria-label="修改第一物理动作"
                >
                  <Edit3 size={15} />
                </button>
              </div>
            ) : (
              <div className="first-action-empty">
                <span>还未写下启动动作——把第一件事具体到“打开什么文件、写完哪一段”：</span>
                <button
                  type="button"
                  className="btn btn-tinted btn-compact"
                  onClick={() => setEditing(true)}
                >
                  立即写下
                </button>
              </div>
            )}
          </div>

          {/* 2. 当前唯一核心工单 */}
          <div className="execution-block">
            <div className="execution-step-label">
              STEP 2 · 当前唯一核心工单
              {remainingCoreCount > 1 ? `（其余 ${remainingCoreCount - 1} 项已暂时收起，减少干扰）` : ''}
            </div>
            {nextCoreTask ? (
              <div className="execution-task-focus">
                <button
                  type="button"
                  className="check-hit"
                  onClick={() => onToggleTask(nextCoreTask.id)}
                  aria-label={`完成「${nextCoreTask.title}」`}
                >
                  <span className="check-circle core" />
                </button>
                <div className="task-body">
                  <div className="task-title" style={{ fontSize: 'var(--text-headline)' }}>
                    {nextCoreTask.title}
                  </div>
                  <div className="task-meta">
                    <span>预计 {formatMinutes(nextCoreTask.estimateMinutes)}</span>
                    {nextCoreTask.focusedMinutes > 0 && (
                      <span style={{ color: 'var(--green-text)', fontWeight: 600 }}>
                        已专注 {formatMinutes(nextCoreTask.focusedMinutes)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-prominent"
                  onClick={() => onStartFocusTask(nextCoreTask.id)}
                >
                  <Play size={16} />
                  立即专注
                </button>
              </div>
            ) : (
              <div className="execution-cleared-box">
                <Sparkles size={18} style={{ color: 'var(--green)' }} />
                <div>
                  <strong>今日核心必做已全部守住</strong>
                  <div className="kpi-foot">可以切换回规划态挑一项弹性加分，或提前收工奖励自己。</div>
                </div>
                <button
                  type="button"
                  className="btn btn-tinted btn-compact"
                  onClick={onStartQuickFocus}
                >
                  打开计时舱
                </button>
              </div>
            )}
          </div>

          {/* 3. 物理环境清场（消灭隐形选择题） */}
          <div className="execution-block" style={{ marginBottom: 0 }}>
            <div className="execution-step-label">STEP 3 · 物理环境清场（删除视线内的隐形选择题）</div>
            <div className="env-pill-row">
              {ENV_ITEMS.map(({ key, label, icon: Icon }) => {
                const checked = env[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={`env-pill ${checked ? 'checked' : ''}`}
                    aria-pressed={checked}
                    onClick={() => onToggleEnvItem(key)}
                  >
                    {checked ? <Check size={14} strokeWidth={2.5} /> : <Icon size={14} />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 低谷兜底协议托底提示 */}
        {fallbackProtocol && (
          <section className="apple-card fallback-banner" aria-label="低谷兜底协议">
            <ShieldCheck size={18} style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: 2 }} />
            <div>
              <div className="fallback-banner-title">
                低谷兜底协议已就位 · {fallbackProtocol.title}
              </div>
              <div className="fallback-banner-desc">{fallbackProtocol.defaultAction}</div>
            </div>
          </section>
        )}
      </div>
    );
  }

  // 规划态下的精简首步启动条
  return (
    <section className="apple-card first-action-compact" aria-label="今日第一物理动作">
      <div className="capacity-header" style={{ marginBottom: 10 }}>
        <div className="capacity-title-group">
          <h2 className="card-headline">今日第一物理动作</h2>
          <span className={`status-tag ${firstActionDone ? 'green' : firstAction ? 'blue' : ''}`}>
            {firstActionDone ? '已破冰启动' : firstAction ? '开机即做' : '未预置'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!editing && (
            <button
              type="button"
              className="btn btn-plain btn-compact"
              onClick={() => setEditing(true)}
            >
              {firstAction ? '修改' : '写下动作'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-tinted btn-compact"
            onClick={() => onSwitchMode('execute')}
          >
            <Zap size={14} />
            纯净执行态
          </button>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSubmit} className="inline-edit-row">
          <input
            type="text"
            className="apple-field"
            placeholder="精确到动作：例如「打开第 3 章草稿，写出第一段 200 字」"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn btn-prominent btn-compact">
            保存
          </button>
          <button
            type="button"
            className="btn btn-tinted btn-compact"
            onClick={() => {
              setDraft(firstAction);
              setEditing(false);
            }}
          >
            取消
          </button>
        </form>
      ) : firstAction ? (
        <div className={`first-action-display ${firstActionDone ? 'done' : ''}`}>
          <button
            type="button"
            className="check-hit"
            onClick={onToggleFirstActionDone}
            aria-label={firstActionDone ? '取消完成第一物理动作' : '完成第一物理动作'}
          >
            <span className={`check-circle core ${firstActionDone ? 'checked' : ''}`}>
              {firstActionDone && <Check size={13} strokeWidth={3} />}
            </span>
          </button>
          <div className="first-action-text">{firstAction}</div>
        </div>
      ) : (
        <p className="first-action-hint">
          不要在坐下后才想“我现在该干嘛”。写下今天（或昨晚预置好明天）最具体的第一步物理动作，坐下直接进入执行态。
        </p>
      )}

      <div className="env-pill-row" style={{ marginTop: 12 }}>
        {ENV_ITEMS.map(({ key, label, icon: Icon }) => {
          const checked = env[key];
          return (
            <button
              key={key}
              type="button"
              className={`env-pill ${checked ? 'checked' : ''}`}
              aria-pressed={checked}
              onClick={() => onToggleEnvItem(key)}
            >
              {checked ? <Check size={13} strokeWidth={2.5} /> : <Icon size={13} />}
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
