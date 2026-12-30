import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  Repeat,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PROTOCOL_CATEGORY_META } from '../core/engine';
import { DecisionProtocol, FrictionLogItem, ProtocolCategory } from '../types/plan';

interface ProtocolsViewProps {
  protocols: DecisionProtocol[];
  frictionLogs: FrictionLogItem[];
  onAddProtocol: (payload: {
    title: string;
    category: ProtocolCategory;
    trigger: string;
    defaultAction: string;
    cycleDays: number;
    fromFrictionId?: string;
  }) => void;
  onToggleProtocol: (protocolId: string) => void;
  onDeleteProtocol: (protocolId: string) => void;
  onLoadStarterProtocols: () => void;
  onAddFrictionLog: (scenario: string, dilemma: string) => void;
  onToggleFrictionResolved: (frictionId: string) => void;
  onDeleteFrictionLog: (frictionId: string) => void;
}

const CATEGORIES: ProtocolCategory[] = ['startup', 'energy', 'environment', 'fallback'];
const CYCLE_PRESETS = [14, 30, 90];

/**
 * 默认协议与决策卡点扫描视图：
 * - 上半区：30 天周期默认协议（把高频、低乐趣、高摩擦的日常决策交由习惯系统自动运行）
 * - 下半区：决策卡点扫描（随手记下停顿超过 30 秒的内心拉扯，一键转化为永久默认协议）
 */
export function ProtocolsView({
  protocols,
  frictionLogs,
  onAddProtocol,
  onToggleProtocol,
  onDeleteProtocol,
  onLoadStarterProtocols,
  onAddFrictionLog,
  onToggleFrictionResolved,
  onDeleteFrictionLog,
}: ProtocolsViewProps) {
  const [filterCat, setFilterCat] = useState<ProtocolCategory | 'all'>('all');
  const [showComposer, setShowComposer] = useState(false);

  // 新建协议表单状态
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProtocolCategory>('startup');
  const [trigger, setTrigger] = useState('');
  const [defaultAction, setDefaultAction] = useState('');
  const [cycleDays, setCycleDays] = useState(30);
  const [convertingFrictionId, setConvertingFrictionId] = useState<string | null>(null);

  // 决策卡点扫描表单状态
  const [scenario, setScenario] = useState('');
  const [dilemma, setDilemma] = useState('');

  const activeProtocolCount = protocols.filter((p) => p.active).length;
  const resolvedFrictionCount = frictionLogs.filter((f) => f.resolved).length;
  const openFrictions = frictionLogs.filter((f) => !f.resolved);
  const resolvedFrictions = frictionLogs.filter((f) => f.resolved);

  const visibleProtocols =
    filterCat === 'all' ? protocols : protocols.filter((p) => p.category === filterCat);

  const handleSubmitProtocol = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !defaultAction.trim()) return;
    onAddProtocol({
      title: title.trim(),
      category,
      trigger: trigger.trim() || '每次触发该场景时',
      defaultAction: defaultAction.trim(),
      cycleDays,
      fromFrictionId: convertingFrictionId ?? undefined,
    });
    setTitle('');
    setTrigger('');
    setDefaultAction('');
    setCycleDays(30);
    setConvertingFrictionId(null);
    setShowComposer(false);
  };

  const handleConvertFriction = (item: FrictionLogItem) => {
    setConvertingFrictionId(item.id);
    setTitle(`消灭「${item.scenario.slice(0, 14)}」纠结`);
    setTrigger(item.scenario);
    setDefaultAction('');
    setCategory('energy');
    setShowComposer(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitFriction = (e: FormEvent) => {
    e.preventDefault();
    if (!scenario.trim() || !dilemma.trim()) return;
    onAddFrictionLog(scenario.trim(), dilemma.trim());
    setScenario('');
    setDilemma('');
  };

  return (
    <div>
      {/* 顶部三联摘要卡 */}
      <div className="stats-strip">
        <div className="stat-card">
          <div className="kpi-label">运行中的周期协议</div>
          <div className="stat-big">
            <span>{activeProtocolCount}</span>
            <span className="kpi-foot">/ {protocols.length} 条</span>
          </div>
          <div className="kpi-foot">默认不思考，把前额叶留给硬核难题</div>
        </div>

        <div className="stat-card">
          <div className="kpi-label">已消灭的高频卡点</div>
          <div className="stat-big" style={{ color: 'var(--green-text)' }}>
            <span>{resolvedFrictionCount}</span>
            <span className="kpi-foot">项</span>
          </div>
          <div className="kpi-foot">每消灭 1 个微决策，全天多一份心流余量</div>
        </div>

        <div className="stat-card">
          <div className="kpi-label">待改造的决策漏水口</div>
          <div className="stat-big" style={{ color: openFrictions.length > 0 ? 'var(--orange-text)' : 'var(--label)' }}>
            <span>{openFrictions.length}</span>
            <span className="kpi-foot">项</span>
          </div>
          <div className="kpi-foot">挑最烦人的 Top 2~3 开刀即可</div>
        </div>
      </div>

      {/* 宽屏双栏工作区：左列 30 天周期默认协议，右列决策卡点扫描 */}
      <div className="protocols-desktop-grid">
        <div className="desktop-primary-col">
          {/* 1. 30 天周期默认协议 */}
          <div className="section-header-row">
            <h2 className="section-header-title">30 天周期默认协议 · 允许破例，但默认不思考</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              {protocols.length === 0 && (
                <button
                  type="button"
                  className="btn btn-plain btn-compact"
                  onClick={onLoadStarterProtocols}
                >
                  <Sparkles size={14} />
                  载入 3 条推荐协议
                </button>
              )}
              <button
                type="button"
                className="btn btn-tinted btn-compact"
                onClick={() => {
                  setConvertingFrictionId(null);
                  setShowComposer((v) => !v);
                }}
              >
                <Plus size={14} />
                {showComposer ? '收起表单' : '新增默认协议'}
              </button>
            </div>
          </div>

      {showComposer && (
        <form className="apple-card" onSubmit={handleSubmitProtocol}>
          <div className="capacity-header" style={{ marginBottom: 12 }}>
            <h3 className="card-headline">
              {convertingFrictionId ? '将卡点升级为周期默认协议' : '新建周期默认协议'}
            </h3>
            <div className="duration-chips" role="group" aria-label="协议周期">
              {CYCLE_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`duration-chip ${cycleDays === days ? 'selected' : ''}`}
                  onClick={() => setCycleDays(days)}
                >
                  {days}天周期
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid">
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="protocol-title">
                协议名称
              </label>
              <input
                id="protocol-title"
                type="text"
                className="apple-field"
                placeholder="例如：工作日午餐默认轮换"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="protocol-category">
                所属维度
              </label>
              <select
                id="protocol-category"
                className="apple-field"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProtocolCategory)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROTOCOL_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="protocol-trigger">
              触发场景（什么时候自动启动？）
            </label>
            <input
              id="protocol-trigger"
              type="text"
              className="apple-field"
              placeholder="例如：工作日中午 12:00 准备吃饭时"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="protocol-action">
              默认动作（直接执行，不再反复权衡）
            </label>
            <input
              id="protocol-action"
              type="text"
              className="apple-field"
              placeholder="例如：按周一/三/五固定 3 家常点清单直接下单，周末再自由探索"
              value={defaultAction}
              onChange={(e) => setDefaultAction(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-tinted btn-compact"
              onClick={() => {
                setShowComposer(false);
                setConvertingFrictionId(null);
              }}
            >
              取消
            </button>
            <button type="submit" className="btn btn-prominent btn-compact">
              <Check size={15} />
              保存协议
            </button>
          </div>
        </form>
      )}

      {/* 分类筛选条 */}
      <div className="protocol-filter-bar">
        <div className="segmented" role="group" aria-label="按协议分类筛选">
          <button
            type="button"
            aria-pressed={filterCat === 'all'}
            onClick={() => setFilterCat('all')}
          >
            全部
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={filterCat === cat}
              onClick={() => setFilterCat(cat)}
            >
              {PROTOCOL_CATEGORY_META[cat].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="grouped-list">
        {visibleProtocols.length === 0 ? (
          <div className="empty-row">
            暂无该分类下的默认协议。只挑最耗神的 2~3 个高频小选择固化下来就够了。
          </div>
        ) : (
          visibleProtocols.map((p) => (
            <div key={p.id} className={`grouped-row protocol-row ${p.active ? '' : 'paused'}`}>
              <button
                type="button"
                className="check-hit"
                onClick={() => onToggleProtocol(p.id)}
                aria-label={p.active ? `暂停协议「${p.title}」` : `启用协议「${p.title}」`}
              >
                <span className={`check-circle core ${p.active ? 'checked' : ''}`}>
                  {p.active && <Check size={13} strokeWidth={3} />}
                </span>
              </button>

              <div className="task-body">
                <div className="protocol-title-line">
                  <span className="task-title">{p.title}</span>
                  <span className="status-tag blue">
                    {PROTOCOL_CATEGORY_META[p.category].shortLabel}
                  </span>
                  <span className="status-tag">
                    <Repeat size={11} />
                    {p.cycleDays}天周期
                  </span>
                </div>
                <div className="protocol-rule">
                  <span className="protocol-rule-trigger">当：{p.trigger}</span>
                  <ArrowRight size={13} style={{ flexShrink: 0, color: 'var(--label-2)' }} />
                  <span className="protocol-rule-action">{p.defaultAction}</span>
                </div>
              </div>

              <div className="row-actions">
                <button
                  type="button"
                  className="row-icon-btn danger"
                  onClick={() => onDeleteProtocol(p.id)}
                  title="删除协议"
                  aria-label={`删除协议「${p.title}」`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

        </div>

        <div className="desktop-inspector-col">
          {/* 2. 决策卡点扫描 */}
          <div className="section-header-row">
            <h2 className="section-header-title">决策卡点扫描 · 捕获“隐形扣血源”</h2>
            <span className="section-header-meta">停顿超过 30 秒随手记</span>
          </div>

          <form className="composer-card" onSubmit={handleSubmitFriction}>
            <div className="friction-form-stack">
              <input
                type="text"
                className="apple-field"
                placeholder="触发场景（例：下午 3 点写完一节）"
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
                aria-label="卡点触发场景"
              />
              <input
                type="text"
                className="apple-field"
                placeholder="内心拉扯的问题（例：要不要先刷 10 分钟手机？）"
                value={dilemma}
                onChange={(e) => setDilemma(e.target.value)}
                aria-label="内心拉扯的问题"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="kpi-foot">
                积累 2~3 天后，挑最烦人的点「转为协议」永久消灭。
              </span>
              <button
                type="submit"
                className="btn btn-prominent btn-compact"
                disabled={!scenario.trim() || !dilemma.trim()}
              >
                <Scissors size={14} />
                记下卡点
              </button>
            </div>
          </form>

      <div className="grouped-list">
        {frictionLogs.length === 0 ? (
          <div className="empty-row">
            还没有记录卡点。今天只要发现自己在一个无聊的小决定上纠结超过 30 秒，就顺手丢进来。
          </div>
        ) : (
          [...openFrictions, ...resolvedFrictions].map((item) => (
            <div key={item.id} className={`grouped-row ${item.resolved ? 'completed' : ''}`}>
              <button
                type="button"
                className="check-hit"
                onClick={() => onToggleFrictionResolved(item.id)}
                aria-label={item.resolved ? '标为待处理' : '标为已消灭'}
              >
                <span className={`check-circle bonus ${item.resolved ? 'checked' : ''}`}>
                  {item.resolved && <Check size={13} strokeWidth={3} />}
                </span>
              </button>

              <div className="task-body">
                <div className="task-title">{item.dilemma}</div>
                <div className="task-meta">
                  <span>场景：{item.scenario}</span>
                  {item.resolved && (
                    <span style={{ color: 'var(--green-text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <CheckCircle2 size={12} />
                      已消灭
                    </span>
                  )}
                </div>
              </div>

              <div className="row-actions">
                {!item.resolved && (
                  <button
                    type="button"
                    className="btn btn-tinted btn-compact"
                    onClick={() => handleConvertFriction(item)}
                  >
                    转为协议
                  </button>
                )}
                <button
                  type="button"
                  className="row-icon-btn danger"
                  onClick={() => onDeleteFrictionLog(item.id)}
                  title="删除记录"
                  aria-label={`删除卡点「${item.dilemma}」`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
