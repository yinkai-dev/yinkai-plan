-- ============================================================================
-- Yinkai Plan · Supabase 0元云数据库初始化脚本（符合 Supabase 安全与 RLS 最佳实践）
-- ============================================================================

-- 1. 创建用户计划状态表（每位登录用户独立一行，存放完整 JSON 状态）
create table if not exists public.user_plan_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. 显式授予 authenticated 角色所需最小表权限并启用行级安全（RLS）
revoke all on table public.user_plan_states from anon;
grant select, insert, update on table public.user_plan_states to authenticated;

alter table public.user_plan_states enable row level security;

drop policy if exists "users can read own plan state" on public.user_plan_states;
create policy "users can read own plan state"
  on public.user_plan_states
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "users can insert own plan state" on public.user_plan_states;
create policy "users can insert own plan state"
  on public.user_plan_states
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "users can update own plan state" on public.user_plan_states;
create policy "users can update own plan state"
  on public.user_plan_states
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 3. 自动维护 updated_at 时间戳（显式锁定 search_path 满足安全巡检要求）
create or replace function public.touch_user_plan_states_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_plan_states_updated_at on public.user_plan_states;
create trigger trg_user_plan_states_updated_at
  before update on public.user_plan_states
  for each row
  execute function public.touch_user_plan_states_updated_at();

-- 4. 开启 Realtime 毫秒级多端同步（台式机与图书馆笔记本即时互通）
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_plan_states'
  ) then
    alter publication supabase_realtime add table public.user_plan_states;
  end if;
end $$;
