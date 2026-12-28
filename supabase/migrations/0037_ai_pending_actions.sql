-- ServiceOS — 0037: AI assistant — pending actions (confirmation cards)
--
-- The staff assistant may PROPOSE one of three changes: book, move or cancel an
-- appointment. A proposal is stored here and shown to the user as a card. NOTHING
-- is changed until the signed-in user presses "Confirm"; only then does the server
-- run the existing appointment service (permission check, working hours, conflicts,
-- audit log with source "assistant") as that user, under Row Level Security.
--
-- What is stored: the kind and the parameters (ids, date, time). NO chat text, NO
-- client names, NO prices. The proposal is one-time (status moves out of "pending"
-- exactly once), expires after a few minutes, and belongs to ONE user in ONE workspace.
--
-- Who writes: the signed-in user's own client (no service role). A member can only
-- insert / resolve their OWN rows. Resolving does not need to be trusted: executing
-- goes through the normal services, which check the permission again, so a hand-made
-- row can never do more than the user could do in the calendar anyway.
-- Additive: new table only, no change to existing objects.

create table if not exists public.ai_pending_actions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('create_appointment', 'move_appointment', 'cancel_appointment')),
  params jsonb not null check (jsonb_typeof(params) = 'object' and pg_column_size(params) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'failed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  resolved_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '1 hour')
);

create index if not exists idx_ai_pending_actions_user on public.ai_pending_actions (workspace_id, user_id, created_at desc);

alter table public.ai_pending_actions enable row level security;

-- Privileges: select / insert for the user; update only the two resolution columns; never delete.
revoke all on table public.ai_pending_actions from public, anon, authenticated;
grant select, insert on table public.ai_pending_actions to authenticated;
grant update (status, resolved_at) on table public.ai_pending_actions to authenticated;

drop policy if exists ai_pending_actions_select on public.ai_pending_actions;
create policy ai_pending_actions_select on public.ai_pending_actions
  for select to authenticated
  using (user_id = (select auth.uid()) and public.has_workspace_permission(workspace_id, 'appointments.view'));

drop policy if exists ai_pending_actions_insert on public.ai_pending_actions;
create policy ai_pending_actions_insert on public.ai_pending_actions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and resolved_at is null
    and public.has_workspace_permission(workspace_id, 'appointments.view')
  );

-- A row can leave "pending" (or end as "failed" after "confirmed") but can never come back to "pending".
drop policy if exists ai_pending_actions_update on public.ai_pending_actions;
create policy ai_pending_actions_update on public.ai_pending_actions
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and status in ('pending', 'confirmed')
    and public.has_workspace_permission(workspace_id, 'appointments.view')
  )
  with check (user_id = (select auth.uid()) and status in ('confirmed', 'rejected', 'failed'));
