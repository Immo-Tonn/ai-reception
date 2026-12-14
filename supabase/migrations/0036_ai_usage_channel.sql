-- ServiceOS — 0036: AI usage by channel (staff assistant vs customer-facing assistant)
--
-- The customer-facing assistant on the public booking page is anonymous, so it has its OWN
-- share of the monthly budget (otherwise bots could use up the budget of the staff assistant).
-- `channel` tells the two apart; existing rows are "staff". Additive: one column with a default,
-- one new function. Same privileges as 0035: the server writes, nobody updates or deletes.

alter table public.ai_usage
  add column if not exists channel text not null default 'staff' check (channel in ('staff', 'public'));

-- Token totals of the current calendar month (UTC) for ONE channel, over all workspaces.
-- Service role only (the global total must not be readable by a signed-in user).
create or replace function public.ai_usage_month_totals_by_channel(p_channel text)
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
  where u.channel = p_channel
    and u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function public.ai_usage_month_totals_by_channel(text) from public, anon, authenticated;
grant execute on function public.ai_usage_month_totals_by_channel(text) to service_role;
