/**
 * Yinkai Plan 原创极简几何品牌标志（参考 Apple 几何比例 × Anthropic 人文线条）
 * 设计语言：
 * - 外圈为恰好 80% 弧长的开敞余量环，右上角刻意留出 20% 呼吸留白（象征「留有余量、防止破窗」）
 * - 留白端点缀陶土暖橙圆点（象征图书馆台灯与温和节奏锚点）
 * - 中心为极简对称书页/节拍折线（象征专注阅读与稳健推进）
 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="var(--brand-bg)" />
      {/* 80% 开敞余量环（起点 10 点半方向逆时针/顺时针留出右上 20% 留白） */}
      <path
        d="M24.2 10.1A10 10 0 1 0 28 18"
        stroke="var(--brand-ink)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* 20% 留白处的陶土暖橙锚点 */}
      <circle cx="26.7" cy="13.2" r="2.15" fill="var(--terracotta)" />
      {/* 中心极简书页 / 向上节奏几何折线 */}
      <path
        d="M13.4 20.3L18 15.6L22.6 20.3"
        stroke="var(--brand-ink)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 15.8V22.8"
        stroke="var(--sage-bright)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
