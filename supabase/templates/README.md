# LiveTermin e-mails (Supabase Auth)

`confirmation.html` (sign-up) and `recovery.html` (password reset) in German,
English, Russian and Ukrainian. They are generated: edit `build.py`, then run
`python3 supabase/templates/build.py` and copy the new subject into
`supabase/config.toml`.

The local stack picks them up from `config.toml`. The cloud project does not:
paste them in by hand.

## Cloud setup

1. Authentication → Emails → Templates:
   - **Confirm signup**: subject from `confirmation.subject.txt`, body from `confirmation.html`.
   - **Reset password**: subject from `recovery.subject.txt`, body from `recovery.html`.
2. Authentication → URL Configuration:
   - **Site URL** must be the same origin the app uses (`NEXT_PUBLIC_APP_URL`), without a trailing slash.
   - **Redirect URLs** must allow `<Site URL>/?mail_lang=*` (or `<Site URL>/**`).
   If either is wrong, e-mails still arrive, but in the language chosen at sign-up, or German.
3. Authentication → SMTP Settings: a custom sender on the product domain. The
   built-in Supabase sender is for testing only.
4. Send one test sign-up and one password reset to a real mailbox.

The footer names Labrity as the provider: confirm this matches the Impressum.
