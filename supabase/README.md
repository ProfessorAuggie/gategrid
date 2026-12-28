# Student accounts on Vercel

Use a Supabase Free project and an existing Vercel Hobby project for a personal, non-commercial site. Check [Supabase Free limits](https://supabase.com/pricing) and [Vercel Hobby eligibility](https://vercel.com/docs/plans/hobby). Stay within the free quotas. The site also works without a Supabase project.

The production build for `gategrid.vercel.app` uses the Supabase URL and browser publishable key in [production.json](../scripts/production.json). These two values are public. Database permissions and row-level security control access to progress. Local servers, previews and forks do not load this file by default. To switch projects, supply both environment variables. To turn accounts off, set both variables to empty strings and redeploy.

## Set up another project

1. Open the [Supabase dashboard](https://supabase.com/dashboard/projects). Choose an existing GateGrid project or create one in a Free organization. Store its database password in a password manager.
2. In **SQL Editor**, run [the progress migration](migrations/202612280001_gategrid_progress.sql) once. It creates one private row per student. If the table already exists, check the migration history before proceeding.
3. Under **Authentication → Providers**, enable email and password sign-up. Keep email confirmation enabled. Under **URL Configuration**, set the site URL to `https://gategrid.vercel.app` and allow `https://gategrid.vercel.app/` as a redirect. For local development also allow `http://localhost:3000/`. Only add exact origins you control.
4. In the project’s **Connect** dialog, find the project URL and the publishable key. In the GateGrid [Vercel project](https://vercel.com/dashboard) open **Settings → Environment Variables**. Set these two variables in Production.

| Variable | Public value |
| --- | --- |
| `SUPABASE_URL` | The project URL ending in `.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The key starting with `sb_publishable_` |

5. Redeploy the current commit in Vercel. The build copies the pinned Supabase browser SDK and the two public settings into the static site. A partial configuration or a secret key fails the build.

**Email delivery matters.** Supabase’s built-in email service restricts recipients and sending volume. For public sign-ups and password resets, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a provider whose free quota covers your use. Test delivery before inviting students. Keep SMTP credentials in Supabase.

Never put a database password, secret key, service-role key or access token in a browser build, Git or a chat message. Row-level security restricts reads and writes to the signed-in user. The browser cannot change a row’s owner or revision. Account deletion cascades to that user’s progress.

## Test before inviting students

- Run `npm ci`. For local testing copy [the example settings](../.env.example) to `.env.local`, set the two public values and run `npm run dev`. Use a development project for test accounts.
- Signed out, open **Study plans** and compare the five options. Check that **My timetable** and direct plan setup links require sign-in. Bookmark a subject, then choose **Sign in → Create a free account**. Open the confirmation email in the same browser and on the same device. The sign-in flow uses PKCE.
- Choose **Copy to my account** and check your bookmark. Create a timetable, tick a task and a syllabus topic, then wait for the saved message. Reload and check again. Download the calendar. On signing out, verify that the timetable is inaccessible and guest study progress is unchanged.
- Sign in on a second device to verify the saved changes. With a different test account choose **Start fresh** and check that the first account’s data is absent. Try **Forgot password?** and open the link in the requesting browser.
- If two sessions edit the same revision, GateGrid blocks the stale write. Review unsaved work before reloading. Network failures can be retried while the tab stays open.

`npm test` exercises the account and storage logic with a simulated client. It does not create accounts, contact the database or send email.
