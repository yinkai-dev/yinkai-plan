/**
 * 任务优先级分层：
 * - core: 核心必做（防破窗底线，全部完成即守住当日连胜）
 * - bonus: 弹性加分项（有余力再做，未完成不触发破窗惩罚）
 */
export type TaskTier = 'core' | 'bonus';

/**
 * 学习与工作场所类型
 */
export type LocationType = 'library' | 'cafe' | 'office' | 'home';

/**
 * 每日复盘心情/状态标签
 */
export type MoodTag = 'flow' | 'steady' | 'tight' | 'recover';

/**
 * 单个任务项
 */
export interface TaskItem {
  id: string;
  title: string;
  tier: TaskTier;
  /** 预计耗时（分钟） */
  estimateMinutes: number;
  /** 通过专注计时器累计的实际专注时长（分钟） */
  focusedMinutes: number;
  completed: boolean;
  completedAt?: string;
  /** 创建时间 ISO 字符串 */
  createdAt: string;
  /** 最近修改时间 ISO 字符串，用于多端合并 */
  updatedAt: string;
  /** 软删除标记，用于跨设备合并时同步删除动作 */
  deleted?: boolean;
}

/**
 * 每日场景出征打卡记录（图书馆/人多的地方）
 */
export interface LocationCheckIn {
  location: LocationType;
  /** 自定义具体地点，如「图书馆三楼东区」 */
  placeLabel?: string;
  /** 同行伙伴或自习氛围备注，如「和室友一起」「靠窗自习区」 */
  companion?: string;
  /** 打卡时间 ISO 字符串 */
  checkedInAt: string;
}

/**
 * 单日完整计划记录
 */
export interface DayRecord {
  /** YYYY-MM-DD 格式本地日期 */
  date: string;
  /** 当日可用有效时长预算（分钟），默认 360（6 小时） */
  budgetMinutes: number;
  tasks: TaskItem[];
  checkIn?: LocationCheckIn;
  /** 今日微复盘文字 */
  reflection?: string;
  mood?: MoodTag;
  /** 该日记录最后更新时间 ISO 字符串 */
  updatedAt: string;
}

/**
 * 用户全局偏好设置（同步到云端）
 */
export interface PlanSettings {
  /** 默认每日可用预算（分钟） */
  defaultBudgetMinutes: number;
  /** 黄金余量比例（例如 0.2 表示建议留出 20% 缓冲余量，即 80% 满载线） */
  bufferRatio: number;
  /** 默认番茄钟时长（分钟） */
  pomodoroMinutes: number;
  /** 自定义昵称 */
  displayName: string;
}

/**
 * 持久化与 GitHub 同步的完整应用状态
 */
export interface PlanState {
  schemaVersion: 1;
  settings: PlanSettings;
  /** 按日期 YYYY-MM-DD 索引的每日记录 */
  days: Record<string, DayRecord>;
  /** 整个状态最近一次实质性修改时间 ISO 字符串 */
  updatedAt: string;
}

/**
 * GitHub 同步配置（仅保存在当前设备本地 localStorage，绝不写入云端 JSON）
 */
export interface GitHubSyncConfig {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
  /** 是否开启自动防抖同步 */
  autoSync: boolean;
}

/**
 * Supabase 云数据库项目连接配置（支持从环境变量预置，也支持在设置弹窗中动态填写）
 */
export interface SupabaseProjectConfig {
  url: string;
  anonKey: string;
}

/**
 * 当前登录用户信息
 */
export interface AuthUserSummary {
  id: string;
  email: string;
}

/**
 * 同步状态展示模型
 */
export type SyncPhase =
  | 'unconfigured'
  | 'signed_out'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'realtime'
  | 'error'
  | 'offline';

export interface SyncStatus {
  phase: SyncPhase;
  message: string;
  lastSyncedAt?: string;
  remoteSha?: string;
}
