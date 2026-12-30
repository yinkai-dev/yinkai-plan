import { describe, expect, it } from 'vitest';
import { createInitialState } from '../core/engine';
import {
  CloudStorageAdapter,
  formatSupabaseError,
  isSupabaseConfigured,
  syncWithCloudAdapter,
} from './supabaseSync';
import { PlanState } from '../types/plan';

describe('Supabase 云端同步服务', () => {
  it('能校验 Supabase 项目 URL 与 Key 有效性', () => {
    expect(isSupabaseConfigured({ url: '', anonKey: '' })).toBe(false);
    expect(isSupabaseConfigured({ url: 'http://insecure.local', anonKey: '123456789012' })).toBe(false);
    expect(
      isSupabaseConfigured({
        url: 'https://demo.supabase.co',
        anonKey: 'sb_publishable_valid_key_123',
      })
    ).toBe(true);
  });

  it('首次登录且云端为空时，自动上传本地计划避免丢失', async () => {
    const localState = createInitialState('2026-12-30');
    localState.days['2026-12-30'].tasks.push({
      id: 't-local',
      title: '台式机提前排好的核心任务',
      tier: 'core',
      estimateMinutes: 60,
      focusedMinutes: 0,
      completed: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    });

    let saved: PlanState | null = null;
    const adapter: CloudStorageAdapter = {
      fetchState: async () => null,
      saveState: async (_uid, state) => {
        saved = state;
      },
    };

    const res = await syncWithCloudAdapter(adapter, 'user-1', localState);
    expect(res.pushed).toBe(true);
    expect(saved).toEqual(localState);
  });

  it('双端离线分别改动后登录同步，会合并两端任务并写回云端；若云端已完全最新则跳过多余写入', async () => {
    const local = createInitialState('2026-12-30');
    local.days['2026-12-30'].tasks.push({
      id: 'desktop-task',
      title: '台式机任务',
      tier: 'core',
      estimateMinutes: 45,
      focusedMinutes: 0,
      completed: false,
      createdAt: '2026-12-30T09:00:00.000Z',
      updatedAt: '2026-12-30T09:00:00.000Z',
    });

    const remote = createInitialState('2026-12-30');
    remote.days['2026-12-30'].tasks.push({
      id: 'laptop-task',
      title: '图书馆笔记本任务',
      tier: 'bonus',
      estimateMinutes: 30,
      focusedMinutes: 15,
      completed: true,
      createdAt: '2026-12-30T09:30:00.000Z',
      updatedAt: '2026-12-30T09:30:00.000Z',
    });

    let saveCount = 0;
    let cloudStore: PlanState = remote;
    const adapter: CloudStorageAdapter = {
      fetchState: async () => cloudStore,
      saveState: async (_uid, next) => {
        saveCount += 1;
        cloudStore = next;
      },
    };

    // 第一次同步：合并两端任务并回写
    const first = await syncWithCloudAdapter(adapter, 'user-1', local);
    expect(first.pushed).toBe(true);
    expect(saveCount).toBe(1);
    expect(first.state.days['2026-12-30'].tasks.map((t) => t.id).sort()).toEqual([
      'desktop-task',
      'laptop-task',
    ]);

    // 第二次同步：双方已一致，不再产生冗余写入
    const second = await syncWithCloudAdapter(adapter, 'user-1', first.state);
    expect(second.pushed).toBe(false);
    expect(saveCount).toBe(1);
  });

  it('能将常见 Supabase 报错翻译为清晰的中文引导提示', () => {
    expect(formatSupabaseError(new Error('Invalid login credentials'))).toContain('邮箱或密码不正确');
    expect(formatSupabaseError(new Error('relation "public.user_plan_states" does not exist'))).toContain(
      'SQL Editor'
    );
  });
});
