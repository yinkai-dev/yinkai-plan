import { useState } from 'react';
import { Clock, Flame, Library, Scale, Shield, Trophy } from 'lucide-react';
import {
  AchievementBadge,
  GamificationStats,
  HeatmapCell,
  LOCATION_META,
} from '../core/engine';
import { formatMinutes } from '../utils/date';

interface HeatmapAndBadgesProps {
  stats: GamificationStats;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

type HeatmapMode = 'plan' | 'location';

function renderBadgeIcon(icon: AchievementBadge['icon']) {
  switch (icon) {
    case 'library':
      return <Library size={17} />;
    case 'flame':
      return <Flame size={17} />;
    case 'shield':
      return <Shield size={17} />;
    case 'scale':
      return <Scale size={17} />;
    case 'trophy':
      return <Trophy size={17} />;
    case 'clock':
      return <Clock size={17} />;
  }
}

/**
 * 16 周双视角热力图与 Apple 风格效率勋章墙
 */
export function HeatmapAndBadges({
  stats,
  selectedDate,
  onSelectDate,
}: HeatmapAndBadgesProps) {
  const [mode, setMode] = useState<HeatmapMode>('plan');
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const activeCell =
    hoveredCell ??
    stats.heatmap.find((c) => c.date === selectedDate) ??
    stats.heatmap[stats.heatmap.length - 1];

  const getCellClass = (cell: HeatmapCell) => {
    const selectedCls = cell.date === selectedDate ? 'selected-day' : '';
    if (mode === 'location') {
      if (cell.location === 'library') return `heat-cell lib-2 ${selectedCls}`;
      if (cell.isPublicPlace) return `heat-cell lib-1 ${selectedCls}`;
      return `heat-cell ${selectedCls}`;
    }
    if (cell.shieldProtected) return `heat-cell shield-day ${selectedCls}`;
    if (cell.planLevel > 0) return `heat-cell plan-${cell.planLevel} ${selectedCls}`;
    return `heat-cell ${selectedCls}`;
  };

  return (
    <div>
      <section className="apple-card" aria-label="16 周节奏足迹热力图">
        <div className="capacity-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="card-headline">16 周节奏足迹</h2>
            <div className="kpi-foot" style={{ marginTop: 2 }}>
              点击任意日期格子可切回「今日计划」查看当天记录
            </div>
          </div>

          <div className="segmented" role="group" aria-label="热力图视角切换">
            <button
              type="button"
              aria-pressed={mode === 'plan'}
              onClick={() => setMode('plan')}
            >
              计划守卫
            </button>
            <button
              type="button"
              aria-pressed={mode === 'location'}
              onClick={() => setMode('location')}
            >
              图书馆出征
            </button>
          </div>
        </div>

        <div className="heatmap-container">
          <div className="heatmap-grid" onMouseLeave={() => setHoveredCell(null)}>
            {stats.heatmap.map((cell) => (
              <button
                key={cell.date}
                type="button"
                className={getCellClass(cell)}
                onMouseEnter={() => setHoveredCell(cell)}
                onClick={() => onSelectDate(cell.date)}
                title={`${cell.date} · 核心 ${cell.coreCompleted}/${cell.coreTotal}`}
                aria-label={`查看 ${cell.date} 的计划记录`}
              />
            ))}
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 'var(--text-caption-1)',
              color: 'var(--label-2)',
            }}
            aria-hidden="true"
          >
            <span>少</span>
            {(mode === 'plan'
              ? ['var(--heat-0)', 'var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)']
              : ['var(--heat-0)', 'var(--heat-lib-2)', 'var(--heat-lib-3)']
            ).map((bg, i) => (
              <span
                key={i}
                style={{ width: 10, height: 10, borderRadius: 2.5, background: bg, display: 'inline-block' }}
              />
            ))}
            <span>多</span>
          </div>
        </div>

        {activeCell && (
          <div className="heat-summary-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--label)', fontVariantNumeric: 'tabular-nums' }}>
                {activeCell.date}
              </strong>
              <span>
                核心底线 {activeCell.coreCompleted}/{activeCell.coreTotal}
                {activeCell.isCoreCleared ? '（已守住）' : ''}
              </span>
              {activeCell.bonusCompleted > 0 && <span>弹性 +{activeCell.bonusCompleted}</span>}
              {activeCell.shieldProtected && <span className="status-tag blue">护盾守护</span>}
              {activeCell.location && (
                <span className="status-tag green">
                  {LOCATION_META[activeCell.location].shortLabel}
                </span>
              )}
            </div>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              有效专注 {formatMinutes(activeCell.focusedMinutes)}
            </span>
          </div>
        )}
      </section>

      <div className="section-header-row">
        <h3 className="section-header-title">
          效率勋章 · {stats.achievements.filter((a) => a.unlocked).length}/{stats.achievements.length}
        </h3>
        <span className="section-header-meta">正向反馈加固「余量计划 + 去图书馆」双引擎</span>
      </div>

      <div className="badges-grid">
        {stats.achievements.map((badge) => (
          <div key={badge.id} className={`badge-tile ${badge.unlocked ? 'unlocked' : ''}`}>
            <div className="badge-icon-circle">{renderBadgeIcon(badge.icon)}</div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 'var(--text-subhead)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span>{badge.title}</span>
                <span className={`status-tag ${badge.unlocked ? 'green' : ''}`}>
                  {badge.unlocked ? '已解锁' : badge.progressText}
                </span>
              </div>
              <div style={{ fontSize: 'var(--text-footnote)', color: 'var(--label-2)', marginTop: 4 }}>
                {badge.description}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
