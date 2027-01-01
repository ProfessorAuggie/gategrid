# GateGrid

[Open GateGrid](https://gategrid.vercel.app/) to build a personal GATE CSE timetable, work through guided lessons and track daily progress.

Guests can switch between the three free plans on the homepage. Tap a day, adjust the start time and hours, expand a task to see its sessions, or tap the break total to see the ten-minute breaks. Choose **Download week** to save the free sample as an ICS calendar without signing in. The sample week leaves saved work untouched. Signed-in students can use **Continue studying** to open their next unfinished day. On small screens the timetable opens one week at a time. Choose **Month** for the full calendar and study phases.

[Progress](https://gategrid.vercel.app/#progress) shows checked topics, subjects completed, the latest score for each quiz, and tasks completed in the active timetable. Switch between **Topics** and **Quizzes** and select a bar to update a checklist or retry a quiz. The timetable chart compares finished and planned tasks by scheduled date. Tap or drag across the chart to inspect a day. The full view groups long plans into weeks. Without a timetable, select a segment of the subject status chart to filter the list. Guests keep their study progress in the current browser. Signed-in students can sync it across devices.

Students can preview future days. Checkboxes unlock at midnight on the scheduled date in the device’s time zone. A syllabus lesson linked to multiple days unlocks on its first date. **Timetable** and **Progress** show yesterday’s unfinished tasks and any older work. Choose **Review** to open a day and check off the remaining tasks.

**Find my plan** recommends a schedule based on the student's target date, preparation stage and available hours. Students can preview individual study days, start a focus timer, check off tasks and export their timetable as an ICS calendar.

Signed-in students can set up their profile in five steps or return later through **Account → Edit profile**. The planner can skip weekly days off and a date range for exams or work. It gives weak subjects a larger share of flexible study time without extending the day. When only a future target year is available, 1 February is a planning estimate. Review the date before saving. Changes to a profile leave existing timetables intact.

| Plan | Suggested daily time | Focus |
| --- | --- | --- |
| 1 month, revision (paid) | 8–9 hours | Revision, timed papers and error analysis |
| 3 months | 7 hours | Core concepts, past papers and weekly tests |
| 6 months | 5 hours | Fundamentals, practice and two revision rounds |
| 1 year | 3–4 hours | Full syllabus and three revision rounds |
| 1 year, curated (paid) | 4 hours | Vaibhav Kushwaha’s topic order and nine revision and test rounds, followed by final practice |

The three-month, six-month and standard one-year plans are free. [Request the one-month revision timetable](https://gategrid.vercel.app/#setup/revision) for a one-time ₹299 payment. Each paid plan has a separate request and approval. [Request a curated plan](https://gategrid.vercel.app/#setup/original) for ₹599 (timetable), ₹999 (timetable and book recommendations) or ₹1,599 (timetable, book recommendations and notes). Students can track each request under **Account**. GateGrid shows notifications in the portal. Email is optional for urgent support.

In [Admin → Plan requests](https://gategrid.vercel.app/#admin/requests), expand **Plan QR codes** to preview or download a UPI QR for each amount. Choose **Approve** on a request, check the recipient and price, then select **Send payment details**.

After approval, students can scan the QR or save its PNG and import it into a UPI app. GateGrid includes the plan price in the QR. Check the amount and recipient before paying. Some apps let the payer change the amount. After paying, choose **I’ve paid**, review the optional reference and choose **Send for verification**. The [request page](https://gategrid.vercel.app/#plan-request) shows the current status.

The admin checks each report. Verify the payment independently, then choose **Verify payment**, add the included materials and confirm receipt to unlock the package. Existing calendar exports cannot be recalled.

Choose **By weekday** in the plan finder, profile or timetable editor to set exact local start and end times. Use **+** for a second session and turn a day off by selecting its name. Timings repeat Monday to Sunday. In the timetable editor, choose **Change one week** and pick a date to change that week only. Turn off every day in a custom week for a week off. **Reset week** restores the usual schedule. Date-range breaks take priority. For overnight study, end at midnight and add a second session the next day.

Daily hours include ten-minute breaks between focus blocks. The planner keeps full mocks uninterrupted, leaves the final checklist light and counts each task once even across several blocks. Calendar exports create an event for each separate session with breaks in the notes. Time between sessions stays free.

## Study activity and streaks

[Progress](https://gategrid.vercel.app/#progress) shows the current streak, personal best and number of active days. Select a square on the heatmap for the day's task, topic, quiz and review totals. Use the arrows to browse days or weeks and **Today** to return. The installed app’s Home screen links directly to this chart.

A day counts when a student checks off a task or topic, finishes a quiz or topic drill, answers a past question or completes a scheduled review. Retaking a quiz on the same day counts once per subject. Undoing a check that day removes it. Catching up counts on the local completion date. Planned breaks and days off preserve the streak without increasing it unless the student studies. Missing an available day resets the streak at local midnight. With no timetable, every day is available.

Activity starts with the first tracked completion. Older checkmarks and scores have no timestamps. Daily totals and recent check identifiers use the existing guest storage or signed-in progress record. Changing the timetable preserves past rest days.

## Spaced revision

Open [Spaced revision](https://gategrid.vercel.app/#reviews) from **Progress**, **Resources**, the installed app’s Home screen or the timetable. Checking off a syllabus topic schedules five short reviews, aiming for days 1, 3, 7, 15 and 30 after completion. Choose past topics to start tracking older checkmarks from today. Unchecking a topic removes its review schedule.

Each round moves to the next available study day, respecting weekly changes, days off, breaks and the timetable end date. Without a timetable every day is available. A missed round stays due. Each topic allows one review per day, so later dates adjust after a late review. Dates outside the timetable show **TBD** until more study days are available. These are short checks to fit into existing study blocks. They add no timed events, calendar exports or push alerts.

Select **Start review**, recall the topic, then check the lesson recap and mark it reviewed. Open **Reviewed** to undo a review on the same local day. Guests save review history in the current browser. Signed-in students sync it with their private progress.

## Actual study time

Start the focus timer from the header, an individual timetable block or **Progress → Study time**. Use **Pause** for interruptions and **Take a 10-minute break** to pause a session. Return to study and press **Resume** when you're ready. Resetting or switching tasks preserves elapsed focus time. Running the timer alone does not change checklist completion or streaks.

Select a day in the weekly chart to compare tracked time with the current timetable. Planned minutes exclude breaks and gaps between windows. The chart uses the entire Monday-to-Sunday plan and includes independent focus sessions in the actual total. It splits work at local midnight. Editing the timetable changes the targets while recorded time stays on the day you studied.

A timer keeps running in the background up to its deadline. Keep the tab open until you stop the timer for a full record. The active countdown survives a reload in the same tab. GateGrid saves daily totals and the last counted instant every five minutes during study, on timer changes, on completion and when the tab goes into the background. Guest totals stay in this browser. Signed-in totals use the existing private progress record. The live countdown stays on the device.

## Weekly performance report

Open [Progress → Weekly report](https://gategrid.vercel.app/#weekly) or select a week’s total below the study time chart. Use the arrows to change weeks. Select a day on the running total chart to see its individual time, tasks, topics, reviews and quizzes. Focus time includes the current session. Comparisons use the same weekdays of the preceding week when it has recorded time.

Finished tasks count on the local day they were completed, including catch-up work. Pending tasks are unfinished assignments from earlier days of the selected week. Open a date to go directly to its timetable. Today’s remaining tasks and future assignments appear separately. Planned time and task status follow the current accessible timetable, including any edits.

The report uses the latest dated quiz result for each subject in that week. Retrying a subject replaces its score for today and preserves results from previous days. Older activity without dated scores contributes to quiz counts only. Suggestions for the following week use the selected week’s results and remaining tasks. Guest scores stay in this browser and account scores sync as part of private progress.

## Reschedule missed tasks

Open **Reschedule** beside pending work on Home, My timetable or Progress. Review the proposed dates and durations, expand each day to see its sessions and breaks, then select **Apply changes** or **Cancel**. To finish a missed task manually, select the pending count instead.

The planner fits unfinished tasks from earlier days inside the current plan. It keeps the last checklist, full mocks, completed tasks and rest days protected. Today is available only before the first study window. Occupied days may share time with catch-up tasks, with each task retaining at least half its original duration. Tasks that cannot fit stay pending. Older plans without exact hours require a visit to Edit plan first.

Accepted changes sync to the account, update progress and refresh enabled reminders. Download a fresh calendar if you previously exported one. Saving a different schedule recalculates dates. The preview preserves existing catch-up days when the study windows, dates and focus areas are unchanged.

## Daily dashboard

Open [Home](https://gategrid.vercel.app/#home) in the installed app or choose **Resources → Daily dashboard** on the website. The ring shows time recorded by the focus timer today, including a running session. The goal comes from today’s study blocks on your active timetable. It excludes breaks and gaps, follows changes for specific weeks and leaves days off free. Checking a task does not add time. The ring stops at 100% while total time keeps increasing.

Without an accessible timetable, choose **Edit goals** and enter a daily target in minutes or pick a preset. Clear the minutes to remove the personal goal. A timetable takes precedence while active. At local midnight, the dashboard switches to the new day.

The countdown uses an exact profile date or a date from a timetable planned around an exam. A target year alone leaves the countdown unset. A 1 February date from the timetable is labelled as an estimate. Check the date against your admit card. Use **Edit goals** to override the countdown or return to the suggested date without changing your profile or rescheduling tasks.

Guests save these settings in this browser. Signed-in students sync them with private study progress. Admin student tests keep their own settings in the test tab.

## Previous-year practice

Open [Past papers](https://gategrid.vercel.app/#papers) from Practice or Resources. Search 390 questions from the six 2024–2026 GATE CSE papers. Filter by year, paper code, subject, topic and result. CS1 and CS2 identify the files in the archive. The organizer’s session numbers can differ.

**Open official PDF** links to the original question page. If your PDF viewer ignores the page link, use the page and question number shown. Alternatively, download the paper from **Papers & keys**, then choose **Open saved PDF** on a question. GateGrid checks that it matches the official file and displays it locally using PDF.js. The reader requires a connection to load its modules. Leaving the paper, mock and notebook tools or reloading the tab closes the file.

Check a single choice, an exact selection of options or a number in the official inclusive range. The result links to the corresponding key and lesson. Accuracy uses your latest answer per attempted question. A retry replaces that result. Each question counts toward the activity streak once per local day, separately from the short quizzes. Guests save answers in this browser. Signed-in students use the existing private progress record.

## Timed mock exams

Open [Mock exams](https://gategrid.vercel.app/#mocks) from Practice, Resources, Progress or a timetable mock. Choose one of six GATE CSE papers and open the official PDF in a separate tab or load a downloaded copy on your device before starting. The question numbers match the paper. Reopen the file after reloading the browser.

The exam has 65 questions, 100 marks and a continuous 180-minute timer. Every selection saves automatically. Use the question palette to jump between sections, flag questions or clear an answer. Submission grades all saved answers, including flagged ones. The timer keeps running away from the exam. If the app is closed at the deadline, GateGrid grades the saved attempt on the next visit.

[Official marking rules](https://gate2027.iitm.ac.in/question_paper_pattern) give full marks for correct responses. A wrong MCQ loses one third of its marks. MSQs require the exact set. Numerical answers use the key’s inclusive interval. Wrong MSQs, wrong numerical answers and blanks score zero. GateGrid calculates in integer thirds and rounds the displayed marks to two decimal places.

One attempt can run at a time. Review the last 12 submissions including flags, section scores, deductions and answer keys. A retake starts blank. Mock answers count toward daily question activity and stay separate from untimed scores. Guests save in this browser. Signed-in students sync with the same private progress record. The timer uses the device clock and is designed for self-study.

## Exam readiness

Open [Exam readiness](https://gategrid.vercel.app/#readiness) from Progress, Mock exams or an individual result. Switch between score, accuracy and pace, then select a point or use the arrow keys to inspect a submission. Review missed answers or start the suggested topic drill. The chart includes short attempts and retakes. An active mock appears only after submission.

The three-paper comparison takes the latest submission with at least 33 answers on each of the three most recent qualifying papers. The threshold is a practice guideline. The report shows how many papers qualify toward a comparison and makes no rank prediction. Each score has equal weight. Score change compares the first and last papers in the sample. Accuracy divides all correct answers by all questions answered. Pace divides total elapsed time by the same answer count, including time away and review time. Missing measurements appear as dashes.

New mocks save answer counts at 60 and 120 minutes when the exam lasts that long. Clearing answers can reduce the count. Older attempts retain their overall pace without estimated hourly counts. The report uses the existing progress record and stores no separate score history.

## Mistake notebook

Open [Mistake notebook](https://gategrid.vercel.app/#mistakes) from Practice, Resources or Progress. Missed quiz, topic drill and past-paper questions appear as soon as you answer. Mocks contribute only after submission. Skipped questions stay out. Filter by subject or source, then choose **Retry** to answer from memory or **Explanation** to review your answer. The six papers have independent GateGrid study notes alongside links to the official keys.

A correct answer moves a question to **Corrected**. Another miss returns it to **To retry** with its latest wrong answer and your saved takeaway. A question missed in both a mock and untimed practice has a single entry. Retrying inside the notebook preserves the original results, streak and activity totals.

Guests keep the notebook in this browser. Signed-in students sync it with their study progress. On first use GateGrid imports available incorrect past-paper answers and saved mock history. Older quizzes saved only a total, so individual mistakes are available from new quiz attempts.

## Topic analysis

Open [Topic analysis](https://gategrid.vercel.app/#topics) from Progress or Practice. Choose a subject or source and expand a topic for attempts, correct answers and next steps. The report covers 57 lesson groups across 11 subjects. Each has a three-question drill with feedback. A completed drill counts once per topic per day toward the activity streak. It leaves your subject quiz score and weekly quiz accuracy unchanged.

Each checked answer in a quiz, drill or untimed paper counts as an attempt. For submitted mocks, only answered questions count. The report divides correct answers by total attempts. Skips, unfinished mock exams and notebook retries stay out. A question repeated across sources counts once toward the minimum of three different questions for a rating. Below 60% is **Needs practice**, 60–79% is **Building** and 80% or higher is **On track**. These ratings use rounded percentages and are guides for choosing practice. The list starts with the lowest accuracy among topics that have enough evidence.

GateGrid keeps a pair of counters per attempted question and source in guest storage or your account’s existing study progress. When first opened, GateGrid includes the last saved answer per untimed past-paper question and answers in saved mock results. Older subject quizzes stored only totals. Later attempts continue contributing even as older mock results leave the 12-exam history.

## Install and study offline

Open [GateGrid](https://gategrid.vercel.app/) over HTTPS and choose **Download app** on the home page or under Resources. Follow the browser prompt. On iPhone and iPad, use Safari → Share → Add to Home Screen. The installed app opens on Home. It shows the current or next study block, pending tasks and today’s checklist. Without a timetable it suggests the next lesson. Use the bottom tabs on a phone and the Plans shortcut to change the schedule. On supported systems, long-press the app icon for timetable, focus, quiz and progress shortcuts.

Open the installed app once online so the public lessons and quizzes can finish caching. Offline work uses guest storage in that browser. Accounts, cloud progress, private timetables, payments and push delivery require a connection.

Sign in and open **Study reminders** to opt in on this device. Choose a daily time (initially 7 AM in the device time zone), study starts, ten-minute breaks and resumes, or focus timer completions. Select **Enable reminders**, allow notifications and use **Send test**. On iOS and iPadOS 16.4 or newer, launch from the Home Screen first. Save settings again after changing time zones. Turn alerts off from the same panel.

The scheduler checks once a minute. Delivery can be delayed by browser or OS restrictions. A saved timetable limits daily alerts to study days with unfinished tasks. Without one, daily reminders still work. See [Web Push setup](supabase/README.md#web-push-reminders).

## Run locally

Use Node.js 22.12+ or 24. Guest mode lets students explore plans and study materials. Students sign in with email and password or [Google when enabled](supabase/README.md#enable-google-sign-in) to create, edit and download full timetables. [Set up student accounts](supabase/README.md) with Supabase Auth, PostgreSQL and Vercel.

```sh
npm ci
npm run dev
```

Visit [localhost:3000](http://localhost:3000). The development server reads the site from `src/` and loads the three public timetable templates from Supabase once at startup. A network connection is needed for development and builds. The default tests use offline examples.

## Review a release

[Admin portal](https://gategrid.vercel.app/#admin) is available under **Account → Admin portal** for [authorized accounts](supabase/README.md#admin-access). **Users** shows accounts, sign-in activity and saved study data. Search by name or email and select an account to see its profile, timetable and subject progress. Study reports are read-only. [Deleted accounts](https://gategrid.vercel.app/#admin/deleted) lists students who requested deletion. Access closes immediately and automatic erasure follows after 30 days. For an early request, verify the sender's account email and choose **Delete now**. Type the email to confirm. Active accounts cannot be deleted from this panel.

**Insights** shows sign-in and progress activity, active plans, common weak subjects, preparation levels, target years, colleges and states. Coverage and mock trends use self-reported updates. Open an account under **Users** to review its profile answers and progress history.

**Release checks** links to the deployed commit and has a checklist for this build. Choose **Test as student** to open the same site with a fresh, separate student profile in another tab. Select **Account → Try student onboarding** to test the profile and recommendations. The test uses tab storage for study work, profile answers and settings. Reload to check persistence. Reset or exit to clear the test. Use the normal site with your own account to check database sync.

## Where to edit

| Path | Purpose |
| --- | --- |
| [src/index.html](src/index.html) | Page structure, metadata and browser script order |
| [src/js/app.js](src/js/app.js) | Navigation, shared progress and dialogs |
| [src/js/account.js](src/js/account.js) | Sign-in, email confirmation, recovery and account controls |
| [src/js/profile.js](src/js/profile.js) | Profile setup, editing and confirmed account deletion |
| [src/js/onboarding.js](src/js/onboarding.js) | Student questions, validation and suggested plan dialog |
| [src/js/planner/personalize.js](src/js/planner/personalize.js) | Timetable defaults and recommendations from student answers |
| [src/js/google.js](src/js/google.js) | Google availability, Supabase OAuth and return to the selected study plan |
| [src/js/admin.js](src/js/admin.js) | Admin access check, directory, progress reports and release checks |
| [src/js/insights.js](src/js/insights.js) | Admin charts, progress history and profile answers |
| [src/js/preview.js](src/js/preview.js) | Isolated student test profile and reset controls |
| [src/js/progress.js](src/js/progress.js) | Guest storage, account snapshots, validation and save retries |
| [supabase/](supabase/) | Setup and database migration with row-level security |
| [src/js/content/](src/js/content/) | Plan descriptions, syllabus, lessons, quizzes and official references |
| [src/js/planner/](src/js/planner/) | Plan matching, scheduling, calendar export and focus timer |
| [src/js/study/](src/js/study/) | Subject library, guided lessons and interactive flowcharts |
| [src/styles/](src/styles/) | Shared styles and feature stylesheets |
| [src/assets/](src/assets/) | Illustrations, icons and locally hosted [DM Sans](src/assets/fonts/DM-Sans-LICENSE.txt) |
| [scripts/](scripts/) | Local server and production build |
| [tests/](tests/) | Node tests for the site, content, calendars and saved data |

### Update a plan

- Revision and curated schedules live in [private Supabase tables](supabase/README.md#paid-plans). The client loads the schedule into memory for an approved session. Tests use a fictional course. Keep the paid content out of the public repository, build inputs and test data.
- Edit [schedules.js](src/js/content/schedules.js) for names and recommended hours. Update [free timetable templates in Supabase](supabase/README.md#free-timetable-templates) and redeploy. Vercel includes a read-only copy in the generated site. Keep exports and backup files outside Git.
- Each signed-in student's timetable settings and checked task IDs live in their own Supabase progress record. The planner uses these settings and the templates to rebuild their calendar. Student records never enter the build.
- [templates.js](src/js/planner/templates.js) turns the source rows into tasks. [schedule.js](src/js/planner/schedule.js) adds 37 days of final practice to the curated plan and fits the timetable to the selected dates, weekdays and hours. It keeps the final checklist separate. Shorter timed papers replace full mocks when daily time is under four hours.

### Update study content

[Subjects](src/js/content/subjects.js), [syllabus items](src/js/content/syllabus.js), [worked examples](src/js/content/lessons.js), [self-checks](src/js/content/recall.js) and [flowcharts](src/js/content/graphs.js) share subject and lesson indices. Keep these indices and task IDs stable or migrate existing progress. Update [exam.js](src/js/content/exam.js) when the official syllabus changes.

Guests can compare all five plan descriptions and use the plan finder. Guest study progress stays in the browser. Old browser timetables are available for optional import when first opening an account. Full timetable downloads use the latest saved revision from the signed-in student’s private database row. Signed-in students sync timetables, task completion, lesson position, topic checklists, bookmarks, quiz scores and focus time totals. Scratch work, display settings and the active countdown stay on the device. [storage.js](src/js/storage.js) migrates earlier guest profiles.

## Check and deploy

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

The build replaces the generated `dist/` directory with the contents of `src/`. Edit the source files and keep `dist/` out of Git. Vercel runs the test suite against the generated catalog after building and publishes `dist/` using [vercel.json](vercel.json). For absolute social image URLs, set `SITE_URL` to the site origin or use Vercel’s automatic deployment hostname.

## Official references

The [practice index](src/js/content/papers.js) contains GateGrid’s own topic labels, page references, file checksums and answer data. Question text, diagrams and the official PDFs stay outside the repository. To audit the index, download the six original papers and keys linked in [exam.js](src/js/content/exam.js) to a separate folder. Name each pair by year and paper number, for example `2026-1q.pdf` and `2026-1k.pdf`. With Poppler’s `pdftotext` installed, run `GATEGRID_PAPERS_DIR=/path/to/folder node --test tests/papers.test.cjs`.

GateGrid is an independent study aid. The official syllabus and papers take precedence over its study suggestions.

- [GATE 2027 Computer Science syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/CS_GATE2027_Syllabus.pdf)
- [General Aptitude syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/GA_GATE2027_Syllabus.pdf)
- [Past papers and answer keys](https://gate2027.iitm.ac.in/download)
