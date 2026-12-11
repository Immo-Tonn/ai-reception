-- ServiceOS — 0035: AI assistant usage ledger (token counts only)
--
-- One row per answered AI request: which workspace, which user, which model and
-- HOW MANY tokens. NO message text, NO answer text, NO client data is stored.
--
-- Who writes: ONLY the server (service role), after it has checked the session and
-- the workspace membership (src/server/ai/usage.ts — the single insert). Signed-in
-- users get SELECT only, and only owner/admin (settings.manage) of their own
-- workspace. Reason: the monthly budget is shared by every workspace; if a member
-- could insert rows through the API, one fake row ("100 million tokens") would
-- switch the assistant off for everybody (the same flaw audit_logs had before 0033).
--
-- The month total over ALL workspaces is read by a service-role-only function.
-- Additive: new table + new function, no change to existing objects.

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- No FK on purpose: the ledger must survive the removal of a profile (cost accounting).
  user_id uuid,
  model text not null check (char_length(model) between 1 and 100),
  input_tokens integer not null check (input_tokens between 0 and 5000000),
  output_tokens integer not null check (output_tokens between 0 and 5000000),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_workspace_created on public.ai_usage (workspace_id, created_at);
create index if not exists idx_ai_usage_created on public.ai_usage (created_at);

alter table public.ai_usage enable row level security;

-- Privileges: nobody but the server writes; nobody updates or deletes (append-only).
revoke all on table public.ai_usage from public, anon, authenticated, service_role;
grant select on table public.ai_usage to authenticated;
grant select, insert on table public.ai_usage to service_role;

-- Owner / admin read the usage of their own workspace. No insert / update / delete policy exists.
drop policy if exists ai_usage_select on public.ai_usage;
create policy ai_usage_select on public.ai_usage
  for select to authenticated
  using (public.has_workspace_permission(workspace_id, 'settings.manage'));

-- Token totals of the current calendar month (UTC) over ALL workspaces: the budget guard.
-- Service role only: a signed-in user must not be able to read the global total.
create or replace function public.ai_usage_month_totals()
returns table (input_tokens bigint, output_tokens bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(sum(u.input_tokens), 0)::bigint,
    coalesce(sum(u.output_tokens), 0)::bigint
  from public.ai_usage u
  where u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function public.ai_usage_month_totals() from public, anon, authenticated;
grant execute on function public.ai_usage_month_totals() to service_role;
