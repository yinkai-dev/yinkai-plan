import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Coffee, Home, Library, MapPin, Users } from 'lucide-react';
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
 * 图书馆与外出专注阵地打卡卡片（Apple 分组卡片风格）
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
    <section className="apple-card" aria-label="图书馆与专注场景打卡">
      <div className="capacity-header" style={{ marginBottom: 12 }}>
        <h2 className="card-headline">今日专注阵地</h2>
        <span className="status-tag blue">近 30 天外出 {recent30PublicDays} 天</span>
      </div>

      {!editing && checkIn ? (
        <div className="venue-pass-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 'var(--text-caption-1)',
                  fontWeight: 600,
                  color: LOCATION_META[checkIn.location].isPublicPlace
                    ? 'var(--green-text)'
                    : 'var(--label-2)',
                  marginBottom: 4,
                }}
              >
                <CheckCircle2 size={14} />
                {LOCATION_META[checkIn.location].isPublicPlace
                  ? `外出专注已激活 · +${activeMeta.xpBonus} XP`
                  : '居家专注模式'}
              </div>
              <div style={{ fontSize: 'var(--text-title-3)', fontWeight: 700 }}>
                {activeMeta.label}
              </div>
              <div style={{ fontSize: 'var(--text-footnote)', color: 'var(--label-2)', marginTop: 4 }}>
                {activeMeta.tip}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-plain btn-compact"
              onClick={() => setEditing(true)}
            >
              更改
            </button>
          </div>

          {(checkIn.placeLabel || checkIn.companion) && (
            <div
              style={{
                display: 'flex',
                gap: 14,
                flexWrap: 'wrap',
                marginTop: 12,
                paddingTop: 12,
                borderTop: '0.5px solid var(--separator)',
                fontSize: 'var(--text-footnote)',
                color: 'var(--label)',
              }}
            >
              {checkIn.placeLabel && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} style={{ color: 'var(--green)' }} />
                  {checkIn.placeLabel}
                </span>
              )}
              {checkIn.companion && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Users size={14} style={{ color: 'var(--accent)' }} />
                  同行：{checkIn.companion}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <p style={{ margin: 0, fontSize: 'var(--text-footnote)', color: 'var(--label-2)' }}>
            去图书馆或人多的地方学习，打卡即记录今日群体专注加成：
          </p>

          <div className="venue-grid">
            {LOCATION_LIST.map(({ id, icon: Icon }) => {
              const meta = LOCATION_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  className={`venue-tile ${selectedLoc === id ? 'selected' : ''}`}
                  onClick={() => setSelectedLoc(id)}
                >
                  <div className="venue-tile-top">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Icon size={15} style={{ color: 'var(--accent-text)' }} />
                      {meta.shortLabel}
                    </span>
                    <span style={{ color: 'var(--green-text)', fontSize: 'var(--text-caption-1)' }}>
                      +{meta.xpBonus} XP
                    </span>
                  </div>
                  <span style={{ fontSize: 'var(--text-caption-1)', color: 'var(--label-2)' }}>
                    {meta.isPublicPlace ? '人多高效率场' : '居家模式'}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            <input
              type="text"
              className="apple-field"
              placeholder="具体位置（可选），如：主馆三楼东区靠窗"
              value={placeLabel}
              onChange={(e) => setPlaceLabel(e.target.value)}
              aria-label="具体位置"
            />
            <input
              type="text"
              className="apple-field"
              placeholder="同行伙伴（可选），如：室友 / 自习搭子"
              value={companion}
              onChange={(e) => setCompanion(e.target.value)}
              aria-label="同行伙伴"
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-prominent" style={{ flex: 1 }} onClick={handleConfirm}>
              <MapPin size={16} />
              完成出征打卡
            </button>
            {checkIn && (
              <button type="button" className="btn btn-tinted" onClick={() => setEditing(false)}>
                取消
              </button>
            )}
          </div>
        </div>
      )}

      <div
        style={{
          marginTop: 14,
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 'var(--text-caption-1)',
          color: 'var(--label-2)',
        }}
      >
        <span>累计图书馆出征 {totalLibraryDays} 天</span>
        <span>换设备登录即实时同步</span>
      </div>
    </section>
  );
}
