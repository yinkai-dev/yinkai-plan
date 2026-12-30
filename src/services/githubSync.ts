import { GitHubSyncConfig, PlanState } from '../types/plan';
import { createInitialState, mergePlanState } from '../core/engine';

const STATE_STORAGE_KEY = 'yinkai_plan_state_v1';
const CONFIG_STORAGE_KEY = 'yinkai_plan_github_config_v1';
const THEME_STORAGE_KEY = 'yinkai_plan_theme_v1';

export const DEFAULT_SYNC_CONFIG: GitHubSyncConfig = {
  owner: '',
  repo: '',
  branch: 'main',
  path: 'data/yinkai-plan.json',
  token: '',
  autoSync: true,
};

/**
 * UTF-8 安全的 Base64 编码（支持中文任务与复盘）
 */
export function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * UTF-8 安全的 Base64 解码（自动清除 GitHub API 返回中的换行符）
 */
export function decodeBase64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * 读取本地持久化计划状态
 */
export function loadLocalState(): PlanState {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as PlanState;
    if (parsed && parsed.schemaVersion === 1 && parsed.days) {
      return parsed;
    }
    return createInitialState();
  } catch {
    return createInitialState();
  }
}

/**
 * 保存计划状态到本地 localStorage
 */
export function saveLocalState(state: PlanState): void {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略隐私模式或配额异常
  }
}

/**
 * 读取本地 GitHub 同步配置
 */
export function loadSyncConfig(): GitHubSyncConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SYNC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<GitHubSyncConfig>;
    return { ...DEFAULT_SYNC_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_SYNC_CONFIG };
  }
}

/**
 * 保存 GitHub 同步配置到本地设备
 */
export function saveSyncConfig(config: GitHubSyncConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // 忽略存储异常
  }
}

/**
 * 判断同步配置是否已填写完整
 */
export function isSyncConfigured(config: GitHubSyncConfig): boolean {
  return Boolean(
    config.owner.trim() && config.repo.trim() && config.path.trim() && config.token.trim()
  );
}

/**
 * 读写深浅色主题偏好
 */
export function loadThemePreference(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'dark' || val === 'light') return val;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

/**
 * 构建 GitHub Contents API 请求地址（保留路径斜杠，转义每一段）
 */
function buildContentsUrl(config: GitHubSyncConfig, includeRef: boolean): string {
  const owner = encodeURIComponent(config.owner.trim());
  const repo = encodeURIComponent(config.repo.trim());
  const safePath = config.path
    .trim()
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const base = `https://api.github.com/repos/${owner}/${repo}/contents/${safePath}`;
  if (includeRef && config.branch.trim()) {
    return `${base}?ref=${encodeURIComponent(config.branch.trim())}`;
  }
  return base;
}

function buildHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

export interface RemoteFetchResult {
  exists: boolean;
  state?: PlanState;
  sha?: string;
}

/**
 * 从 GitHub 私有仓库拉取最新计划 JSON
 */
export async function fetchRemotePlanState(
  config: GitHubSyncConfig,
  fetchImpl: typeof fetch = fetch
): Promise<RemoteFetchResult> {
  const url = buildContentsUrl(config, true);
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: buildHeaders(config.token),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { exists: false };
  }

  if (!res.ok) {
    const errText = await safeReadError(res);
    throw new Error(`拉取 GitHub 数据失败 (${res.status}): ${errText}`);
  }

  const payload = (await res.json()) as { content?: string; sha?: string };
  if (!payload.content) {
    throw new Error('GitHub 返回的文件内容为空，请检查路径是否指向有效 JSON 文件');
  }

  const decoded = decodeBase64ToUtf8(payload.content);
  const parsed = JSON.parse(decoded) as PlanState;
  if (!parsed || parsed.schemaVersion !== 1 || !parsed.days) {
    throw new Error('远端 JSON 格式不符合 Yinkai Plan 数据结构');
  }

  return {
    exists: true,
    state: parsed,
    sha: payload.sha,
  };
}

export interface RemotePushResult {
  state: PlanState;
  sha: string;
  mergedWithRemote: boolean;
}

/**
 * 将计划状态推送到 GitHub 私有仓库：
 * - 若遇到 409 SHA 冲突，自动拉取远端版本执行确定性合并并重试一次
 */
export async function pushPlanStateToGitHub(
  config: GitHubSyncConfig,
  localState: PlanState,
  knownSha?: string,
  fetchImpl: typeof fetch = fetch
): Promise<RemotePushResult> {
  const attemptPush = async (stateToPush: PlanState, sha?: string) => {
    const url = buildContentsUrl(config, false);
    const body: Record<string, string> = {
      message: `sync(yinkai-plan): ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
      content: encodeUtf8ToBase64(JSON.stringify(stateToPush, null, 2)),
    };
    if (config.branch.trim()) {
      body.branch = config.branch.trim();
    }
    if (sha) {
      body.sha = sha;
    }

    return fetchImpl(url, {
      method: 'PUT',
      headers: buildHeaders(config.token),
      body: JSON.stringify(body),
    });
  };

  let currentSha = knownSha;
  let stateToWrite = localState;
  let mergedWithRemote = false;

  // 若未知 SHA，先尝试拉取一次以合并远端已有数据，避免直接覆盖另一台设备的记录
  if (!currentSha) {
    const remote = await fetchRemotePlanState(config, fetchImpl);
    if (remote.exists && remote.state) {
      stateToWrite = mergePlanState(localState, remote.state);
      currentSha = remote.sha;
      mergedWithRemote = true;
    }
  }

  let res = await attemptPush(stateToWrite, currentSha);

  // 遇到 409/422 并发冲突时，拉取远端最新内容合并后自动重试
  if (res.status === 409 || res.status === 422) {
    const latestRemote = await fetchRemotePlanState(config, fetchImpl);
    if (latestRemote.exists && latestRemote.state) {
      stateToWrite = mergePlanState(localState, latestRemote.state);
      currentSha = latestRemote.sha;
      mergedWithRemote = true;
      res = await attemptPush(stateToWrite, currentSha);
    }
  }

  if (!res.ok) {
    const errText = await safeReadError(res);
    throw new Error(`同步到 GitHub 失败 (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { content?: { sha?: string } };
  return {
    state: stateToWrite,
    sha: data.content?.sha || currentSha || '',
    mergedWithRemote,
  };
}

/**
 * 双向同步（打开页面 / 手动点同步 / 切回窗口时调用）：
 * 1. 拉取远端最新数据
 * 2. 若远端不存在，将本地状态初始化推送上去
 * 3. 若存在，合并本地与远端，若合并结果与远端有差异则推送回 GitHub
 */
export async function syncWithGitHub(
  config: GitHubSyncConfig,
  localState: PlanState,
  fetchImpl: typeof fetch = fetch
): Promise<RemotePushResult> {
  const remote = await fetchRemotePlanState(config, fetchImpl);
  if (!remote.exists || !remote.state) {
    return pushPlanStateToGitHub(config, localState, undefined, fetchImpl);
  }

  const merged = mergePlanState(localState, remote.state);
  const remoteSerialized = JSON.stringify(remote.state);
  const mergedSerialized = JSON.stringify(merged);

  if (remoteSerialized === mergedSerialized) {
    return {
      state: merged,
      sha: remote.sha || '',
      mergedWithRemote: true,
    };
  }

  return pushPlanStateToGitHub(config, merged, remote.sha, fetchImpl);
}

/**
 * 测试 GitHub 仓库访问权限与 Token 有效性
 */
export async function testGitHubConnection(
  config: GitHubSyncConfig,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; repoFullName: string; isPrivate: boolean; hasDataFile: boolean }> {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(
    config.owner.trim()
  )}/${encodeURIComponent(config.repo.trim())}`;
  const repoRes = await fetchImpl(repoUrl, {
    method: 'GET',
    headers: buildHeaders(config.token),
  });

  if (!repoRes.ok) {
    const errText = await safeReadError(repoRes);
    throw new Error(`无法访问仓库 (${repoRes.status}): ${errText}`);
  }

  const repoInfo = (await repoRes.json()) as {
    full_name: string;
    private: boolean;
    permissions?: { push?: boolean };
  };

  const remote = await fetchRemotePlanState(config, fetchImpl);

  return {
    ok: true,
    repoFullName: repoInfo.full_name,
    isPrivate: Boolean(repoInfo.private),
    hasDataFile: remote.exists,
  };
}

/**
 * 生成便于在另一台设备（如去图书馆的笔记本）粘贴的配置导入串
 */
export function encodeConfigShareString(config: GitHubSyncConfig): string {
  return `YINKAI_SYNC::${encodeUtf8ToBase64(JSON.stringify(config))}`;
}

export function decodeConfigShareString(input: string): GitHubSyncConfig {
  const trimmed = input.trim();
  const raw = trimmed.startsWith('YINKAI_SYNC::')
    ? trimmed.slice('YINKAI_SYNC::'.length)
    : trimmed;
  const parsed = JSON.parse(decodeBase64ToUtf8(raw)) as Partial<GitHubSyncConfig>;
  if (!parsed.owner || !parsed.repo || !parsed.token) {
    throw new Error('配置串缺少 owner、repo 或 token 字段');
  }
  return { ...DEFAULT_SYNC_CONFIG, ...parsed };
}

async function safeReadError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || res.statusText;
  } catch {
    return res.statusText || '未知错误';
  }
}
