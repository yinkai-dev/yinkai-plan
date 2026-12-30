import {
  DayRecord,
  DecisionProtocol,
  EnvChecklist,
  FrictionLogItem,
  LocationType,
  PlanSettings,
  PlanState,
  ProtocolCategory,
  TaskItem,
} from '../types/plan';
import { getRecentDateKeys, getTodayKey, shiftDateKey } from '../utils/date';

export const DEFAULT_SETTINGS: PlanSettings = {
  defaultBudgetMinutes: 360, // 默认 6 小时有效投入
  bufferRatio: 0.2, // 默认保留 20% 缓冲余量（黄金满载线 80%）
  pomodoroMinutes: 25,
  displayName: 'Yinkai',
};

export const DEFAULT_ENV_CHECKLIST: EnvChecklist = {
  phoneAway: false,
  tabsCleared: false,
  workspaceReady: false,
};

export const PROTOCOL_CATEGORY_META: Record<
  ProtocolCategory,
  { label: string; shortLabel: string; tip: string }
> = {
  startup: {
    label: '启动协议',
    shortLabel: '启动',
    tip: '固定时间、阵地与第一步动作，坐下直接进入执行态',
  },
  energy: {
    label: '补给与休息',
    shortLabel: '饮食/休息',
    tip: '固定轮换饮食与合法休息方式，消灭选餐和刷手机拉扯',
  },
  environment: {
    label: '物理隔离',
    shortLabel: '环境',
    tip: '把手机与无关网页移出视线，从根源删除隐形选择题',
  },
  fallback: {
    label: '低谷兜底',
    shortLabel: '兜底',
    tip: '状态差或被打断时自动降级，防破窗且不陷入重新规划',
  },
};

/**
 * 推荐的 3 条初始 30 天周期协议（开箱即用，可自由改写或暂停）
 */
export function createStarterProtocols(now: string = new Date().toISOString()): DecisionProtocol[] {
  return [
    {
      id: 'starter-startup',
      title: '首小时只做不选协议',
      category: 'startup',
      trigger: '工作日到达图书馆或书桌前',
      defaultAction: '不刷消息、不重排大局，直接照着昨晚写好的「第一物理动作」先开跑 25 分钟',
      cycleDays: 30,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'starter-energy',
      title: '低摩擦选餐与课间休息',
      category: 'energy',
      trigger: '工作日午/晚饭前，或每个番茄钟结束间隙',
      defaultAction: '用餐从 3 家常吃默认清单轮换；课间只喝水、远眺或走动 5 分钟，不打开信息流',
      cycleDays: 30,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'starter-fallback',
      title: '低谷防破窗降级预案',
      category: 'fallback',
      trigger: '精力极差、情绪低落或日程突然被打断时',
      defaultAction: '停止自责与反复重排，自动降级为「只做 1 个 25 分钟专注段或 1 件核心底线」，守住连胜即过关',
      cycleDays: 30,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * 创建全新的初始状态，并附带当天的空白记录与推荐周期协议
 */
export function createInitialState(todayKey: string = getTodayKey()): PlanState {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    settings: { ...DEFAULT_SETTINGS },
    days: {
      [todayKey]: createEmptyDay(todayKey, DEFAULT_SETTINGS.defaultBudgetMinutes, now),
    },
    protocols: createStarterProtocols(now),
    frictionLogs: [],
    updatedAt: now,
  };
}

/**
 * 创建空白的单日记录
 */
export function createEmptyDay(
  date: string,
  budgetMinutes: number = DEFAULT_SETTINGS.defaultBudgetMinutes,
  now: string = new Date().toISOString()
): DayRecord {
  return {
    date,
    budgetMinutes,
    tasks: [],
    updatedAt: now,
  };
}

/**
 * 过滤掉已软删除的活跃任务
 */
export function getActiveTasks(day?: DayRecord): TaskItem[] {
  if (!day) return [];
  return day.tasks.filter((t) => !t.deleted);
}

/**
 * 获取未删除的周期默认协议
 */
export function getActiveProtocols(state?: PlanState): DecisionProtocol[] {
  if (!state?.protocols) return [];
  return state.protocols.filter((p) => !p.deleted);
}

/**
 * 获取未删除的决策卡点记录
 */
export function getActiveFrictionLogs(state?: PlanState): FrictionLogItem[] {
  if (!state?.frictionLogs) return [];
  return state.frictionLogs.filter((f) => !f.deleted);
}

/**
 * 场所元数据配置（包含是否为「外出/人多的地方」标识）
 */
export const LOCATION_META: Record<
  LocationType,
  {
    label: string;
    shortLabel: string;
    isPublicPlace: boolean;
    xpBonus: number;
    tip: string;
  }
> = {
  library: {
    label: '图书馆出征',
    shortLabel: '图书馆',
    isPublicPlace: true,
    xpBonus: 35,
    tip: '人多安静的黄金自习场，专注效率拉满',
  },
  cafe: {
    label: '咖啡馆 / 自习室',
    shortLabel: '自习室',
    isPublicPlace: true,
    xpBonus: 25,
    tip: '轻白噪音与同频人群，适合打开状态',
  },
  office: {
    label: '实验室 / 办公室',
    shortLabel: '实验室',
    isPublicPlace: true,
    xpBonus: 25,
    tip: '和同伴并肩推进，天然形成正向约束',
  },
  home: {
    label: '宿舍 / 家中',
    shortLabel: '居家',
    isPublicPlace: false,
    xpBonus: 5,
    tip: '若感觉容易分心，背上笔记本去图书馆往往能立刻破局',
  },
};

export type CapacityZone = 'idle' | 'sweet-spot' | 'tight' | 'overload';

export interface DayCapacitySummary {
  budgetMinutes: number;
  recommendedMaxMinutes: number;
  coreMinutes: number;
  bonusMinutes: number;
  totalPlannedMinutes: number;
  completedMinutes: number;
  remainingMinutes: number;
  /** 相对于 100% 预算的剩余余量（可能为负） */
  bufferLeftMinutes: number;
  /** 相对于推荐上限（默认 80%）的舒适余量（可能为负） */
  sweetBufferLeftMinutes: number;
  /** 占总预算的百分比 */
  utilizationPercent: number;
  /** 核心任务占总预算的百分比 */
  coreUtilizationPercent: number;
  /** 已完成任务占总计划的百分比 */
  completionPercent: number;
  coreTotal: number;
  coreCompleted: number;
  bonusTotal: number;
  bonusCompleted: number;
  /** 当日是否已达成防破窗底线（有核心任务且全部完成） */
  isCoreCleared: boolean;
  zone: CapacityZone;
  advice: string;
}

/**
 * 计算单日的「余量护栏 + 紧迫感」指标
 * 核心理念：把核心+弹性控制在 80% 黄金满载线以内，既有明确推进目标，又留有缓冲余量，最大程度避免破窗效应。
 */
export function calculateDayCapacity(
  day: DayRecord | undefined,
  settings: PlanSettings = DEFAULT_SETTINGS
): DayCapacitySummary {
  const budgetMinutes = Math.max(60, day?.budgetMinutes ?? settings.defaultBudgetMinutes);
  const bufferRatio = Math.min(0.4, Math.max(0.1, settings.bufferRatio ?? 0.2));
  const recommendedMaxMinutes = Math.round(budgetMinutes * (1 - bufferRatio));

  const tasks = getActiveTasks(day);
  const coreTasks = tasks.filter((t) => t.tier === 'core');
  const bonusTasks = tasks.filter((t) => t.tier === 'bonus');

  const coreMinutes = coreTasks.reduce((sum, t) => sum + t.estimateMinutes, 0);
  const bonusMinutes = bonusTasks.reduce((sum, t) => sum + t.estimateMinutes, 0);
  const totalPlannedMinutes = coreMinutes + bonusMinutes;
  const completedMinutes = tasks
    .filter((t) => t.completed)
    .reduce((sum, t) => sum + t.estimateMinutes, 0);
  const remainingMinutes = Math.max(0, totalPlannedMinutes - completedMinutes);

  const coreCompleted = coreTasks.filter((t) => t.completed).length;
  const bonusCompleted = bonusTasks.filter((t) => t.completed).length;
  const isCoreCleared = coreTasks.length > 0 && coreCompleted === coreTasks.length;

  const bufferLeftMinutes = budgetMinutes - totalPlannedMinutes;
  const sweetBufferLeftMinutes = recommendedMaxMinutes - totalPlannedMinutes;
  const utilizationPercent = Math.round((totalPlannedMinutes / budgetMinutes) * 100);
  const coreUtilizationPercent = Math.round((coreMinutes / budgetMinutes) * 100);
  const completionPercent =
    totalPlannedMinutes > 0 ? Math.round((completedMinutes / totalPlannedMinutes) * 100) : 0;

  let zone: CapacityZone = 'idle';
  let advice = '先放 2~3 件核心必做任务，建立今日适度紧迫感，同时保留 20% 缓冲余量。';

  if (totalPlannedMinutes === 0) {
    zone = 'idle';
  } else if (coreMinutes > recommendedMaxMinutes || totalPlannedMinutes > budgetMinutes) {
    zone = 'overload';
    const overMin =
      totalPlannedMinutes > budgetMinutes
        ? totalPlannedMinutes - budgetMinutes
        : coreMinutes - recommendedMaxMinutes;
    advice =
      coreMinutes > recommendedMaxMinutes
        ? `核心必做已超推荐余量线 ${overMin} 分钟，容易因做不完触发「破窗效应」。建议将 1 项降级为弹性加分项。`
        : `总排程已超出今日预算 ${overMin} 分钟！建议删减弹性项或顺延到明天，保护节奏感。`;
  } else if (totalPlannedMinutes > recommendedMaxMinutes) {
    zone = 'tight';
    advice = `总排程进入紧绷区（剩余绝对余量 ${bufferLeftMinutes} 分钟），请优先攻克核心必做，弹性项量力而行。`;
  } else {
    zone = 'sweet-spot';
    advice = isCoreCleared
      ? '今日防破窗底线已稳稳守住！可以轻松挑一件弹性加分项，或提前收工奖励自己。'
      : `处于最佳「黄金余量区」，留有 ${bufferLeftMinutes} 分钟缓冲，既有紧迫感又能稳稳做完。`;
  }

  return {
    budgetMinutes,
    recommendedMaxMinutes,
    coreMinutes,
    bonusMinutes,
    totalPlannedMinutes,
    completedMinutes,
    remainingMinutes,
    bufferLeftMinutes,
    sweetBufferLeftMinutes,
    utilizationPercent,
    coreUtilizationPercent,
    completionPercent,
    coreTotal: coreTasks.length,
    coreCompleted,
    bonusTotal: bonusTasks.length,
    bonusCompleted,
    isCoreCleared,
    zone,
    advice,
  };
}

export interface HeatmapCell {
  date: string;
  /** 0-4 活跃强度等级（计划维度） */
  planLevel: 0 | 1 | 2 | 3 | 4;
  /** 是否外出到人多的地方（图书馆/自习室/实验室） */
  isPublicPlace: boolean;
  location?: LocationType;
  isCoreCleared: boolean;
  /** 是否使用了防破窗护盾保住连胜 */
  shieldProtected: boolean;
  coreCompleted: number;
  coreTotal: number;
  bonusCompleted: number;
  focusedMinutes: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
  icon: 'shield' | 'library' | 'flame' | 'scale' | 'trophy' | 'clock';
}

export interface GamificationStats {
  currentStreak: number;
  bestStreak: number;
  /** 当前可用防破窗护盾数（上限 2 枚） */
  shieldsAvailable: number;
  /** 距离下一枚护盾还需守住几天底线 */
  daysToNextShield: number;
  /** 历史共消耗了几次护盾 */
  shieldsUsedTotal: number;
  totalCoreClearedDays: number;
  totalPublicPlaceDays: number;
  libraryDays: number;
  /** 近 30 天外出专注天数 */
  recent30PublicDays: number;
  /** 历史累计专注分钟（含完成任务估算与计时器记录） */
  totalFocusedMinutes: number;
  totalXp: number;
  level: number;
  levelTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  heatmap: HeatmapCell[];
  achievements: AchievementBadge[];
}

const LEVEL_TITLES = [
  '启程者',
  '秩序学徒',
  '余量践行者',
  '图书馆常客',
  '节奏掌控者',
  '防破窗卫士',
  '专注建筑师',
  '心流大师',
];

const MAX_SHIELDS = 2;
const STREAK_PER_SHIELD = 5;

/**
 * 计算轻游戏化统计数据：
 * - 防破窗连胜 & 自动护盾缓冲
 * - 图书馆/外出专注统计
 * - 经验值与成长等级
 * - 近 16 周（112 天）双维热力图
 * - 成就徽章系统
 */
export function calculateGamificationStats(
  state: PlanState,
  todayKey: string = getTodayKey()
): GamificationStats {
  const allDateKeys = Object.keys(state.days).sort();
  const earliestKey = allDateKeys[0];

  // 从最早记录日（至少覆盖最近 112 天）一路推进到 todayKey，精确模拟连胜与护盾获取/消耗
  const heatmapDates = getRecentDateKeys(todayKey, 112);
  const simStartKey =
    earliestKey && earliestKey < heatmapDates[0] ? earliestKey : heatmapDates[0];

  const simDates: string[] = [];
  let cursor = simStartKey;
  let guard = 0;
  while (cursor <= todayKey && guard < 2000) {
    simDates.push(cursor);
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }

  let runningStreak = 0;
  let bestStreak = 0;
  let shieldsAvailable = 0;
  let shieldsUsedTotal = 0;
  let shieldProgressCounter = 0;

  let totalCoreClearedDays = 0;
  let totalPublicPlaceDays = 0;
  let libraryDays = 0;
  let totalFocusedMinutes = 0;
  let sweetSpotClearedDays = 0;
  let totalXp = 0;

  const shieldProtectedSet = new Set<string>();

  for (const dateKey of simDates) {
    const day = state.days[dateKey];
    const cap = calculateDayCapacity(day, state.settings);
    const activeTasks = getActiveTasks(day);
    const isToday = dateKey === todayKey;

    const timerMinutes = activeTasks.reduce((sum, t) => sum + (t.focusedMinutes || 0), 0);
    const effectiveFocus = Math.max(timerMinutes, cap.completedMinutes);
    totalFocusedMinutes += effectiveFocus;

    const loc = day?.checkIn?.location;
    const isPublic = loc ? LOCATION_META[loc].isPublicPlace : false;
    if (isPublic) totalPublicPlaceDays += 1;
    if (loc === 'library') libraryDays += 1;

    // 计算当日 XP
    if (loc) {
      totalXp += LOCATION_META[loc].xpBonus;
    }
    totalXp += cap.coreCompleted * 25;
    totalXp += cap.bonusCompleted * 15;
    totalXp += Math.floor(timerMinutes / 25) * 10;

    if (cap.isCoreCleared) {
      totalCoreClearedDays += 1;
      totalXp += 30; // 守住今日底线奖励
      if (cap.zone === 'sweet-spot') {
        sweetSpotClearedDays += 1;
        totalXp += 15; // 黄金余量内高质量完成额外奖励
      }
      runningStreak += 1;
      shieldProgressCounter += 1;
      if (shieldProgressCounter >= STREAK_PER_SHIELD) {
        shieldProgressCounter = 0;
        if (shieldsAvailable < MAX_SHIELDS) {
          shieldsAvailable += 1;
        }
      }
      if (runningStreak > bestStreak) {
        bestStreak = runningStreak;
      }
    } else if (!isToday) {
      // 过去的日期未完成底线：若当前有连胜且有护盾，消耗 1 枚护盾保住节奏，避免破窗崩盘
      if (runningStreak > 0 && shieldsAvailable > 0) {
        shieldsAvailable -= 1;
        shieldsUsedTotal += 1;
        shieldProtectedSet.add(dateKey);
      } else {
        runningStreak = 0;
        shieldProgressCounter = 0;
      }
    }
  }

  // 计算近 30 天外出专注天数
  const last30Keys = getRecentDateKeys(todayKey, 30);
  const recent30PublicDays = last30Keys.reduce((acc, dk) => {
    const loc = state.days[dk]?.checkIn?.location;
    return acc + (loc && LOCATION_META[loc].isPublicPlace ? 1 : 0);
  }, 0);

  // 等级计算（每级所需 XP 平滑增长）
  let level = 1;
  let remainingXp = totalXp;
  let needForNext = 150;
  while (remainingXp >= needForNext && level < 50) {
    remainingXp -= needForNext;
    level += 1;
    needForNext = Math.round(150 + (level - 1) * 70);
  }
  const titleIndex = Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 2));

  // 生成近 16 周热力图数据
  const heatmap: HeatmapCell[] = heatmapDates.map((dateKey) => {
    const day = state.days[dateKey];
    const cap = calculateDayCapacity(day, state.settings);
    const loc = day?.checkIn?.location;
    const isPublicPlace = Boolean(loc && LOCATION_META[loc].isPublicPlace);
    const shieldProtected = shieldProtectedSet.has(dateKey);

    let planLevel: 0 | 1 | 2 | 3 | 4 = 0;
    if (cap.isCoreCleared) {
      if (cap.bonusCompleted > 0 && isPublicPlace) {
        planLevel = 4;
      } else if (cap.bonusCompleted > 0 || isPublicPlace) {
        planLevel = 3;
      } else {
        planLevel = 2;
      }
    } else if (cap.coreCompleted > 0 || cap.bonusCompleted > 0 || isPublicPlace || shieldProtected) {
      planLevel = 1;
    }

    const activeTasks = getActiveTasks(day);
    const timerMinutes = activeTasks.reduce((sum, t) => sum + (t.focusedMinutes || 0), 0);

    return {
      date: dateKey,
      planLevel,
      isPublicPlace,
      location: loc,
      isCoreCleared: cap.isCoreCleared,
      shieldProtected,
      coreCompleted: cap.coreCompleted,
      coreTotal: cap.coreTotal,
      bonusCompleted: cap.bonusCompleted,
      focusedMinutes: Math.max(timerMinutes, cap.completedMinutes),
    };
  });

  // 成就徽章
  const achievements: AchievementBadge[] = [
    {
      id: 'first-library',
      title: '图书馆初征',
      description: '完成首次图书馆 / 外出专注打卡',
      unlocked: totalPublicPlaceDays >= 1,
      progressText: `${Math.min(totalPublicPlaceDays, 1)}/1 次`,
      icon: 'library',
    },
    {
      id: 'anti-broken-3',
      title: '反破窗新星',
      description: '连续 3 天守住今日核心底线',
      unlocked: bestStreak >= 3,
      progressText: `${Math.min(bestStreak, 3)}/3 天`,
      icon: 'flame',
    },
    {
      id: 'shield-bearer',
      title: '护盾持有人',
      description: '连续 5 天守住底线，锻造第一枚防破窗护盾',
      unlocked: bestStreak >= 5,
      progressText: `${Math.min(bestStreak, 5)}/5 天`,
      icon: 'shield',
    },
    {
      id: 'sweet-master',
      title: '余量掌控者',
      description: '累计 5 天在黄金余量区内完成全部核心任务',
      unlocked: sweetSpotClearedDays >= 5,
      progressText: `${Math.min(sweetSpotClearedDays, 5)}/5 天`,
      icon: 'scale',
    },
    {
      id: 'library-regular',
      title: '图书馆常客',
      description: '累计 10 天选择去图书馆或人多的地方专注',
      unlocked: totalPublicPlaceDays >= 10,
      progressText: `${Math.min(totalPublicPlaceDays, 10)}/10 天`,
      icon: 'trophy',
    },
    {
      id: 'focus-20h',
      title: '深度沉浸 20h',
      description: '累计有效专注时长达到 20 小时',
      unlocked: totalFocusedMinutes >= 1200,
      progressText: `${(totalFocusedMinutes / 60).toFixed(1)}/20 h`,
      icon: 'clock',
    },
  ];

  return {
    currentStreak: runningStreak,
    bestStreak,
    shieldsAvailable,
    daysToNextShield:
      shieldsAvailable >= MAX_SHIELDS ? 0 : STREAK_PER_SHIELD - shieldProgressCounter,
    shieldsUsedTotal,
    totalCoreClearedDays,
    totalPublicPlaceDays,
    libraryDays,
    recent30PublicDays,
    totalFocusedMinutes,
    totalXp,
    level,
    levelTitle: LEVEL_TITLES[titleIndex],
    currentLevelXp: remainingXp,
    nextLevelXp: needForNext,
    heatmap,
    achievements,
  };
}

/**
 * 确定性跨设备状态合并（解决台式机与去图书馆笔记本同时离线改动时的冲突）：
 * - 按任务 id 以 updatedAt 最新为准合并，不丢失任一端新增的任务
 * - 每日预算、打卡与复盘以较新的 day.updatedAt 为准（若一端无打卡则保留另一端打卡）
 */
export function mergePlanState(local: PlanState, remote: PlanState): PlanState {
  const newerSettings =
    (remote.updatedAt || '') > (local.updatedAt || '')
      ? { ...local.settings, ...remote.settings }
      : { ...remote.settings, ...local.settings };

  const allDates = new Set<string>([
    ...Object.keys(local.days || {}),
    ...Object.keys(remote.days || {}),
  ]);

  const mergedDays: Record<string, DayRecord> = {};

  for (const dateKey of allDates) {
    const lDay = local.days[dateKey];
    const rDay = remote.days[dateKey];

    if (!lDay && rDay) {
      mergedDays[dateKey] = rDay;
      continue;
    }
    if (lDay && !rDay) {
      mergedDays[dateKey] = lDay;
      continue;
    }
    if (!lDay || !rDay) continue;

    // 合并任务列表（按 id 去重，保留 updatedAt 更新的版本）
    const taskMap = new Map<string, TaskItem>();
    for (const t of lDay.tasks) {
      taskMap.set(t.id, t);
    }
    for (const t of rDay.tasks) {
      const existing = taskMap.get(t.id);
      if (!existing || (t.updatedAt || '') > (existing.updatedAt || '')) {
        taskMap.set(t.id, t);
      }
    }
    const mergedTasks = Array.from(taskMap.values()).sort((a, b) =>
      (a.createdAt || '').localeCompare(b.createdAt || '')
    );

    const remoteIsNewer = (rDay.updatedAt || '') > (lDay.updatedAt || '');

    // 打卡记录：优先保留更新的打卡；如果只有一端打了卡则保留该端
    let mergedCheckIn = remoteIsNewer ? rDay.checkIn ?? lDay.checkIn : lDay.checkIn ?? rDay.checkIn;
    if (lDay.checkIn && rDay.checkIn) {
      mergedCheckIn =
        (rDay.checkIn.checkedInAt || '') > (lDay.checkIn.checkedInAt || '')
          ? rDay.checkIn
          : lDay.checkIn;
    }

    mergedDays[dateKey] = {
      date: dateKey,
      budgetMinutes: remoteIsNewer ? rDay.budgetMinutes : lDay.budgetMinutes,
      tasks: mergedTasks,
      checkIn: mergedCheckIn,
      firstAction: remoteIsNewer
        ? rDay.firstAction ?? lDay.firstAction
        : lDay.firstAction ?? rDay.firstAction,
      firstActionDone: remoteIsNewer
        ? rDay.firstActionDone ?? lDay.firstActionDone
        : lDay.firstActionDone ?? rDay.firstActionDone,
      envChecklist: remoteIsNewer
        ? rDay.envChecklist ?? lDay.envChecklist
        : lDay.envChecklist ?? rDay.envChecklist,
      eveningHandoffAt: remoteIsNewer
        ? rDay.eveningHandoffAt ?? lDay.eveningHandoffAt
        : lDay.eveningHandoffAt ?? rDay.eveningHandoffAt,
      reflection: remoteIsNewer
        ? rDay.reflection ?? lDay.reflection
        : lDay.reflection ?? rDay.reflection,
      mood: remoteIsNewer ? rDay.mood ?? lDay.mood : lDay.mood ?? rDay.mood,
      updatedAt: remoteIsNewer ? rDay.updatedAt : lDay.updatedAt,
    };
  }

  // 合并周期默认协议（按 id 去重，取 updatedAt 更新者）
  const protocolMap = new Map<string, DecisionProtocol>();
  for (const p of local.protocols ?? []) {
    protocolMap.set(p.id, p);
  }
  for (const p of remote.protocols ?? []) {
    const existing = protocolMap.get(p.id);
    if (!existing || (p.updatedAt || '') > (existing.updatedAt || '')) {
      protocolMap.set(p.id, p);
    }
  }
  const mergedProtocols = Array.from(protocolMap.values()).sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || '')
  );

  // 合并决策卡点扫描记录（按 id 去重，取 updatedAt 更新者）
  const frictionMap = new Map<string, FrictionLogItem>();
  for (const f of local.frictionLogs ?? []) {
    frictionMap.set(f.id, f);
  }
  for (const f of remote.frictionLogs ?? []) {
    const existing = frictionMap.get(f.id);
    if (!existing || (f.updatedAt || '') > (existing.updatedAt || '')) {
      frictionMap.set(f.id, f);
    }
  }
  const mergedFrictionLogs = Array.from(frictionMap.values()).sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || '')
  );

  const result: PlanState = {
    schemaVersion: 1,
    settings: newerSettings,
    days: mergedDays,
    updatedAt:
      (remote.updatedAt || '') > (local.updatedAt || '') ? remote.updatedAt : local.updatedAt,
  };

  if (local.protocols !== undefined || remote.protocols !== undefined) {
    result.protocols = mergedProtocols;
  }
  if (local.frictionLogs !== undefined || remote.frictionLogs !== undefined) {
    result.frictionLogs = mergedFrictionLogs;
  }

  return result;
}
