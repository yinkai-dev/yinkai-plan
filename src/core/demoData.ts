import { createStarterProtocols, DEFAULT_SETTINGS } from './engine';
import { DayRecord, LocationType, PlanState } from '../types/plan';
import { getTodayKey, shiftDateKey } from '../utils/date';

/**
 * 生成近 14 天贴近真实学习/工作节奏的示例数据，用于快速预览热力图、连胜护盾与余量护栏
 */
export function buildDemoState(todayKey: string = getTodayKey()): PlanState {
  const now = new Date().toISOString();
  const days: Record<string, DayRecord> = {};

  const sampleLocations: LocationType[] = [
    'library',
    'library',
    'cafe',
    'library',
    'office',
    'home',
    'library',
    'library',
    'library',
    'cafe',
    'library',
    'library',
    'library',
  ];

  for (let offset = 13; offset >= 1; offset -= 1) {
    const dk = shiftDateKey(todayKey, -offset);
    const idx = 13 - offset;
    // 第 7 天模拟一次未完成核心任务，演示防破窗护盾自动抵御机制
    const missedDay = offset === 6;
    const loc = sampleLocations[idx % sampleLocations.length];

    days[dk] = {
      date: dk,
      budgetMinutes: 360,
      checkIn: missedDay
        ? undefined
        : {
            location: loc,
            placeLabel: loc === 'library' ? '主馆三楼东区靠窗' : loc === 'cafe' ? '街角安静咖啡馆' : undefined,
            companion: loc === 'library' && idx % 2 === 0 ? '和朋友一起自习' : undefined,
            checkedInAt: `${dk}T09:15:00.000Z`,
          },
      tasks: [
        {
          id: `demo-${dk}-1`,
          title: '核心模块深度推进与代码整理',
          tier: 'core',
          estimateMinutes: 120,
          focusedMinutes: missedDay ? 30 : 115,
          completed: !missedDay,
          completedAt: missedDay ? undefined : `${dk}T11:30:00.000Z`,
          createdAt: `${dk}T08:30:00.000Z`,
          updatedAt: `${dk}T11:30:00.000Z`,
        },
        {
          id: `demo-${dk}-2`,
          title: '精读专业资料并输出要点笔记',
          tier: 'core',
          estimateMinutes: 90,
          focusedMinutes: missedDay ? 0 : 85,
          completed: !missedDay,
          completedAt: missedDay ? undefined : `${dk}T15:30:00.000Z`,
          createdAt: `${dk}T08:35:00.000Z`,
          updatedAt: `${dk}T15:30:00.000Z`,
        },
        {
          id: `demo-${dk}-3`,
          title: '整理待办与明日计划余量排布',
          tier: 'bonus',
          estimateMinutes: 45,
          focusedMinutes: idx % 2 === 0 ? 40 : 0,
          completed: idx % 2 === 0 && !missedDay,
          completedAt: idx % 2 === 0 && !missedDay ? `${dk}T17:10:00.000Z` : undefined,
          createdAt: `${dk}T08:40:00.000Z`,
          updatedAt: `${dk}T17:10:00.000Z`,
        },
      ],
      reflection: missedDay
        ? '这天临时有事被打断，还好之前攒了防破窗护盾，没有破罐破摔。'
        : '留了 20% 缓冲余量，在图书馆和大家一起专注效率高了很多。',
      mood: missedDay ? 'recover' : idx % 3 === 0 ? 'flow' : 'steady',
      updatedAt: `${dk}T18:00:00.000Z`,
    };
  }

  // 今日示例：处于黄金余量区，还差 1 项核心必做，制造恰到好处的紧迫感
  days[todayKey] = {
    date: todayKey,
    budgetMinutes: 360,
    checkIn: {
      location: 'library',
      placeLabel: '图书馆四楼靠窗自习区',
      companion: '约了同学一起',
      checkedInAt: now,
    },
    firstAction: '打开核心文档第 3 节，先写出第一段 200 字，首小时不看消息',
    firstActionDone: false,
    envChecklist: {
      phoneAway: true,
      tabsCleared: true,
      workspaceReady: true,
    },
    tasks: [
      {
        id: `demo-${todayKey}-1`,
        title: '完成今日最核心的学习/项目交付段',
        tier: 'core',
        estimateMinutes: 90,
        focusedMinutes: 90,
        completed: true,
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `demo-${todayKey}-2`,
        title: '攻克一个关键难点并写下复盘总结',
        tier: 'core',
        estimateMinutes: 90,
        focusedMinutes: 25,
        completed: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `demo-${todayKey}-3`,
        title: '整理资料与明天上午的启动任务清单',
        tier: 'core',
        estimateMinutes: 45,
        focusedMinutes: 0,
        completed: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `demo-${todayKey}-4`,
        title: '阅读扩展文章 2 篇（弹性加分）',
        tier: 'bonus',
        estimateMinutes: 45,
        focusedMinutes: 0,
        completed: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    reflection: '',
    mood: 'steady',
    updatedAt: now,
  };

  return {
    schemaVersion: 1,
    settings: { ...DEFAULT_SETTINGS },
    days,
    protocols: createStarterProtocols(now),
    frictionLogs: [
      {
        id: 'demo-friction-1',
        scenario: '工作日中午 12 点准备吃饭',
        dilemma: '滑外卖软件 15 分钟纠结吃哪家，吃完回来注意力散了',
        resolved: true,
        protocolId: 'starter-energy',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'demo-friction-2',
        scenario: '写完一小节遇到卡点时',
        dilemma: '脑子里反复拉扯“要不先看 5 分钟手机歇会儿再想”',
        resolved: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    updatedAt: now,
  };
}
