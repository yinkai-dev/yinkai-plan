import { AlertTriangle, CheckCircle2, Minus, Plus, Sparkles } from 'lucide-react';
import { DayCapacitySummary } from '../core/engine';
import { formatMinutes } from '../utils/date';

interface CapacityBarProps {
  summary: DayCapacitySummary;
  bufferRatio: number;
  onChangeBudget: (nextBudgetMinutes: number) => void;
}

/**
 * 余量护栏与今日紧迫感（Apple Fitness 双环 + 80% 精密满载标尺）
 * 内容层卡片使用纯色 --bg-cell，严格遵守 materials.md › Liquid Glass 纪律
 */
export function CapacityBar({ summary, bufferRatio, onChangeBudget }: CapacityBarProps) {
  const sweetLinePercent = Math.round((1 - bufferRatio) * 100);
  const coreWidth = Math.min(100, (summary.coreMinutes / summary.budgetMinutes) * 100);
  const bonusWidth = Math.min(
    Math.max(0, 100 - coreWidth),
    (summary.bonusMinutes / summary.budgetMinutes) * 100
  );

  const outerR = 48;
  const innerR = 36;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const outerProgress = Math.min(100, Math.max(0, summary.completionPercent)) / 100;
  const innerProgress =
    summary.coreTotal > 0 ? Math.min(1, summary.coreCompleted / summary.coreTotal) : 0;

  const zoneMeta = {
    idle: { label: '待排程', cls: '' },
    'sweet-spot': { label: '黄金余量区', cls: 'green' },
    tight: { label: '紧绷警戒', cls: 'orange' },
    overload: { label: '过载 · 破窗风险', cls: 'red' },
  }[summary.zone];

  const handleAdjustBudget = (delta: number) => {
    const next = Math.min(720, Math.max(90, summary.budgetMinutes + delta));
    onChangeBudget(next);
  };

  return (
    <section className="apple-card capacity-card" aria-label="今日余量护栏">
      <div className="capacity-header">
        <div className="capacity-title-group">
          <h2 className="card-headline">今日余量与节奏</h2>
          <span className={`status-tag ${zoneMeta.cls}`}>{zoneMeta.label}</span>
          {summary.isCoreCleared && (
            <span className="status-tag green">
              <CheckCircle2 size={13} />
              底线已守住
            </span>
          )}
        </div>

        <div className="stepper" role="group" aria-label="调整今日有效时长预算">
          <span className="stepper-label">日预算</span>
          <button
            type="button"
            onClick={() => handleAdjustBudget(-30)}
            aria-label="减少 30 分钟预算"
          >
            <Minus size={13} />
          </button>
          <strong>{formatMinutes(summary.budgetMinutes)}</strong>
          <button
            type="button"
            onClick={() => handleAdjustBudget(30)}
            aria-label="增加 30 分钟预算"
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="capacity-body">
        <div
          className="activity-rings"
          title={`外环：总进度 ${summary.completionPercent}%；内环：核心底线 ${summary.coreCompleted}/${summary.coreTotal}`}
        >
          <svg viewBox="0 0 116 116" aria-hidden="true">
            <circle className="ring-bg" cx="58" cy="58" r={outerR} strokeWidth="8" />
            <circle
              className="ring-outer"
              cx="58"
              cy="58"
              r={outerR}
              strokeWidth="8"
              strokeDasharray={outerCirc}
              strokeDashoffset={outerCirc * (1 - outerProgress)}
            />
            <circle className="ring-bg" cx="58" cy="58" r={innerR} strokeWidth="7" />
            <circle
              className="ring-inner"
              cx="58"
              cy="58"
              r={innerR}
              strokeWidth="7"
              strokeDasharray={innerCirc}
              strokeDashoffset={innerCirc * (1 - innerProgress)}
            />
          </svg>
          <div className="ring-center-text">
            <span className="ring-pct">{summary.completionPercent}%</span>
            <span className="ring-sub">今日推进</span>
          </div>
        </div>

        <div className="capacity-right">
          <div className="kpi-trio">
            <div className="kpi-cell">
              <span className="kpi-label">核心底线</span>
              <span className="kpi-val">
                {summary.coreCompleted}/{summary.coreTotal}
              </span>
              <span className="kpi-foot">共 {formatMinutes(summary.coreMinutes)}</span>
            </div>

            <div className="kpi-cell">
              <span className="kpi-label">待完成紧迫量</span>
              <span className="kpi-val">{formatMinutes(summary.remainingMinutes)}</span>
              <span className="kpi-foot">已完 {formatMinutes(summary.completedMinutes)}</span>
            </div>

            <div className="kpi-cell">
              <span className="kpi-label">
                {summary.bufferLeftMinutes >= 0 ? '安全缓冲余量' : '超出预算'}
              </span>
              <span
                className={`kpi-val ${
                  summary.zone === 'overload'
                    ? 'red'
                    : summary.zone === 'tight'
                      ? 'orange'
                      : 'green'
                }`}
              >
                {summary.bufferLeftMinutes >= 0
                  ? `+${formatMinutes(summary.bufferLeftMinutes)}`
                  : `-${formatMinutes(Math.abs(summary.bufferLeftMinutes))}`}
              </span>
              <span className="kpi-foot">建议 ≤ {formatMinutes(summary.recommendedMaxMinutes)}</span>
            </div>
          </div>

          <div className="gauge-wrap">
            <div
              className="gauge-marker"
              style={{ left: `${sweetLinePercent}%` }}
              title={`${sweetLinePercent}% 黄金满载建议线`}
            />
            <div className="gauge-track">
              <div
                className={`gauge-core ${summary.zone === 'overload' ? 'overload' : ''}`}
                style={{ width: `${coreWidth}%` }}
              />
              <div
                className={`gauge-bonus ${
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

          <div className="gauge-footer">
            <div className="legend-inline">
              <span className="legend-dot-item">
                <span className="legend-dot" style={{ background: 'var(--green)' }} />
                核心 {formatMinutes(summary.coreMinutes)}
              </span>
              <span className="legend-dot-item">
                <span className="legend-dot" style={{ background: 'var(--accent)' }} />
                弹性 {formatMinutes(summary.bonusMinutes)}
              </span>
            </div>
            <span>{sweetLinePercent}% 黄金满载标尺</span>
          </div>
        </div>
      </div>

      <div className="capacity-advice">
        {summary.zone === 'overload' ? (
          <AlertTriangle size={16} style={{ color: 'var(--red)', flexShrink: 0, marginTop: 1 }} />
        ) : summary.isCoreCleared ? (
          <CheckCircle2 size={16} style={{ color: 'var(--green)', flexShrink: 0, marginTop: 1 }} />
        ) : (
          <Sparkles size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 1 }} />
        )}
        <span>{summary.advice}</span>
      </div>
    </section>
  );
}
