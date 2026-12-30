import { useEffect, useState } from 'react';
import { Building2, Coffee, Home, Library, MapPin, Users } from 'lucide-react';
import { LOCATION_META } from '../core/engine';
import { LocationCheckIn, LocationType } from '../types/plan';

interface LocationCheckInCardProps {
  checkIn?: LocationCheckIn;
  recent30PublicDays: number;
  totalLibraryDays: number;
  onSaveCheckIn: (checkIn: LocationCheckIn) => void;
}

const LOCATION_LIST: { id: LocationType; icon: typeof Library }[] = [
  { id: 'library', icon: Library },
  { id: 'cafe', icon: Coffee },
  { id: 'office', icon: Building2 },
  { id: 'home', icon: Home },
];

/**
 * 图书馆 / 人多的地方 出征打卡卡片（Apple Wallet 自习通行证风格）
 */
export function LocationCheckInCard({
  checkIn,
  recent30PublicDays,
  totalLibraryDays,
  onSaveCheckIn,
}: LocationCheckInCardProps) {
  const [selectedLoc, setSelectedLoc] = useState<LocationType>(checkIn?.location ?? 'library');
  const [placeLabel, setPlaceLabel] = useState(checkIn?.placeLabel ?? '');
  const [companion, setCompanion] = useState(checkIn?.companion ?? '');
  const [editing, setEditing] = useState(!checkIn);

  useEffect(() => {
    setSelectedLoc(checkIn?.location ?? 'library');
    setPlaceLabel(checkIn?.placeLabel ?? '');
    setCompanion(checkIn?.companion ?? '');
    setEditing(!checkIn);
  }, [checkIn]);

  const handleConfirm = () => {
    onSaveCheckIn({
      location: selectedLoc,
      placeLabel: placeLabel.trim() || undefined,
      companion: companion.trim() || undefined,
      checkedInAt: new Date().toISOString(),
    });
    setEditing(false);
  };

  const activeMeta = checkIn ? LOCATION_META[checkIn.location] : LOCATION_META[selectedLoc];

  return (
    <section className="card" aria-label="图书馆与专注场景打卡">
      <div className="card-header">
        <h2 className="card-title">今日专注阵地</h2>
        <span className="card-kicker">近 30 天外出 {recent30PublicDays} 天</span>
      </div>

      {!editing && checkIn ? (
        <div
          className={`study-pass ${
            LOCATION_META[checkIn.location].isPublicPlace ? '' : 'home-mode'
          }`}
        >
          <div className="pass-top">
            <div>
              <div className="pass-live-row">
                {LOCATION_META[checkIn.location].isPublicPlace && (
                  <span className="live-pulse" aria-hidden="true" />
                )}
                <span>
                  {LOCATION_META[checkIn.location].isPublicPlace
                    ? `自习通行证已激活 · +${activeMeta.xpBonus} XP`
                    : '居家模式'}
                </span>
              </div>
              <div className="pass-place-title">{activeMeta.label}</div>
              <div className="pass-tip">{activeMeta.tip}</div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditing(true)}
            >
              修改
            </button>
          </div>

          {(checkIn.placeLabel || checkIn.companion) && (
            <div className="pass-meta-strip">
              {checkIn.placeLabel && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} style={{ color: 'var(--sage)' }} />
                  {checkIn.placeLabel}
                </span>
              )}
              {checkIn.companion && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Users size={13} style={{ color: 'var(--terracotta)' }} />
                  同行 · {checkIn.companion}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <p style={{ margin: '0 0 12px', fontSize: '0.81rem', color: 'var(--text-secondary)' }}>
            去人多的地方开启今天的第一步，打卡即激活环境专注加成：
          </p>

          <div className="location-grid">
            {LOCATION_LIST.map(({ id, icon: Icon }) => {
              const meta = LOCATION_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  className={`location-option ${selectedLoc === id ? 'selected' : ''}`}
                  onClick={() => setSelectedLoc(id)}
                >
                  <div className="location-option-top">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Icon size={14} />
                      {meta.shortLabel}
                    </span>
                    <span className="location-xp">+{meta.xpBonus}</span>
                  </div>
                  <span className="location-sub">
                    {meta.isPublicPlace ? '人多高效率场' : '居家模式'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="checkin-inputs">
            <input
              type="text"
              className="text-input"
              style={{ padding: '8px 11px', fontSize: '0.83rem' }}
              placeholder="具体位置（可选），如：主馆三楼东区靠窗"
              value={placeLabel}
              onChange={(e) => setPlaceLabel(e.target.value)}
            />
            <input
              type="text"
              className="text-input"
              style={{ padding: '8px 11px', fontSize: '0.83rem' }}
              placeholder="约了谁一起？（可选），如：室友 / 自习搭子"
              value={companion}
              onChange={(e) => setCompanion(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sage" style={{ flex: 1 }} onClick={handleConfirm}>
              <MapPin size={14} />
              完成今日出征打卡
            </button>
            {checkIn && (
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                取消
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card-footnote">
        <span>累计图书馆出征 {totalLibraryDays} 天</span>
        <span>支持台式机与笔记本双端同步</span>
      </div>
    </section>
  );
}
