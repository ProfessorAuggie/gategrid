# GateGrid — GATE CSE Preparation Platform

**Your preparation. Connected.**

Build a personalized GATE CSE timetable and track study sessions across ten CS sections and General Aptitude. The site groups the syllabus into 156 checklist items with 57 revision notes and self-checks, 33 original quiz questions and links to six past papers and answer keys. Progress, quiz scores and saved subjects are local to the current browser and site origin.

## Sources

- [IIT Madras GATE 2027 CS syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/CS_GATE2027_Syllabus.pdf)
- [General Aptitude syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/GA_GATE2027_Syllabus.pdf)
- [Official past paper archive](https://gate2027.iitm.ac.in/download)

GateGrid is independent. Topic groupings, counts, notes, checks and quizzes are editorial. The linked PDFs are authoritative.

## Run and deploy

The browser app uses plain JavaScript and has no runtime dependencies. Use Node.js 22 or 24 and run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run `npm run dev` for a local source preview at http://localhost:3000 or `python3 -m http.server 3000 --directory dist` to check the production build.

Vercel uses the repository root, the **Other** preset and the build and output settings in vercel.json. For absolute social image URLs, the build uses SITE_URL (a full origin such as https://example.org), then VERCEL_PROJECT_PRODUCTION_URL or VERCEL_URL. Without a deployment hostname the image stays relative.

Keep the existing site origin for returning students. On first load, storage.js copies prior progress, themes, layout preferences, active timetables and archived plans to the new namespace. Existing new values take precedence. Scratch work retains the same keys. Browser storage cannot migrate automatically between domains.

## Updating the syllabus

The exam.js configuration identifies the verified syllabus year, organizing institute and individual official URLs. Before selecting another edition, compare both official syllabi, update the learning content and plan any index migrations. Add the verified record, change syllabusYear and update the source list above. An unknown edition displays an unavailable notice. A student's calendar date never selects an authority. Keep the separately labelled past-paper archive and its original session and year mappings when adding new papers.

## Editing

Each row of syllabus.js maps to one revision note in data.js and one exercise in recall.js. Keep indices stable when editing or migrate local progress. Earlier versions tracked entire groups. Opening this version credits every item in a previously completed group.

The interface uses a locally hosted copy of DM Sans (see `assets/DM-Sans-LICENSE.txt`) and remembers the selected light or dark theme and grid or list layout in local storage.

## Guided study

The study path under Resources branches into programming and data, computer systems, and theory and languages. General Aptitude can be studied throughout. This is a suggested order, not an official prerequisite graph. The Syllabus tab keeps the official section ordering.

Each of the 57 study groups has one worked example in lessons.js. Each entry is a prompt followed by three pairs of display text and explanation, separated by pipes. The navigator in learn.js uses the same indices as syllabus.js. A lesson URL such as #lesson-3-4 opens trees and heaps directly.

The last lesson, walkthrough steps and scratch work are saved in this browser. Only explicit checklist changes count toward syllabus completion. Worked examples illustrate selected concepts from each group and do not cover every checklist item individually.

## Personal preparation calendar

The home page (`#plans`) offers five choices. Use **Find my plan** to match a target date, preparation stage and daily study time to a plan. The finder carries those settings into the timetable preview. Its date shortcuts are relative to today. Students should enter their actual exam date once they know it. Select **Compare plans** to see the recommended pace for each one.

| Plan | Typical daily time | Focus |
| --- | --- | --- |
| 1 month | 8–9 hours | Revision, timed papers and mistake analysis |
| 3 months | 7 hours | Core concepts, previous papers and weekly tests |
| 6 months | 5 hours | Fundamentals, practice and two rounds of revision |
| 1 year | 3–4 hours | Full syllabus and three rounds of revision |
| 1 year, curated | 4 hours | Vaibhav Kushwaha’s topic order and nine rounds of revision and tests, followed by a GateGrid practice phase |

Students can pick a start date and optional earlier deadline, or count back from an exam date. Set study days, hours and local start time. The preview includes the date range, workload, mocks and subject phases. Browse individual days using the arrows above the time blocks. Choose **Create timetable** to save, then use **My timetable** (`#calendar`) to select dates, check off tasks, open lessons and download an ICS file.

Use the play button beside a task to open a focus timer for that session, or use the stopwatch in the header to study independently. Choose a duration and press **Start focus**. The countdown continues when the dialog closes and survives a refresh in the same tab using session storage. Task completion stays manual.

The pause control on the home illustration turns off motion for the site and saves that preference in this browser. The operating system's reduced-motion setting automatically disables animations.

The planner uses calendar months and honors rest days, including near the exam. With fewer available days it combines adjacent assignments and consolidates repeated daily practice. Study times exclude breaks. A full mock takes three hours. With less than four hours available, the planner schedules a shorter timed paper to allow for review. The last available day is for short notes, checking documents and getting rest. A condensed timetable is a suggested pace, not an assurance of syllabus mastery.

### Maintaining the five templates

- Edit the four standard templates in `schedules.js`. A row contains a day count, focus, assessment and subject/lesson references. The source lengths are 31, 92, 184 and 365 days. The scheduler fits them to each student's calendar.
- The curated plan in `timetable.js` uses `courses`, `blocks` and `rounds`. In each course, a study row contains the start and end dates (MMDD on the non-leap reference calendar), topic, total minutes and lesson index. A single date means a review.
- `studySequence` in `planner.js` appends the last 37 days of the annual template. The UI labels those tasks as the GateGrid extension. Study lengths in the templates act as weights for allocating the student's daily time.
- Existing calendars keep their original dates and task IDs until edited. New plans store the schedule settings and checked tasks locally for each plan. Edits keep matching checkboxes. The ICS download contains one timed event for each active date with the individual study times in the description. The older calendars export all-day events.

Run `npm test` to check the templates, date boundaries, time limits, legacy storage, syllabus graphs and calendar exports.

## Subject flowcharts

Choose any subject on the study path to explore its topic graph. Each chart uses a stable route such as `#flow-3` for Programming and Data Structures. The same chart is available from its syllabus dialog and lesson breadcrumb. Start learning and Resume lesson still go directly to the relevant lesson.

Hover, focus or long-press a topic to highlight earlier concepts. Tap or click to open its practice drawer. Drag or use arrow keys to move, pinch or use + and − to zoom, and press 0 to fit. Topic checks share the lesson and syllabus progress keys. Random practice chooses from unfinished topics first and uses the associated lesson exercise.

The connections are suggested study sequences. When changing the syllabus, update the subject rows in flow.js and run `npm test` to check topic coverage, node spacing and dependency order.
