# Step-by-step guides (/help/business, /help/client)

Public pages with screenshots in four languages. No sign-in, no database changes.

- Texts: `src/content/help/texts.ts`. Names in `{braces}` come from the app dictionary, so a renamed button updates the text by itself.
- Topics and number of steps: `src/content/help/guides.ts`.
- Pictures: `public/static/help/<language>/<topic>-<step>.webp`. The arrow is drawn by the page from `src/content/help/shots.json`.
- `/help` asks who the visitor is; the first screen links there. `HelpLink` is the visible link on public and client pages.
- Other links: sidebar, "More", Settings, last onboarding step, `/business`, `/client`, "My bookings", the booking page (new tab).

## When a screen changes

1. Start a local copy with a local Supabase (never the real project: the script creates test accounts).
2. Run once per language (`ru`, `uk`, `de`, `en`), one after the other: parallel runs overwrite each other's arrow positions.
   Google Chrome and `playwright-core` are needed:
   `BASE_URL=http://localhost:3000 PLAYWRIGHT=/path/to/playwright-core node scripts/help-screenshots.mjs ru`
3. Look at the pages, then run `npx vitest run src/content/help`.

The sign-up limit (10 per hour and address) also applies locally: one language uses two sign-ups.
