import { MoodTag } from '../types/plan';

const MOOD_OPTIONS: { id: MoodTag; label: string }[] = [
  { id: 'flow', label: '进入心流' },
  { id: 'steady', label: '节奏稳健' },
  { id: 'tight', label: '略微紧绷' },
  { id: 'recover', label: '休整蓄力' },
];

interface ReflectionCardProps {
  reflection: string;
  mood?: MoodTag;
  onUpdateReflection: (reflection: string, mood?: MoodTag) => void;
}

/**
 * 今日手记卡片：独立组件以便在电脑端宽屏中优雅排布于右侧辅助栏
 */
export function ReflectionCard({
  reflection,
  mood,
  onUpdateReflection,
}: ReflectionCardProps) {
  return (
    <div>
      <div className="section-header-row">
        <h3 className="section-header-title">今日手记</h3>
        <span className="section-header-meta">记录节奏感受，自动同步</span>
      </div>
      <section className="apple-card" aria-label="今日微复盘">
        <div
          className="segmented mood-segmented"
          style={{ marginBottom: 12 }}
          role="group"
          aria-label="今日状态"
        >
          {MOOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={mood === opt.id}
              onClick={() => onUpdateReflection(reflection, mood === opt.id ? undefined : opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <textarea
          className="apple-textarea"
          placeholder="今天的余量安排是否舒适？在图书馆的专注度如何？明天想微调什么？"
          value={reflection}
          onChange={(e) => onUpdateReflection(e.target.value, mood)}
          aria-label="今日手记内容"
        />
      </section>
    </div>
  );
}
