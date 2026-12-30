import { Flame, Shield } from 'lucide-react';
import { GamificationStats } from '../core/engine';
import { formatMinutes } from '../utils/date';

interface GamificationCardProps {
  stats: GamificationStats;
}

/**
 * 防破窗连胜、护盾机制与成长等级卡
 */
export function GamificationCard({ stats }: GamificationCardProps) {
  const xpPercent = Math.min(100, Math.round((stats.currentLevelXp / stats.nextLevelXp) * 100));

  return (
    <section className="card" aria-label="防破窗连胜与等级">
      <div className="card-header">
        <h2 className="card-title">防破窗与成长</h2>
        <span className="pill pill-terracotta">
          Lv.{stats.level} · {stats.levelTitle}
        </span>
      </div>

      <div className="streak-grid">
        <div className="streak-tile">
          <div className="stat-label">连续守住底线</div>
          <div className="streak-number">
            <Flame size={19} />
            {stats.currentStreak}
            <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-muted)' }}>
              天
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
            历史最佳 {stats.bestStreak} 天
          </div>
        </div>

        <div className="streak-tile">
          <div className="stat-label">防破窗护盾</div>
          <div className="shield-row">
            {[0, 1].map((idx) => {
              const filled = idx < stats.shieldsAvailable;
              return (
                <div
                  key={idx}
                  className={`shield-slot ${filled ? 'filled' : ''}`}
                  title={filled ? '已就绪：偶发漏打卡时自动抵御破窗' : '未获取'}
                >
                  <Shield size={14} />
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 7 }}>
            {stats.shieldsAvailable >= 2
              ? '双盾已满格'
              : `再守 ${stats.daysToNextShield} 天锻造下一枚`}
          </div>
        </div>
      </div>

      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            color: 'var(--text-secondary)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>总经验 {stats.totalXp} XP</span>
          <span style={{ color: 'var(--text-muted)' }}>
            {stats.currentLevelXp} / {stats.nextLevelXp}
          </span>
        </div>
        <div className="xp-bar-track">
          <div className="xp-bar-fill" style={{ width: `${xpPercent}%` }} />
        </div>
        <div className="card-footnote" style={{ marginTop: 8 }}>
          <span>守住底线 {stats.totalCoreClearedDays} 天</span>
          <span>累计有效专注 {formatMinutes(stats.totalFocusedMinutes)}</span>
        </div>
      </div>
    </section>
  );
}
