import { AlertTriangle, CheckCircle2, Minus, Plus, Sparkles } from 'lucide-react';
import { DayCapacitySummary } from '../core/engine';
import { formatMinutes } from '../utils/date';

interface CapacityBarProps {
  summary: DayCapacitySummary;
  bufferRatio: number;
  onChangeBudget: (nextBudgetMinutes: number) => void;
}

/**
 * 余量护栏与今日紧迫感状态卡（Apple 双环进度 + 精密 80% 刻度标尺）
 * - 外环（鼠尾草绿）：今日整体推进完成度
 * - 内环（陶土暖橙）：核心必做底线完成度
 */
export function CapacityBar({ summary, bufferRatio, onChangeBudget }: CapacityBarProps) {
  const sweetLinePercent = Math.round((1 - bufferRatio) * 100);
  const coreWidth = Math.min(100, (summary.coreMinutes / summary.budgetMinutes) * 100);
  const bonusWidth = Math.min(
    Math.max(0, 100 - coreWidth),
    (summary.bonusMinutes / summary.budgetMinutes) * 100
  );

  // SVG 双环几何参数
  const outerR = 46;
  const innerR = 35;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const outerProgress = Math.min(100, Math.max(0, summary.completionPercent)) / 100;
  const innerProgress =
    summary.coreTotal > 0 ? Math.min(1, summary.coreCompleted / summary.coreTotal) : 0;

  const zoneMeta = {
    idle: { label: '待规划', cls: 'pill-muted' },
    'sweet-spot': { label: '黄金余量区', cls: 'pill-sage' },
    tight: { label: '紧绷警戒', cls: 'pill-ochre' },
    overload: { label: '过载 · 破窗风险', cls: 'pill-crimson' },
  }[summary.zone];

  const handleAdjustBudget = (delta: number) => {
    const next = Math.min(720, Math.max(90, summary.budgetMinutes + delta));
    onChangeBudget(next);
  };

  return (
    <section className="card" aria-label="今日余量护栏">
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="card-title">今日余量与节奏</h2>
          <span className={`pill ${zoneMeta.cls}`}>{zoneMeta.label}</span>
          {summary.isCoreCleared && (
            <span className="pill pill-sage">
              <CheckCircle2 size={12} strokeWidth={2.2} />
              底线已守住
            </span>
          )}
        </div>

        <div className="budget-stepper" title="调整今日有效可用时长预算">
          <span>日预算</span>
          <button
            type="button"
            onClick={() => handleAdjustBudget(-30)}
            aria-label="减少30分钟预算"
          >
            <Minus size={12} />
          </button>
          <strong style={{ minWidth: 44, textAlign: 'center', color: 'var(--text)' }}>
            {formatMinutes(summary.budgetMinutes)}
          </strong>
          <button
            type="button"
            onClick={() => handleAdjustBudget(30)}
            aria-label="增加30分钟预算"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>

      <div className="capacity-hero">
        <div
          className="ring-widget"
          title={`外环：总进度 ${summary.completionPercent}%；内环：核心底线 ${summary.coreCompleted}/${summary.coreTotal}`}
        >
          <svg className="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
            <circle className="ring-track" cx="56" cy="56" r={outerR} strokeWidth="7" />
            <circle
              className="ring-progress-outer"
              cx="56"
              cy="56"
              r={outerR}
              strokeWidth="7"
              strokeDasharray={outerCirc}
              strokeDashoffset={outerCirc * (1 - outerProgress)}
            />
            <circle className="ring-track" cx="56" cy="56" r={innerR} strokeWidth="6" />
            <circle
              className="ring-progress-inner"
              cx="56"
              cy="56"
              r={innerR}
              strokeWidth="6"
              strokeDasharray={innerCirc}
              strokeDashoffset={innerCirc * (1 - innerProgress)}
            />
          </svg>
          <div className="ring-center">
            <span className="ring-percent">{summary.completionPercent}%</span>
            <span className="ring-caption">今日推进</span>
          </div>
        </div>

        <div className="capacity-stats-col">
          <div className="capacity-stats-row">
            <div className="stat-unit">
              <span className="stat-label">核心底线</span>
              <span className="stat-number">
                {summary.coreCompleted}/{summary.coreTotal}
              </span>
              <span className="stat-sub">共 {formatMinutes(summary.coreMinutes)}</span>
            </div>

            <div className="stat-unit">
              <span className="stat-label">待完成紧迫量</span>
              <span className="stat-number">{formatMinutes(summary.remainingMinutes)}</span>
              <span className="stat-sub">
                已完 {formatMinutes(summary.completedMinutes)}
              </span>
            </div>

            <div className="stat-unit">
              <span className="stat-label">
                {summary.bufferLeftMinutes >= 0 ? '安全余量' : '超出预算'}
              </span>
              <span
                className={`stat-number ${
                  summary.zone === 'overload'
                    ? 'crimson'
                    : summary.zone === 'tight'
                      ? 'ochre'
                      : 'sage'
                }`}
              >
                {summary.bufferLeftMinutes >= 0
                  ? `+${formatMinutes(summary.bufferLeftMinutes)}`
                  : `-${formatMinutes(Math.abs(summary.bufferLeftMinutes))}`}
              </span>
              <span className="stat-sub">建议 ≤ {formatMinutes(summary.recommendedMaxMinutes)}</span>
            </div>
          </div>

          <div className="ruler-section">
            <div className="ruler-track-wrap">
              <div
                className="ruler-tick"
                style={{ left: `${sweetLinePercent}%` }}
                title={`${sweetLinePercent}% 黄金满载建议线（${formatMinutes(summary.recommendedMaxMinutes)}）`}
              />
              <div className="ruler-track">
                <div
                  className={`ruler-seg-core ${summary.zone === 'overload' ? 'overload' : ''}`}
                  style={{ width: `${coreWidth}%` }}
                />
                <div
                  className={`ruler-seg-bonus ${
                    summary.zone === 'overload'
                      ? 'overload'
                      : summary.zone === 'tight'
                        ? 'tight'
                        : ''
                  }`}
                  style={{ width: `${bonusWidth}%` }}
                />
              </div>
            </div>

            <div className="ruler-meta">
              <div className="legend-dots">
                <span className="dot-item">
                  <span className="dot" style={{ background: 'var(--sage)' }} />
                  核心 {formatMinutes(summary.coreMinutes)}
                </span>
                <span className="dot-item">
                  <span className="dot" style={{ background: 'var(--terracotta)' }} />
                  弹性 {formatMinutes(summary.bonusMinutes)}
                </span>
              </div>
              <span>{sweetLinePercent}% 黄金满载标尺</span>
            </div>
          </div>
        </div>
      </div>

      <div className={`editorial-note ${summary.zone}`}>
        {summary.zone === 'overload' ? (
          <AlertTriangle size={15} style={{ color: 'var(--crimson)', flexShrink: 0, marginTop: 2 }} />
        ) : summary.isCoreCleared ? (
          <CheckCircle2 size={15} style={{ color: 'var(--sage)', flexShrink: 0, marginTop: 2 }} />
        ) : (
          <Sparkles size={15} style={{ color: 'var(--terracotta)', flexShrink: 0, marginTop: 2 }} />
        )}
        <span>{summary.advice}</span>
      </div>
    </section>
  );
}
