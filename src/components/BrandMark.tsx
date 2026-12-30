/**
 * Yinkai Plan 原创几何图标（Apple 规范分层构图：清晰边缘、居中构图、适配明暗外观）
 * 语义：80% 开敞余量环 + 20% 留白锚点（Apple Blue）+ 中心书页推进折线（Apple Green）
 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="var(--brand-bg)" />
      <path
        d="M24.2 10.1A10 10 0 1 0 28 18"
        stroke="var(--brand-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="26.7" cy="13.2" r="2.2" fill="var(--accent)" />
      <path
        d="M13.4 20.3L18 15.6L22.6 20.3"
        stroke="var(--brand-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 15.8V22.8"
        stroke="var(--green)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
