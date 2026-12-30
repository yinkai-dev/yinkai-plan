import { useState } from 'react';
import { Award, Clock, Flame, Library, Scale, Shield, Trophy } from 'lucide-react';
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
      return <Library size={16} />;
    case 'flame':
      return <Flame size={16} />;
    case 'shield':
      return <Shield size={16} />;
    case 'scale':
      return <Scale size={16} />;
    case 'trophy':
      return <Trophy size={16} />;
    case 'clock':
      return <Clock size={16} />;
  }
}

/**
 * 近 16 周双模式热力图（计划守卫 / 图书馆出征）与微浮雕勋章墙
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
    <section className="card bottom-section" aria-label="习惯热力图与成就徽章">
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 className="card-title">16 周节奏足迹</h2>
          <span className="card-kicker">点击任意日期格子可回看当天计划</span>
        </div>

        <div className="segmented" role="group" aria-label="热力图模式切换">
          <button
            type="button"
            className={mode === 'plan' ? 'active-core' : ''}
            onClick={() => setMode('plan')}
          >
            计划守卫
          </button>
          <button
            type="button"
            className={mode === 'location' ? 'active-bonus' : ''}
            onClick={() => setMode('location')}
          >
            图书馆出征
          </button>
        </div>
      </div>

      <div className="heatmap-wrap">
        <div className="heatmap-grid" onMouseLeave={() => setHoveredCell(null)}>
          {stats.heatmap.map((cell) => (
            <button
              key={cell.date}
              type="button"
              className={getCellClass(cell)}
              onMouseEnter={() => setHoveredCell(cell)}
              onClick={() => onSelectDate(cell.date)}
              title={`${cell.date} · 核心 ${cell.coreCompleted}/${cell.coreTotal}`}
              aria-label={`查看 ${cell.date} 的记录`}
            />
          ))}
        </div>

        <div className="heat-legend" aria-hidden="true">
          <span>少</span>
          {mode === 'plan' ? (
            <>
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-0)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-1)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-2)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-3)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-4)' }} />
            </>
          ) : (
            <>
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-0)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-lib-2)' }} />
              <span className="heat-legend-swatch" style={{ background: 'var(--heat-lib-3)' }} />
            </>
          )}
          <span>多</span>
        </div>
      </div>

      {activeCell && (
        <div className="heat-tooltip">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
              {activeCell.date}
            </strong>
            <span>
              核心底线 {activeCell.coreCompleted}/{activeCell.coreTotal}
              {activeCell.isCoreCleared ? '（已守住）' : ''}
            </span>
            {activeCell.bonusCompleted > 0 && <span>弹性 +{activeCell.bonusCompleted}</span>}
            {activeCell.shieldProtected && <span className="pill pill-slate">护盾守护</span>}
            {activeCell.location && (
              <span className="pill pill-sage">{LOCATION_META[activeCell.location].shortLabel}</span>
            )}
          </div>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            有效专注 {formatMinutes(activeCell.focusedMinutes)}
          </span>
        </div>
      )}

      <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
        <div className="tier-header" style={{ marginBottom: 4 }}>
          <div className="tier-title">
            <Award size={15} style={{ color: 'var(--terracotta)' }} />
            效率勋章
            <span className="tier-count">
              {stats.achievements.filter((a) => a.unlocked).length}/{stats.achievements.length}
            </span>
          </div>
          <span className="tier-desc">以持续的正向反馈加固「余量计划 + 去图书馆」双引擎</span>
        </div>

        <div className="badges-grid">
          {stats.achievements.map((badge) => (
            <div
              key={badge.id}
              className={`achievement-card ${badge.unlocked ? 'unlocked' : ''}`}
            >
              <div className="achievement-icon">{renderBadgeIcon(badge.icon)}</div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <span>{badge.title}</span>
                  <span
                    className={`pill ${badge.unlocked ? 'pill-sage' : 'pill-muted'}`}
                    style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                  >
                    {badge.unlocked ? '已解锁' : badge.progressText}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                  {badge.description}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
