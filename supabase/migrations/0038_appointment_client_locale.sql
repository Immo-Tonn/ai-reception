-- ServiceOS — 0038: language of the person who booked online
--
-- Booking e-mails go to the client in the language they booked in. Without this column the e-mails
-- still work and are sent in German. Additive: one nullable column, no backfill, existing policies apply.
-- Not personal data on its own; anonymising a client keeps it (it says nothing without the client).

alter table public.appointments
  add column if not exists client_locale text check (client_locale in ('de', 'en', 'uk', 'ru'));
