# ServiceOS — PostgreSQL / Supabase migrations

These migrations are the **single source of truth** for the ServiceOS backend
structure: schema, constraints, indexes, functions, triggers and Row Level
Security all live here. Any Supabase project — the current test project or a
brand-new one — is reproduced by running them in order. See
`docs/BOOTSTRAP_NEW_SUPABASE.md`. Never edit an applied migration; add a new
numbered file.

## Order

Run in filename order (`0001` → `0027`); each depends on tables created
by the ones before it.

| File | Tables |
|---|---|
| `0001_workspaces_and_access.sql` | `profiles`, `workspaces`, `workspace_members`, `role_permissions` |
| `0002_people_and_catalog.sql` | `clients`, `staff_profiles`, `services`, `service_staff`, `resources`, `working_hours` |
| `0003_financial_buckets.sql` | `financial_buckets` |
| `0004_scheduling.sql` | `appointment_series`, `appointments`, `appointment_resources`, `waiting_list` |
| `0005_invoicing.sql` | `invoices`, `invoice_items`, `payments` |
| `0006_audit_log.sql` | `audit_logs` |
| `0007_onboarding_booking_mode.sql` | `workspaces.booking_mode` (idempotent) |
| `0008_workspace_hardening.sql` | `onboarding_completed_at`, reserved-slug rule (`is_slug_allowed`), `profiles.id → auth.users` FK, immutable slug/identity triggers (constraints `NOT VALID`) |
| `0009_rls_helpers_and_policies.sql` | RLS enabled on all tables, helper functions, Phase 1 policies (workspaces, members, profiles, services, staff, buckets, working hours) |
| `0010_provisioning_and_onboarding.sql` | `provision_workspace()` (service role only) and `complete_onboarding()` (user, RLS) |
| `0011_booking_integrity.sql` | `btree_gist`; `busy_from`/`busy_until` (trigger, includes service buffers); **EXCLUDE constraints** against staff and resource double booking; `appointments.resource_id`; cross-workspace reference guard triggers; `workspaces.auto_confirm_bookings`; normalized client phone |
| `0012_booking_rls_and_helpers.sql` | RLS for clients, appointments (Visibility enforced in the DB), resources, series, audit log; `can_see_appointment`, `list_masked_appointments`, `resolve_financial_bucket`, `workspace_financial_bucket_kinds` |
| `0013_public_booking.sql` | Guest booking API (service role only): `get_public_booking_catalog`, `get_public_busy`, `create_public_booking` (one transaction: validate, find-or-create client, insert appointment, audit) |
| `0016_security_hardening.sql` | Advisor fixes: no EXECUTE on trigger functions for PUBLIC/anon/authenticated; `btree_gist` moved to `extensions`; split `FOR ALL` write policies (closes an `admin` read of the PRIVATE financial bucket). **Apply after the first E2E, before production** |
| `0017_business_profile_and_discovery.sql` | Business profile columns, `public_booking_enabled` / `discoverable` (independent switches), service description, public profile in the booking catalog, `list_discoverable_businesses`. **Applied to Dev** |
| `0018_client_accounts_and_my_bookings.sql` | Client accounts (own-row RLS), per-appointment booking claims (hashed token, no client access), service-role RPCs for claim / list / cancel / reschedule. **Applied to Dev** |
| `0019_staff_scheduling.sql` | Staff title / sort order / schedule mode; several non-overlapping `working_hours` intervals per weekday (CHECK + trigger); `time_off` (business closures and staff time off, same-workspace guard, RLS); resource description / sort order; `service_resources`; booking rules on `workspaces` (min notice, horizon, slot interval, cancel / reschedule deadlines); restrict-delete triggers for staff, resources, services used by appointments; public catalog + `create_public_booking` / `cancel_my_booking` / `reschedule_my_booking` enforce the rules. **Applied to Dev** |
| `0020_replace_working_hours.sql` | `replace_working_hours(workspace, staff, rows)`: atomic replace of one owner's weekly hours (SECURITY INVOKER, RLS applies). **Applied to Dev** |
| `0021_work_pipeline.sql` | Work pipeline: `leads`, `quotes` (+`quote_items`), `jobs`, `projects` (visibility and financial bucket as independent columns, archive instead of delete), invoice relation columns, idempotent SECURITY INVOKER conversion functions, `can_see_work_row`. **Applied to Dev** |
| `0022_finance_invoices.sql` | Finance: atomic per-workspace invoice numbering (`invoice_counters`, `next_invoice_number`), line items, payments with void, derived overdue, total always = sum of items, bucket + visibility RLS, `create_invoice` / `record_payment` / `cancel_invoice` etc. **Applied to Dev** |
| `0023_waiting_list_and_inbox.sql` | Waiting list columns + guards; `inbox_events` (trigger-produced booking events with dedupe key, generic text for private appointments), `record_inbox_event`. **Applied to Dev** |
| `0024_analytics.sql` | `analytics_overview` (SECURITY INVOKER: RLS applies to every row it reads; revenue only with finance.view; workspace-local days). **Applied to Dev** |
| `0025_external_calendars.sql` | Google Calendar FreeBusy: `external_calendar_connections` (encrypted refresh token, selected calendar ids, busy cache start/end only), `external_calendar_invites` (hashed single-use connect links), same-workspace guard, `claim_external_calendar_refresh` / `issue_external_calendar_invite` / `consume_external_calendar_invite`. Service role only (RLS on, no policies). **Applied to production 2026-10-13** (docs/EXTERNAL_CALENDAR.md) |
| `0026_external_calendar_subject.sql` | `external_calendar_connections.google_subject_hash` (HMAC of the verified Google account id) + partial index; additive. **Applied to production 2026-10-13** (after a fresh backup, an isolated restore + apply test; content of all public tables unchanged) |
| `0027_inbox_snapshot_and_delete_guard.sql` | `inbox_events.details` (snapshot of the appointment at the moment of the event + initiator), dedupe per transaction (A→B→A = separate events), `guard_appointment_delete` (no physical delete of history / online bookings / linked rows), permission `appointments.correct` + `guard_appointment_history` (only owner / admin / manager change a recorded outcome), `forget_client_in_inbox` (a deleted client leaves no name in the Inbox). **Applied to production 2026-10-23** (fresh encrypted backup, isolated restore + apply test: only `role_permissions` +3 rows, every other `public`/`auth` table unchanged, Auth 11/11 users; production checked the same way after applying) — see `docs/BOOKING_STATUSES_AND_INBOX.md` |
| `0035_ai_assistant.sql` | `ai_usage` (token counts per AI request, no text): RLS, SELECT for owner/admin only, insert by the server (service role) only, append-only; `ai_usage_month_totals()` (service role only) for the shared monthly budget. **Applied to the shared Supabase project** (migration journal entry, table, function and policy verified read-only on 2026-12-11) |
| `0036_ai_usage_channel.sql` | `ai_usage.channel` ('staff' / 'public') + `ai_usage_month_totals_by_channel()` (service role only): separate month budget for the customer-facing assistant. **Not applied yet** |
| `0037_ai_pending_actions.sql` | `ai_pending_actions`: one-time, short-lived proposals of the staff assistant (book / move / cancel) shown as confirmation cards; ids and times only, own rows only (RLS). Needed only for flag `ai_actions`. **Not applied yet** |
| `0015_service_role_default_privileges.sql` | Default privileges for the service role on future tables/sequences (service role only; no change to anon/authenticated or RLS) |
| `0014_rate_limits.sql` | `rate_limits` table + `rate_limit_hit()` (PostgreSQL rate limiting, hashed subjects, service role only) |
| `0038_appointment_client_locale.sql` | `appointments.client_locale` (nullable): language for booking e-mails. The app works without it (German e-mails). `0037` belongs to a parallel change (AI actions); the two are independent. **Not applied yet** |

## Design notes that mirror the app layer

- Every table is `workspace_id`-scoped with an index on it — matches
  `src/server/repository/registry.ts`, where every mock repository is
  keyed by workspace.
- `appointments.visibility` and `appointments.financial_bucket_id` are
  **two independent columns** — see `src/server/services/masking.ts` and
  `src/server/permissions/roles.ts` for the application-layer half of
  this rule. Never collapse them into one `is_private` boolean.
- `role_permissions` is the SQL twin of `src/server/permissions/roles.ts`
  — when RLS policies are written, they read this table instead of
  duplicating the matrix in policy code.
- `audit_logs` columns match `src/features/auditLog/types.ts` field for
  field.

## Applying

Empty project: run `0001` → `0027` in order (SQL Editor, or `supabase db push`).
`0001`–`0006` use `create type` without `if not exists`, so they run once, on
an empty database. `0007`–`0016` are idempotent. A project that already has
`0001`–`0006` needs only `0007`+.

Tests (`npm test`) replay every migration from scratch in an in-process
Postgres and exercise tenant isolation and role permissions
(`src/server/db/__tests__`). Seed/demo data is deliberately NOT part of the
migrations.
