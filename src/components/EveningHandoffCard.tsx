import { FormEvent, useEffect, useState } from 'react';
import { Check, CheckCircle2, Moon, Plus } from 'lucide-react';
import { EnvChecklist } from '../types/plan';

interface EveningHandoffCardProps {
  tomorrowLabel: string;
  tomorrowFirstAction: string;
  tomorrowCoreCount: number;
  eveningHandoffAt?: string;
  tomorrowEnvChecklist?: EnvChecklist;
  onSaveTomorrowHandoff: (payload: {
    firstAction: string;
    extraCoreTitle?: string;
    extraCoreMinutes?: number;
    envChecklist: EnvChecklist;
  }) => void;
}

const DEFAULT_PREP: EnvChecklist = {
  phoneAway: false,
  tabsCleared: false,
  workspaceReady: false,
};

const PREP_ITEMS: { key: keyof EnvChecklist; label: string }[] = [
  { key: 'tabsCleared', label: '已关掉无关网页标签与娱乐页面' },
  { key: 'workspaceReady', label: '已把明天第一步要用的文档/代码留在屏幕' },
  { key: 'phoneAway', label: '已决定明天专注时手机的物理隔离位置' },
];

/**
 * 晚间 5 分钟交接卡：彻底剥离「规划者（今晚）」与「执行者（明早）」
 * - 帮用户在精力低谷的夜晚写好明天的第一物理动作，顺手预排核心任务与清场桌面
 */
export function EveningHandoffCard({
  tomorrowLabel,
  tomorrowFirstAction,
  tomorrowCoreCount,
  eveningHandoffAt,
  tomorrowEnvChecklist,
  onSaveTomorrowHandoff,
}: EveningHandoffCardProps) {
  const [firstAction, setFirstAction] = useState(tomorrowFirstAction);
  const [extraCoreTitle, setExtraCoreTitle] = useState('');
  const [extraCoreMinutes, setExtraCoreMinutes] = useState(45);
  const [prep, setPrep] = useState<EnvChecklist>(tomorrowEnvChecklist ?? DEFAULT_PREP);

  useEffect(() => {
    setFirstAction(tomorrowFirstAction);
  }, [tomorrowFirstAction]);

  useEffect(() => {
    setPrep(tomorrowEnvChecklist ?? DEFAULT_PREP);
  }, [tomorrowEnvChecklist]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedAction = firstAction.trim();
    const trimmedTask = extraCoreTitle.trim();
    if (!trimmedAction && !trimmedTask) return;
    onSaveTomorrowHandoff({
      firstAction: trimmedAction,
      extraCoreTitle: trimmedTask || undefined,
      extraCoreMinutes,
      envChecklist: prep,
    });
    setExtraCoreTitle('');
  };

  const togglePrep = (key: keyof EnvChecklist) => {
    setPrep((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handoffDone = Boolean(eveningHandoffAt && tomorrowFirstAction.trim());

  return (
    <div>
      <div className="section-header-row">
        <h3 className="section-header-title">晚间 5 分钟交接 · 为 {tomorrowLabel} 铺路</h3>
        <span className="section-header-meta">
          {tomorrowLabel}已排 {tomorrowCoreCount} 项核心任务
        </span>
      </div>

      <section className="apple-card" aria-label="晚间交接为明天铺路">
        <div className="capacity-header" style={{ marginBottom: 12 }}>
          <div className="capacity-title-group">
            <Moon size={16} style={{ color: 'var(--accent-text)' }} />
            <h3 className="card-headline">今晚规划，明早只做不选</h3>
          </div>
          {handoffDone ? (
            <span className="status-tag green">
              <CheckCircle2 size={12} />
              已为{tomorrowLabel}铺好跑道
            </span>
          ) : (
            <span className="status-tag">收工前花 3 分钟填完</span>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="tomorrow-first-action">
              1. 写下{tomorrowLabel}的「第一物理动作」（具体到打开哪个文件、做完哪一步）
            </label>
            <input
              id="tomorrow-first-action"
              type="text"
              className="apple-field"
              placeholder="例：坐下打开论文第 3 节，先写完实验分析第一段 200 字"
              value={firstAction}
              onChange={(e) => setFirstAction(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="tomorrow-core-task">
              2. 顺手为{tomorrowLabel}加一条核心底线任务（可选）
            </label>
            <div className="composer-top">
              <input
                id="tomorrow-core-task"
                type="text"
                className="apple-field"
                placeholder={`添加到${tomorrowLabel}的核心必做...`}
                value={extraCoreTitle}
                onChange={(e) => setExtraCoreTitle(e.target.value)}
              />
              <select
                className="apple-field"
                style={{ width: 96, flexShrink: 0, padding: '0 10px' }}
                value={extraCoreMinutes}
                onChange={(e) => setExtraCoreMinutes(Number(e.target.value))}
                aria-label="明日任务预计耗时"
              >
                <option value={25}>25m</option>
                <option value={45}>45m</option>
                <option value={60}>1h</option>
                <option value={90}>1.5h</option>
                <option value={120}>2h</option>
              </select>
            </div>
          </div>

          <div className="field-group" style={{ marginBottom: 14 }}>
            <span className="field-label">3. 收工清场检查（明天掀开电脑直接开工）</span>
            <div className="prep-check-list">
              {PREP_ITEMS.map((item) => {
                const checked = prep[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`prep-check-row ${checked ? 'checked' : ''}`}
                    aria-pressed={checked}
                    onClick={() => togglePrep(item.key)}
                  >
                    <span className={`check-circle core ${checked ? 'checked' : ''}`}>
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="kpi-foot">
              保存后自动同步云端，明天打开首页顶部即亮出这一步。
            </span>
            <button
              type="submit"
              className="btn btn-tinted btn-compact"
              disabled={!firstAction.trim() && !extraCoreTitle.trim()}
            >
              <Plus size={15} />
              {handoffDone ? '更新明日交接' : `锁定${tomorrowLabel}跑道`}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
