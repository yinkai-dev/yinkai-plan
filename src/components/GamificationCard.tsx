import { Flame, Shield } from 'lucide-react';
import { GamificationStats } from '../core/engine';
import { formatMinutes } from '../utils/date';

interface GamificationCardProps {
  stats: GamificationStats;
}

/**
 * Apple Health 风格防破窗连胜、护盾与成长三联数据卡
 */
export function GamificationCard({ stats }: GamificationCardProps) {
  const xpPercent = Math.min(100, Math.round((stats.currentLevelXp / stats.nextLevelXp) * 100));

  return (
    <section className="stats-strip" aria-label="防破窗连胜与成长统计">
      <div className="stat-card">
        <span className="kpi-label">连续守住底线</span>
        <div className="stat-big" style={{ color: 'var(--orange-text)' }}>
          <Flame size={22} style={{ color: 'var(--orange)' }} />
          {stats.currentStreak}
          <span style={{ fontSize: 'var(--text-footnote)', fontWeight: 500, color: 'var(--label-2)' }}>
            天
          </span>
        </div>
        <div className="kpi-foot">历史最佳 {stats.bestStreak} 天 · 累计 {stats.totalCoreClearedDays} 天</div>
      </div>

      <div className="stat-card">
        <span className="kpi-label">防破窗护盾（上限 2）</span>
        <div className="shield-pair">
          {[0, 1].map((idx) => {
            const filled = idx < stats.shieldsAvailable;
            return (
              <div
                key={idx}
                className={`shield-box ${filled ? 'active' : ''}`}
                title={filled ? '已就绪：偶发漏打卡时自动抵御破窗' : '未锻造'}
              >
                <Shield size={16} />
              </div>
            );
          })}
        </div>
        <div className="kpi-foot">
          {stats.shieldsAvailable >= 2
            ? '双盾已满格，安心推进'
            : `再守 ${stats.daysToNextShield} 天锻造下一枚`}
        </div>
      </div>

      <div className="stat-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="kpi-label">成长等级</span>
          <span className="status-tag blue">
            Lv.{stats.level} · {stats.levelTitle}
          </span>
        </div>
        <div className="xp-track">
          <div className="xp-fill" style={{ width: `${xpPercent}%` }} />
        </div>
        <div className="kpi-foot" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>总经验 {stats.totalXp} XP</span>
          <span>有效专注 {formatMinutes(stats.totalFocusedMinutes)}</span>
        </div>
      </div>
    </section>
  );
}
