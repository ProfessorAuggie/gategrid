# Student accounts on Vercel

Use a Supabase Free project and an existing Vercel Hobby project for a personal, non-commercial site. Check [Supabase Free limits](https://supabase.com/pricing) and [Vercel Hobby eligibility](https://vercel.com/docs/plans/hobby). Stay within the free quotas. The site also works without a Supabase project.

The production build for `gategrid.vercel.app` uses the Supabase URL and browser publishable key in [production.json](../scripts/production.json). These two values are public. Database permissions and row-level security control access to progress. Local servers, previews and forks default to guest mode. They use this public pair only to fetch the three free templates during startup or build. To switch projects, supply both environment variables. To turn accounts off, set both variables to empty strings and redeploy.

## Set up another project

1. Open the [Supabase dashboard](https://supabase.com/dashboard/projects). Choose an existing GateGrid project or create one in a Free organization. Store its database password in a password manager.
2. In **SQL Editor**, apply the migrations once in order — [progress](migrations/202612280001_gategrid_progress.sql), [admin portal](migrations/20261228150333_gategrid_admin_portal.sql), [student profiles](migrations/20261228193849_gategrid_profiles.sql), [onboarding and insights](migrations/20261228195011_gategrid_onboarding.sql), [account deletion requests](migrations/20261229064854_gategrid_deletion_requests.sql), [paid plan access](migrations/20261229072144_gategrid_paid_curated_access.sql), [weekly availability](migrations/20261229075250_gategrid_weekly_availability.sql), [plan requests](migrations/20261229104914_gategrid_plan_requests.sql), [paid revision](migrations/20261229165337_gategrid_paid_revision.sql), [original payment QR](migrations/20261230043235_gategrid_fixed_payment_qr.sql), [preset UPI amounts](migrations/20261230062918_gategrid_plan_amount_qr.sql), then [free templates](migrations/20261230113657_gategrid_free_templates.sql). Populate the [free timetable templates](#free-timetable-templates) before building. On an existing project, check migration history first.
3. Under **Authentication → Providers**, enable email and password sign-up. Keep email confirmation enabled. Under **URL Configuration**, set the site URL to `https://gategrid.vercel.app` and allow `https://gategrid.vercel.app/` as a redirect. For local development also allow `http://localhost:3000/`. Only add exact origins you control.
4. In the project’s **Connect** dialog, find the project URL and the publishable key. In the GateGrid [Vercel project](https://vercel.com/dashboard) open **Settings → Environment Variables**. Set these two variables in Production.

| Variable | Public value |
| --- | --- |
| `SUPABASE_URL` | The project URL ending in `.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The key starting with `sb_publishable_` |

5. Redeploy the current commit in Vercel. The build copies the pinned Supabase browser SDK and the two public settings into the static site. A partial configuration or a secret key fails the build.

**Email delivery matters.** Supabase’s built-in email service restricts recipients and sending volume. For public sign-ups and password resets, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a provider whose free quota covers your use. Test delivery before inviting students. Keep SMTP credentials in Supabase.

Never put a database password, secret key, service-role key or access token in a browser build, Git or a chat message. Row-level security restricts direct reads and writes to the signed-in user's own row. The browser cannot change a row’s owner or revision. Account deletion cascades to that user’s progress.

## Row Level Security (RLS)

GateGrid enables RLS on every application table. The student tables `gategrid_profiles` and `gategrid_progress` require the caller’s own user ID and an active session. Students can insert, read and update their own data. Guests keep progress in their browser. Admins use permission-checked reports to view another student’s data.

Tables in `gategrid_private` deny direct client access. Functions that read these tables check the caller’s permissions separately. The payment function checks the caller and order status. Only the admin can retrieve the original Paytm image.

After changing tables, grants or policies, run [the RLS checks](tests/rls.sql) as the database owner in the Supabase SQL Editor. Run the entire file together so all temporary accounts and changes roll back. The checks include new tables named `public.gategrid_*` and tables in `gategrid_private`. A successful run returns `GateGrid RLS checks passed`.

## Student profiles and deletion

On first sign-in the profile form suggests the name from Supabase Auth. Students can choose **Maybe later**, save only their name or add academic details, GATE goals, current preparation and scheduling preferences. Row-level security limits direct access to each student's own `gategrid_profiles` row.

Changes to mock marks and coverage update `gategrid_private.study_history` once per measure per Indian calendar day. Clearing a measure removes its history. The read-only `gategrid_admin_insights` function checks admin membership before returning aggregate reports or a selected student's answers and history. Trend charts show the most recent 30 reporting days per measure. Active accounts have a sign-in or saved progress update in the past seven days.

**Account → Delete account** requires a matching email and a first-party session created in the last 15 minutes. The database derives the account ID from the session, queues the request, disables sign-in, removes admin membership and ends all sessions. Restrictive policies block existing tokens. Pending students are omitted from regular reports. [Profile tests](tests/profiles.sql) cover isolation and confirmation.

### Deletion requests

The **Deleted accounts** tab shows the pending queue. Only a verified admin can erase a pending request early after typing its email. Verify that the request came from the account address. A ticket cannot delete an active account. After permanent removal only aggregate daily counts remain in GateGrid’s report. [Deletion tests](tests/deletions.sql) cover permission checks, immediate removal, duplicate requests and the 720-hour expiry boundary using temporary accounts.

The hosted migration enables Supabase Cron and schedules `gategrid-purge-accounts` every minute. Each run picks up to 250 due requests, including any missed while offline. Row locks prevent duplicate processing. Check **Integrations → Cron** for failed runs or if the portal flags overdue requests. Automatic deletion requires the project and scheduler to remain running. A paused Free project must resume before cleanup can continue.

## Admin access

The portal starts locked. Only the database owner should grant access. Confirm the intended GateGrid login in **Authentication → Users**. Copy its user UUID, replace the placeholder below and run the statement in **SQL Editor**. Check that exactly one verified account matches. No role is inferred from signup order, an email domain or profile metadata.

```sql
insert into gategrid_private.admins (user_id)
select id from auth.users
where id = '<verified-user-uuid>'::uuid and email_confirmed_at is not null
  and not is_anonymous and deleted_at is null
on conflict do nothing returning user_id;
```

Refresh GateGrid and choose **Account → Admin portal**. To revoke access, run `delete from gategrid_private.admins where user_id = '<verified-user-uuid>'::uuid;` in SQL Editor. The next report request checks membership and session validity again. Keep `gategrid_private` out of exposed API schemas.

The directory includes up to 15 accounts per page, including accounts without progress. Sign-in and verification counts refer to all registered accounts. Selecting a user requests only that user's study snapshot and account fields. Admins cannot edit other students' rows. The deletion queue is separate from the read-only directory. Never include passwords, session tokens, or auth metadata in a report. Guest work and local scratch notes are outside the database.

Run [the database access tests](tests/admin.sql), [onboarding tests](tests/onboarding.sql) and [availability tests](tests/weekly.sql) as the database owner on a test project after applying the migrations. Each transaction uses temporary accounts and rolls back. Test mode on the website uses a separate tab and never impersonates a student.

## Free timetable templates

In the Supabase Table Editor, populate `public.gategrid_free_templates` with one row per free plan. Enter the plan ID in `plan` and a JSON array of blocks in `schedule`. Each block has the form `[dayCount, "Focus", "Assessment", "Lesson codes"]`. Lesson codes are space-separated pairs of subject and lesson indexes. The required totals are 92 days for `intensive`, 184 for `structured` and 365 for `annual`. To move projects, export these three rows directly from Supabase and import them into the new project. Keep exports outside Git.

Only these free blocks are public. The anonymous build client can read the two columns and cannot change them. The build validates all three plans before publishing. After edits, redeploy Vercel or restart the development server. Changing block order may change the meaning of existing task IDs, so check saved calendars before release. Student choices and completion marks stay in `public.gategrid_progress`.

## Paid plans

Only the three free schedules ship with the site. Both private tables start empty. As database owner, seed `gategrid_private.revision_plan.schedule` with a JSON array of 31 rows, each in the format `[1, "Topic", "Assessment", "Lesson codes"]`. The ₹299 one-time payment covers the revision timetable only. Load `gategrid_private.curated_plan.schedule` as a JSON object with the `courses`, `blocks` and `rounds` arrays used by `buildCuratedTemplate`. Keep the real data outside Git and public assets. The migration contains schema and permissions only.

**Admin portal → Plan requests** shows new requests and payment reports. Signed-in users see in-app updates while the site is visible, checked every 30 seconds and on return. No email service is required. Each verified student can have one current request per paid plan. Access to either plan is independent of the other. Submitting again after a decline or revocation replaces that request with a new ID.

Open **Plan QR codes** to preview and download the four preset amounts. The payment function returns the recipient and the price stored on an approved order. The browser generates its QR locally. The UPI payload contains the recipient, name, amount and INR currency. Students never receive the original Paytm image, which is preserved separately as an admin backup. [QR tests](tests/payment_qr.sql) check order ownership, approval, price, and access to the backup.

1. Choose **Approve** to preview the student’s QR and the order price, then **Send payment details**. The timetable remains locked.
2. Check your payment record for the exact amount and a unique transaction before confirming. UPI apps may let the payer edit the prefilled amount. The student can report a transaction reference. GateGrid never processes the payment.
3. Choose **Verify payment**. For ₹999 or ₹1,599 add your book recommendations. For ₹1,599 also supply your notes. Enter text or a restricted HTTPS link on a separate line. Set access permissions at the document host and remove that access separately on revocation.
4. Confirm receipt to grant the package. Use **Revoke** to end access or **Decline** to close an unpaid request.

The [annual request tests](tests/plan_requests.sql) and [revision tests](tests/paid_revision.sql) verify package pricing, payment checks, independent purchases and revocation with temporary accounts. **Test as student** simulates a request without sending it.

The server checks live session ownership and the private approval list before returning the schedule. The app rechecks an open paid session when it becomes visible, once per minute while visible, and before saving or exporting the paid plan. Revocation cannot recall copies already received. Deletion requests immediately block access and permanent deletion removes the grant. [Access tests](tests/curated.sql) roll back their temporary accounts.

Review your hosting provider’s terms before operating a commercial service. Vercel Hobby is for personal, non-commercial use.

## Enable Google sign-in

GateGrid checks the Supabase project's public Auth settings when a student opens the sign-in or registration form. If Google is disabled or the check fails, the form explains why the button is unavailable and keeps email sign-in accessible. Reopen the form after enabling the provider. No new build is needed.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), set up the consent screen for GateGrid. Choose an external audience for public student access. Use only the basic identity scopes `openid`, `https://www.googleapis.com/auth/userinfo.email` and `https://www.googleapis.com/auth/userinfo.profile`. Add test users while testing, then publish the app for public access.
2. Create a [Web application OAuth client](https://console.cloud.google.com/auth/clients/create). For GateGrid production, set **Authorized JavaScript origins** to `https://gategrid.vercel.app` and **Authorized redirect URIs** to `https://whkekeieqacfiudkovrv.supabase.co/auth/v1/callback`. For another project, use its own origin and the callback URL shown by Supabase.
3. In [Supabase → Google](https://supabase.com/dashboard/project/whkekeieqacfiudkovrv/auth/providers?provider=Google), enter the client ID and secret, enable Google and save. Keep the secret in Supabase. GateGrid never needs it in Vercel, source files or client-side code.
4. In [Supabase URL Configuration](https://supabase.com/dashboard/project/whkekeieqacfiudkovrv/auth/url-configuration), set **Site URL** to `https://gategrid.vercel.app` and allow `https://gategrid.vercel.app/` under **Redirect URLs**. Google sends the student to Supabase, which returns them to GateGrid to complete sign-in.
5. Choose a plan and click **Continue with Google**. Check that the same plan opens after sign-in and previously saved work loads. Sign out, repeat and cancel at Google. Verify email sign-in remains available.

See [Supabase's Google provider guide](https://supabase.com/docs/guides/auth/social-login/auth-google) for the latest console instructions.

## Web Push reminders

The production project already has this setup. For another Supabase project, enable Vault, pg_cron and pg_net, then follow these steps.

1. Replace the worker URL in [Web Push](migrations/20261230182529_gategrid_web_push.sql) with your own project's HTTPS function URL. Apply that migration followed by the [singleton update fix](migrations/20261230183845_gategrid_push_singleton_updates.sql).
2. Set the VAPID contact in [gategrid-push](functions/gategrid-push/index.ts) and deploy the function with `supabase functions deploy gategrid-push --no-verify-jwt`. The database authenticates each invocation with an expiring single-use ticket. The function uses the standard Supabase server environment and the pinned Web Push library. Keep the service role and signing key on the server.
3. Once, as the database owner, run `select gategrid_private.push_tick(true)` to initialize the public key and store the private key in Vault. Confirm a 200 response in the function logs. Check that the `gategrid-push-reminders` job succeeds in Cron. It runs each minute and contacts the function only when messages are due.
4. Run [push.sql](tests/push.sql) in a single SQL session for a rollback-only check. Test the UI with a consenting account on HTTPS. Check that **Send test** delivers a notification, **Turn off** removes the subscription and sign-out clears the session.

Reminder preferences and subscription endpoints are private to each authenticated session, up to five per student. The timetable is reduced to local dates, clock minutes, event types and task identifiers. Delivery ignores checked work and rest days. Alerts carry only an event type. Browser push infrastructure and Supabase quotas apply.

## Test before inviting students

- Run `npm ci`. For local testing copy [the example settings](../.env.example) to `.env.local`, set the two public values and run `npm run dev`. Use a development project for test accounts.
- Signed out, open **Study plans** and compare the five options. Check that **My timetable** and direct plan setup links require sign-in. Bookmark a subject, then choose **Sign in → Create a free account**. Open the confirmation email in the same browser and on the same device. The sign-in flow uses PKCE.
- Choose **Copy to my account** and check your bookmark. Create a timetable, tick a task and a syllabus topic, then wait for the saved message. Reload and check again. Download the calendar. On signing out, verify that the timetable is inaccessible and guest study progress is unchanged.
- Sign in on a second device to verify the saved changes. With a different test account choose **Start fresh** and check that the first account’s data is absent. Try **Forgot password?** and open the link in the requesting browser.
- If two sessions edit the same revision, GateGrid blocks the stale write. Review unsaved work before reloading. Network failures can be retried while the tab stays open.

`npm test` exercises the account and storage logic with a simulated client. It does not create accounts, contact the database or send email.
