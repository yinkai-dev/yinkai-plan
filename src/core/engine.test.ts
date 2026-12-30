import { describe, expect, it } from 'vitest';
import {
  calculateDayCapacity,
  calculateGamificationStats,
  createEmptyDay,
  createInitialState,
  createStarterProtocols,
  DEFAULT_SETTINGS,
  getActiveFrictionLogs,
  getActiveProtocols,
  mergePlanState,
} from './engine';
import { DayRecord, PlanState, TaskItem } from '../types/plan';

function makeTask(partial: Partial<TaskItem> & { id: string; title: string }): TaskItem {
  const now = '2026-12-30T08:00:00.000Z';
  return {
    tier: 'core',
    estimateMinutes: 60,
    focusedMinutes: 0,
    completed: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

describe('余量护栏与防破窗核心算法', () => {
  it('能正确划分黄金余量区、紧绷警戒区与破窗过载区', () => {
    // 预算 300 分钟，20% 缓冲 -> 推荐上限 240 分钟
    const baseDay: DayRecord = {
      ...createEmptyDay('2026-12-30', 300),
      tasks: [
        makeTask({ id: 't1', title: '写设计文档', tier: 'core', estimateMinutes: 120 }),
        makeTask({ id: 't2', title: '复习算法', tier: 'bonus', estimateMinutes: 90 }),
      ],
    };

    const sweet = calculateDayCapacity(baseDay, DEFAULT_SETTINGS);
    expect(sweet.zone).toBe('sweet-spot');
    expect(sweet.recommendedMaxMinutes).toBe(240);
    expect(sweet.bufferLeftMinutes).toBe(90);

    // 再加 60m 弹性任务 -> 总计 270m（核心 120m <= 240m，但总计超过 240m 且 <= 300m）-> tight
    const tightDay: DayRecord = {
      ...baseDay,
      tasks: [
        ...baseDay.tasks,
        makeTask({ id: 't3', title: '读技术博客', tier: 'bonus', estimateMinutes: 60 }),
      ],
    };
    const tight = calculateDayCapacity(tightDay, DEFAULT_SETTINGS);
    expect(tight.zone).toBe('tight');

    // 核心必做达到 250m > 240m 推荐上限 -> overload（防止核心太重触发破窗）
    const heavyCoreDay: DayRecord = {
      ...createEmptyDay('2026-12-30', 300),
      tasks: [
        makeTask({ id: 'c1', title: '超重核心任务', tier: 'core', estimateMinutes: 250 }),
      ],
    };
    expect(calculateDayCapacity(heavyCoreDay, DEFAULT_SETTINGS).zone).toBe('overload');
  });

  it('完成全部核心任务即守住今日底线，未完成弹性项不触发破窗', () => {
    const day: DayRecord = {
      ...createEmptyDay('2026-12-30', 360),
      tasks: [
        makeTask({ id: 'c1', title: '核心A', tier: 'core', completed: true }),
        makeTask({ id: 'b1', title: '弹性B', tier: 'bonus', completed: false }),
      ],
    };
    const summary = calculateDayCapacity(day, DEFAULT_SETTINGS);
    expect(summary.isCoreCleared).toBe(true);
    expect(summary.coreCompleted).toBe(1);
    expect(summary.bonusCompleted).toBe(0);
  });

  it('连续 5 天守住底线自动锻造防破窗护盾，漏打卡 1 天时自动消耗护盾保住连胜', () => {
    const state = createInitialState('2026-12-30');
    const clearedDates = [
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27', // 连续第 5 天 -> 锻造 1 枚护盾
      // 2026-12-28 漏打卡 -> 自动消耗 1 枚护盾抵御破窗
      '2026-12-29', // 继续连胜 -> 达到 6 天
    ];

    state.days = {};
    for (const d of clearedDates) {
      state.days[d] = {
        ...createEmptyDay(d, 360),
        checkIn: {
          location: 'library',
          checkedInAt: `${d}T09:00:00.000Z`,
        },
        tasks: [makeTask({ id: `c-${d}`, title: '核心任务', tier: 'core', completed: true })],
      };
    }

    const stats = calculateGamificationStats(state, '2026-12-30');
    expect(stats.currentStreak).toBe(6);
    expect(stats.shieldsUsedTotal).toBe(1);
    expect(stats.shieldsAvailable).toBe(0);
    expect(stats.libraryDays).toBe(6);

    const protectedCell = stats.heatmap.find((c) => c.date === '2026-12-28');
    expect(protectedCell?.shieldProtected).toBe(true);
    expect(stats.achievements.find((a) => a.id === 'shield-bearer')?.unlocked).toBe(true);
  });

  it('跨设备合并应保留双方新增任务，并对同一任务取更新时间较新者', () => {
    const local: PlanState = {
      schemaVersion: 1,
      settings: { ...DEFAULT_SETTINGS },
      updatedAt: '2026-12-30T10:00:00.000Z',
      days: {
        '2026-12-30': {
          date: '2026-12-30',
          budgetMinutes: 360,
          updatedAt: '2026-12-30T10:00:00.000Z',
          tasks: [
            makeTask({
              id: 'shared-1',
              title: '写论文',
              completed: false,
              updatedAt: '2026-12-30T09:00:00.000Z',
            }),
            makeTask({
              id: 'desktop-only',
              title: '台式机新增任务',
              updatedAt: '2026-12-30T10:00:00.000Z',
            }),
          ],
        },
      },
    };

    const remote: PlanState = {
      schemaVersion: 1,
      settings: { ...DEFAULT_SETTINGS },
      updatedAt: '2026-12-30T11:00:00.000Z',
      days: {
        '2026-12-30': {
          date: '2026-12-30',
          budgetMinutes: 360,
          updatedAt: '2026-12-30T11:00:00.000Z',
          checkIn: {
            location: 'library',
            placeLabel: '图书馆三楼',
            checkedInAt: '2026-12-30T10:30:00.000Z',
          },
          tasks: [
            makeTask({
              id: 'shared-1',
              title: '写论文',
              completed: true,
              updatedAt: '2026-12-30T11:00:00.000Z',
            }),
            makeTask({
              id: 'laptop-only',
              title: '图书馆笔记本新增任务',
              updatedAt: '2026-12-30T10:45:00.000Z',
            }),
          ],
        },
      },
    };

    const merged = mergePlanState(local, remote);
    const day = merged.days['2026-12-30'];
    expect(day.tasks.map((t) => t.id).sort()).toEqual([
      'desktop-only',
      'laptop-only',
      'shared-1',
    ]);
    expect(day.tasks.find((t) => t.id === 'shared-1')?.completed).toBe(true);
    expect(day.checkIn?.location).toBe('library');
  });

  it('跨设备合并应正确合并第一物理动作、环境清场、周期协议与决策卡点', () => {
    const t1 = '2026-12-30T21:00:00.000Z';
    const t2 = '2026-12-30T21:30:00.000Z';

    const local: PlanState = {
      schemaVersion: 1,
      settings: { ...DEFAULT_SETTINGS },
      updatedAt: t1,
      protocols: [
        ...createStarterProtocols(t1),
        {
          id: 'p-local',
          title: '本地新增协议',
          category: 'environment',
          trigger: '进入自习室',
          defaultAction: '手机放书包静音',
          cycleDays: 30,
          active: true,
          createdAt: t1,
          updatedAt: t1,
        },
      ],
      frictionLogs: [
        {
          id: 'f-1',
          scenario: '中午点外卖',
          dilemma: '纠结吃哪家',
          resolved: false,
          createdAt: t1,
          updatedAt: t1,
        },
      ],
      days: {
        '2026-12-31': {
          ...createEmptyDay('2026-12-31', 360, t1),
          firstAction: '打开论文草稿写 200 字',
          envChecklist: { phoneAway: true, tabsCleared: true, workspaceReady: false },
        },
      },
    };

    const remote: PlanState = {
      schemaVersion: 1,
      settings: { ...DEFAULT_SETTINGS },
      updatedAt: t2,
      protocols: [
        {
          ...createStarterProtocols(t1)[0],
          active: false,
          updatedAt: t2,
        },
        {
          id: 'p-remote',
          title: '远端新增协议',
          category: 'energy',
          trigger: '午饭前',
          defaultAction: '轮换 3 家默认外卖',
          cycleDays: 30,
          active: true,
          createdAt: t2,
          updatedAt: t2,
        },
      ],
      frictionLogs: [
        {
          id: 'f-1',
          scenario: '中午点外卖',
          dilemma: '纠结吃哪家',
          resolved: true,
          protocolId: 'p-remote',
          createdAt: t1,
          updatedAt: t2,
        },
        {
          id: 'f-deleted',
          scenario: '测试删除',
          dilemma: '旧记录',
          resolved: false,
          deleted: true,
          createdAt: t1,
          updatedAt: t2,
        },
      ],
      days: {
        '2026-12-31': {
          ...createEmptyDay('2026-12-31', 360, t2),
          firstAction: '打开论文第 3 节写完对比第一段',
          firstActionDone: true,
          envChecklist: { phoneAway: true, tabsCleared: true, workspaceReady: true },
        },
      },
    };

    const merged = mergePlanState(local, remote);
    expect(merged.days['2026-12-31'].firstAction).toBe('打开论文第 3 节写完对比第一段');
    expect(merged.days['2026-12-31'].firstActionDone).toBe(true);
    expect(merged.days['2026-12-31'].envChecklist?.workspaceReady).toBe(true);

    const activeProtocols = getActiveProtocols(merged);
    expect(activeProtocols.map((p) => p.id)).toContain('p-local');
    expect(activeProtocols.map((p) => p.id)).toContain('p-remote');
    expect(activeProtocols.find((p) => p.id === 'starter-startup')?.active).toBe(false);

    const activeFrictions = getActiveFrictionLogs(merged);
    expect(activeFrictions).toHaveLength(1);
    expect(activeFrictions[0].resolved).toBe(true);
    expect(activeFrictions[0].protocolId).toBe('p-remote');
  });
});
