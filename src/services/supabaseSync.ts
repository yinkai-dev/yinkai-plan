import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { mergePlanState } from '../core/engine';
import { AuthUserSummary, PlanState, SupabaseProjectConfig } from '../types/plan';

const SUPABASE_CONFIG_KEY = 'yinkai_plan_supabase_config_v1';
const TABLE_NAME = 'user_plan_states';

/**
 * 供用户在 Supabase SQL Editor 中一键粘贴执行的初始化 SQL
 */
export const SUPABASE_SCHEMA_SQL = `create table if not exists public.user_plan_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

revoke all on table public.user_plan_states from anon;
grant select, insert, update on table public.user_plan_states to authenticated;

alter table public.user_plan_states enable row level security;

drop policy if exists "users can read own plan state" on public.user_plan_states;
create policy "users can read own plan state"
  on public.user_plan_states for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "users can insert own plan state" on public.user_plan_states;
create policy "users can insert own plan state"
  on public.user_plan_states for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "users can update own plan state" on public.user_plan_states;
create policy "users can update own plan state"
  on public.user_plan_states for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_plan_states'
  ) then
    alter publication supabase_realtime add table public.user_plan_states;
  end if;
end $$;`;

/**
 * 读取通过构建环境变量预置的 Supabase 项目配置（部署到 GitHub Pages 后所有设备免填直连）
 */
export function getEnvSupabaseConfig(): SupabaseProjectConfig {
  const url = (import.meta.env?.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const anonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  return { url, anonKey };
}

/**
 * 读取本地存储的 Supabase 项目配置（用于本地测试或覆盖环境变量）
 */
export function loadStoredSupabaseConfig(): SupabaseProjectConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw) as Partial<SupabaseProjectConfig>;
    return {
      url: (parsed.url || '').trim(),
      anonKey: (parsed.anonKey || '').trim(),
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function saveStoredSupabaseConfig(config: SupabaseProjectConfig): void {
  try {
    localStorage.setItem(
      SUPABASE_CONFIG_KEY,
      JSON.stringify({
        url: config.url.trim(),
        anonKey: config.anonKey.trim(),
      })
    );
  } catch {
    // 忽略本地存储异常
  }
}

/**
 * 获取当前生效的 Supabase 配置：优先使用本地手动配置，其次使用构建期预置环境变量
 */
export function resolveSupabaseConfig(): {
  config: SupabaseProjectConfig;
  source: 'local' | 'env' | 'none';
} {
  const local = loadStoredSupabaseConfig();
  if (isSupabaseConfigured(local)) {
    return { config: local, source: 'local' };
  }
  const env = getEnvSupabaseConfig();
  if (isSupabaseConfigured(env)) {
    return { config: env, source: 'env' };
  }
  return { config: { url: '', anonKey: '' }, source: 'none' };
}

export function isSupabaseConfigured(config: SupabaseProjectConfig): boolean {
  return Boolean(
    config.url.trim().startsWith('https://') && config.anonKey.trim().length > 10
  );
}

// 缓存单一 SupabaseClient 实例，避免重复初始化产生多 GoTrueClient 警告
let cachedKey = '';
let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(config: SupabaseProjectConfig): SupabaseClient | null {
  if (!isSupabaseConfigured(config)) return null;
  const key = `${config.url.trim()}::${config.anonKey.trim()}`;
  if (cachedClient && cachedKey === key) {
    return cachedClient;
  }
  cachedKey = key;
  cachedClient = createClient(config.url.trim(), config.anonKey.trim(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

/**
 * 将 Supabase Auth 错误翻译为友好清晰的中文提示
 */
export function formatSupabaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '未知错误');
  if (/Invalid login credentials/i.test(raw)) {
    return '邮箱或密码不正确，请检查后重试。';
  }
  if (/Email not confirmed/i.test(raw)) {
    return '该邮箱尚未完成验证：请查收确认邮件，或在 Supabase Auth 设置中关闭 Confirm email。';
  }
  if (/User already registered/i.test(raw)) {
    return '该邮箱已注册，请直接切换到「登录已有账号」。';
  }
  if (/Password should be at least/i.test(raw)) {
    return '密码长度至少需要 6 位。';
  }
  if (/relation .*user_plan_states.* does not exist/i.test(raw) || /42P01/.test(raw)) {
    return '云端数据表尚未初始化：请先复制下方 SQL 到 Supabase SQL Editor 运行一次。';
  }
  if (/Failed to fetch/i.test(raw)) {
    return '暂时无法连接到 Supabase，请检查 Project URL 或当前网络状态。';
  }
  return raw;
}

/**
 * 获取当前已登录用户会话
 */
export async function getCurrentAuthUser(
  config: SupabaseProjectConfig
): Promise<AuthUserSummary | null> {
  const client = getSupabaseClient(config);
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) return null;
  return {
    id: data.session.user.id,
    email: data.session.user.email || '',
  };
}

/**
 * 订阅账号登录状态变化
 */
export function subscribeAuthState(
  config: SupabaseProjectConfig,
  onChange: (user: AuthUserSummary | null) => void
): () => void {
  const client = getSupabaseClient(config);
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      onChange({ id: session.user.id, email: session.user.email || '' });
    } else {
      onChange(null);
    }
  });
  return () => data.subscription.unsubscribe();
}

/**
 * 邮箱 + 密码登录
 */
export async function signInWithEmail(
  config: SupabaseProjectConfig,
  email: string,
  password: string
): Promise<AuthUserSummary> {
  const client = getSupabaseClient(config);
  if (!client) throw new Error('尚未配置 Supabase 项目连接信息');
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    throw new Error(formatSupabaseError(error || new Error('登录失败')));
  }
  return { id: data.user.id, email: data.user.email || email.trim() };
}

/**
 * 邮箱 + 密码注册
 */
export async function signUpWithEmail(
  config: SupabaseProjectConfig,
  email: string,
  password: string
): Promise<{ user: AuthUserSummary | null; needsEmailConfirmation: boolean }> {
  const client = getSupabaseClient(config);
  if (!client) throw new Error('尚未配置 Supabase 项目连接信息');
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(formatSupabaseError(error));
  }
  const hasSession = Boolean(data.session && data.user);
  return {
    user: data.user ? { id: data.user.id, email: data.user.email || email.trim() } : null,
    needsEmailConfirmation: !hasSession,
  };
}

/**
 * 退出当前账号
 */
export async function signOutAccount(config: SupabaseProjectConfig): Promise<void> {
  const client = getSupabaseClient(config);
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw new Error(formatSupabaseError(error));
}

export interface CloudStorageAdapter {
  fetchState: (userId: string) => Promise<PlanState | null>;
  saveState: (userId: string, state: PlanState) => Promise<void>;
}

/**
 * 基于核心确定性合并器的双向同步算法（与具体客户端解耦，便于单元测试）：
 * 1. 拉取云端状态；若为空则直接上传本地状态
 * 2. 若云端有数据，与本地执行 mergePlanState 合并（保留两端各自新增任务，最新时间戳优先）
 * 3. 仅当合并结果与云端不同时写回云端，减少无效流量与回环推送
 */
export async function syncWithCloudAdapter(
  adapter: CloudStorageAdapter,
  userId: string,
  localState: PlanState
): Promise<{ state: PlanState; pushed: boolean }> {
  const remoteState = await adapter.fetchState(userId);
  if (!remoteState) {
    await adapter.saveState(userId, localState);
    return { state: localState, pushed: true };
  }

  const merged = mergePlanState(localState, remoteState);
  const remoteJson = JSON.stringify(remoteState);
  const mergedJson = JSON.stringify(merged);

  if (remoteJson !== mergedJson) {
    await adapter.saveState(userId, merged);
    return { state: merged, pushed: true };
  }

  return { state: merged, pushed: false };
}

function createSupabaseAdapter(client: SupabaseClient): CloudStorageAdapter {
  return {
    async fetchState(userId: string): Promise<PlanState | null> {
      const { data, error } = await client
        .from(TABLE_NAME)
        .select('state')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new Error(formatSupabaseError(error));
      }
      const parsed = data?.state as PlanState | undefined;
      if (parsed && parsed.schemaVersion === 1 && parsed.days) {
        return parsed;
      }
      return null;
    },
    async saveState(userId: string, state: PlanState): Promise<void> {
      const { error } = await client.from(TABLE_NAME).upsert(
        {
          user_id: userId,
          state,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (error) {
        throw new Error(formatSupabaseError(error));
      }
    },
  };
}

/**
 * 与 Supabase 执行一次完整的拉取 + 合并 + 回推双向同步
 */
export async function syncPlanWithSupabase(
  config: SupabaseProjectConfig,
  userId: string,
  localState: PlanState
): Promise<{ state: PlanState; pushed: boolean }> {
  const client = getSupabaseClient(config);
  if (!client) throw new Error('尚未配置 Supabase 项目连接信息');
  return syncWithCloudAdapter(createSupabaseAdapter(client), userId, localState);
}

/**
 * 直接将本地最新状态推送到 Supabase（防抖自动保存使用）
 */
export async function pushPlanToSupabase(
  config: SupabaseProjectConfig,
  userId: string,
  localState: PlanState
): Promise<void> {
  const client = getSupabaseClient(config);
  if (!client) throw new Error('尚未配置 Supabase 项目连接信息');
  const adapter = createSupabaseAdapter(client);
  await adapter.saveState(userId, localState);
}

/**
 * 订阅 Supabase Realtime 通道：另一台设备保存后毫秒级自动推送到当前浏览器
 */
export function subscribeSupabaseRealtime(
  config: SupabaseProjectConfig,
  userId: string,
  onRemoteState: (remoteState: PlanState) => void,
  onChannelStatus?: (connected: boolean) => void
): () => void {
  const client = getSupabaseClient(config);
  if (!client) return () => {};

  let disposed = false;
  const channel: RealtimeChannel = client
    .channel(`yinkai-plan-sync:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_NAME,
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        if (disposed) return;
        const nextRow = payload.new as { state?: PlanState } | undefined;
        const incoming = nextRow?.state;
        if (incoming && incoming.schemaVersion === 1 && incoming.days) {
          onRemoteState(incoming);
        }
      }
    )
    .subscribe((status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        onChannelStatus?.(true);
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onChannelStatus?.(false);
      }
    });

  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}
