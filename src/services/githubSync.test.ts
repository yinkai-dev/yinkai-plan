import { describe, expect, it } from 'vitest';
import { createInitialState } from '../core/engine';
import {
  decodeBase64ToUtf8,
  decodeConfigShareString,
  encodeConfigShareString,
  encodeUtf8ToBase64,
  pushPlanStateToGitHub,
} from './githubSync';
import { GitHubSyncConfig } from '../types/plan';

describe('GitHub 跨设备同步服务', () => {
  const sampleConfig: GitHubSyncConfig = {
    owner: 'yinkai',
    repo: 'yinkai-plan-data',
    branch: 'main',
    path: 'data/yinkai-plan.json',
    token: 'github_pat_mock_token',
    autoSync: true,
  };

  it('UTF-8 Base64 编解码可无损处理中文和 Emoji', () => {
    const raw = JSON.stringify({ title: '去图书馆学习 🏛️ 防破窗', minutes: 90 });
    const b64 = encodeUtf8ToBase64(raw);
    expect(decodeBase64ToUtf8(b64)).toBe(raw);
  });

  it('跨设备配置串可无损导出与导入', () => {
    const share = encodeConfigShareString(sampleConfig);
    expect(share.startsWith('YINKAI_SYNC::')).toBe(true);
    const restored = decodeConfigShareString(share);
    expect(restored).toEqual(sampleConfig);
  });

  it('推送遇到 409 SHA 冲突时自动拉取远端、合并两端数据并重试成功', async () => {
    const localState = createInitialState('2026-12-30');
    localState.days['2026-12-30'].tasks.push({
      id: 'local-task',
      title: '本地任务',
      tier: 'core',
      estimateMinutes: 45,
      focusedMinutes: 0,
      completed: false,
      createdAt: '2026-12-30T09:00:00.000Z',
      updatedAt: '2026-12-30T09:00:00.000Z',
    });

    const remoteState = createInitialState('2026-12-30');
    remoteState.days['2026-12-30'].tasks.push({
      id: 'remote-task',
      title: '笔记本远端任务',
      tier: 'bonus',
      estimateMinutes: 30,
      focusedMinutes: 0,
      completed: true,
      createdAt: '2026-12-30T09:10:00.000Z',
      updatedAt: '2026-12-30T09:10:00.000Z',
    });

    let putAttempt = 0;
    const mockFetch: typeof fetch = async (_input, init) => {
      const method = init?.method || 'GET';
      if (method === 'PUT') {
        putAttempt += 1;
        if (putAttempt === 1) {
          return new Response(JSON.stringify({ message: 'sha mismatch' }), { status: 409 });
        }
        return new Response(JSON.stringify({ content: { sha: 'new-sha-2' } }), { status: 200 });
      }
      // GET 拉取远端最新 JSON
      return new Response(
        JSON.stringify({
          sha: 'remote-sha-1',
          content: encodeUtf8ToBase64(JSON.stringify(remoteState)),
        }),
        { status: 200 }
      );
    };

    const result = await pushPlanStateToGitHub(sampleConfig, localState, 'stale-sha', mockFetch);
    expect(putAttempt).toBe(2);
    expect(result.mergedWithRemote).toBe(true);
    expect(result.sha).toBe('new-sha-2');
    const ids = result.state.days['2026-12-30'].tasks.map((t) => t.id).sort();
    expect(ids).toEqual(['local-task', 'remote-task']);
  });
});
