/**
 * 将 Date 对象转换为本地时区的 YYYY-MM-DD 字符串，避免 UTC 偏移导致跨天错误
 */
export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 获取今天的本地日期键
 */
export function getTodayKey(now: Date = new Date()): string {
  return formatDateKey(now);
}

/**
 * 将 YYYY-MM-DD 解析为本地中午 12:00 的 Date 对象，避免夏令时边界偏移
 */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * 在指定日期键上加减天数
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

/**
 * 生成包含 endDateKey 在内向前推 totalDays 天的连续日期键数组（从早到晚）
 */
export function getRecentDateKeys(endDateKey: string, totalDays: number): string[] {
  const result: string[] = [];
  for (let i = totalDays - 1; i >= 0; i -= 1) {
    result.push(shiftDateKey(endDateKey, -i));
  }
  return result;
}

/**
 * 格式化日期的中文可读标题，例如「12月30日 周三」
 */
export function formatReadableDate(dateKey: string, todayKey: string): string {
  const dt = parseDateKey(dateKey);
  const weekNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const base = `${dt.getMonth() + 1}月${dt.getDate()}日 ${weekNames[dt.getDay()]}`;
  if (dateKey === todayKey) return `今天 · ${base}`;
  if (dateKey === shiftDateKey(todayKey, -1)) return `昨天 · ${base}`;
  if (dateKey === shiftDateKey(todayKey, 1)) return `明天 · ${base}`;
  return base;
}

/**
 * 将分钟数格式化为简洁中文时长，例如 90 -> "1h 30m"，45 -> "45m"
 */
export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
