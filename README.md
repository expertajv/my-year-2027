# 2027 is my year

A planner for the year that stays the same on every device. Make an account and start.

- **Site:** GitHub Pages, from the `gh-pages` branch (`npm run deploy`).
- **Login and data:** Supabase. The table and its security rules are in `supabase/migrations`.
- The app works from a copy in the browser, so it is fast and works offline once open, and merges changes both ways.

        npm install
        npm run dev      # http://localhost:2027
        npm run build
        npm run deploy

Where things are:

- `src/data/seed.ts`: what a new planner starts with (empty).
- `src/data/daily.ts`: daily greetings and focus ideas.
- `src/cloud-config.ts`: Supabase address and publishable key. Safe to be public; the secret key must never go here.
- `src/sync.ts`, `src/lib/merge.ts`: syncing and merging.
- `src/lib/habits.ts`, `src/lib/repeats.ts`: streaks and repeating tasks.
- `src/model.ts`: the data model. New sections go in their own top-level key with a default, or saved planners stop loading.

No personal planner data is in this repository.
