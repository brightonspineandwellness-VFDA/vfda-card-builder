# VFDA Card Builder

Doctors sign in, open one card builder at a time, answer its interview (or upload their existing SOP),
review the Trello card it writes, and push it straight to their clinic's Trello board.
VFDA admins add and delete clinics and doctors, lock and unlock builders per clinic (or let them
auto-unlock one by one), and edit every builder's prompt and knowledge files without a redeploy.

Same stack as vfda-va-quiz: Next.js 16, React 19, Tailwind 4, Supabase (magic-link login), Claude API, Vercel.

## Set up (about 20 minutes)

1. **Supabase**: create a new project. In SQL Editor, paste and run `supabase/schema.sql`, then `supabase/seed.sql`.
   In Authentication > URL Configuration, set Site URL to your app's address and add
   `https://YOUR-APP.vercel.app/auth/callback` (and `http://localhost:3000/auth/callback`) to Redirect URLs.
2. **Vercel**: Add New > Project > import `vfda-card-builder`. Add the variables from `.env.example`. Deploy.
3. **Make yourself admin**: open the app, sign in with your email (magic link), then in Supabase SQL Editor run
   `update public.profiles set role = 'vfda_admin' where lower(email) = lower('you@example.com');`
   Sign in again: you land on the admin page.
4. **Trello**: make sure the Trello account behind `TRELLO_TOKEN` is a member of each clinic's board.
   Paste the board link when you add the clinic.
5. **Add a clinic** with its doctor: the doctor gets a sign-in link by email.

## How it works

- `/doctor`: the clinic's cards in unlock order, each with its status.
- `/doctor/b/[slug]`: welcome message, then the interview one question at a time; upload a doc (.docx, .pdf, .txt).
  Every doctor message first goes through a scope check: questions about another card are sent to that card's builder,
  anything unrelated gets a fixed answer, and neither reaches the interview.
- `/doctor/b/[slug]/card`: Claude writes the card; the doctor edits it and pushes it. Pushing again updates the same card.
  In Auto mode the push unlocks the next builder.
- `/admin`: clinics. `/admin/clinics/[id]`: unlock mode, lock/unlock per builder, doctors, transcripts, delete.
- `/admin/builders`: order (= auto-unlock order), live/hidden, add a builder. `/admin/builders/[id]`: welcome, scope,
  sections, system prompt, import a .docx from the Claude Project, knowledge files, version history and rollback.

Builder prompts and knowledge files are only ever read on the server; doctors' browsers never receive them.
Uploaded documents are kept as text only; ask doctors not to include patient details.

## Bonus planners: Social Media and Marketing

Run `supabase/add-planners.sql` once in the SQL Editor **before deploying this version** (it adds `builders.kind`,
which the app now reads). It adds four monthly planners: **VFDA Flux** (social media), **VFDA Kova** (internal marketing),
**VFDA Beacon** (Google Business Profile) and **VFDA Axel** (referral partner outreach).

- Doctors see them under **Social Media and Marketing**, locked until you click **Unlocked** for that clinic on its admin page.
- Each run is one monthly plan ("Start a new plan"; "View my saved plans").
- Free-flowing chat (no sections, no scope check), using the builder's prompt, the clinic's finished core cards and the
  Mandatory Standards. "Build my plan PDF" compiles what was approved in the chat into a branded PDF with a weekly VA
  checklist. No Trello push, no completeness check. Edit their prompts under Builders like any other.

## Mission 02: the safehouse (debriefs and proof)

Run `supabase/add-safehouse.sql` once in the SQL Editor **before deploying this version**. It adds builder kind `safehouse`,
the `step_proofs` table, a private storage bucket `safehouse-proofs` for proof screenshots, and the 9 safehouse debriefs
(prompts in `references/safehouse/*.md`; edit them later under Builders like any other).

- Mission 02 opens when Mission 01 is complete, **one step at a time**: each step opens when the step before it is verified.
- Most steps: a short debrief chat (5–10 minutes) → **Build my setup PDF** → the doctor follows it → **Submit proof**
  (answers + screenshots, `src/lib/proofs.ts`). An automatic check sends back proof that's clearly wrong or shows patient
  info or a password (those screenshots are deleted). Everything else waits for VFDA.
- VFDA verifies or sends back each proof on the clinic page (**Mission 02 proofs**, Slack ping on every submission).
  Verifying ticks the step, which opens the next one.
- Remote access (A-3) is installed live: after the session, VFDA clicks **Live install done: verify** on the clinic page.
- Clean transmission, End-of-day debrief and Rules of engagement have no debrief: the doctor reads the card and ticks it.
- Before going live, fill in the placeholders in the debrief prompts (VFDA's Slack invite email, booking links, the
  verification phone number, Trello card and video links). See `references/safehouse/`.

## Quiz reports (Field training)

The dashboard's Field training card shows each VA's quiz results from the VFDA VA Quiz app: best score per
quiz, a RETAKEN mark, and the quiz app's doctor report PDF. The quiz app finds the office by the clinic's
doctor emails. Set `QUIZ_APP_API_KEY` here to the same value as `CARD_BUILDER_API_KEY` in the quiz app's
Vercel project (optional `QUIZ_APP_URL`, default https://vfda-va-quiz.vercel.app). Without it, the card
just shows the ticks.

## VFDA references (interview method and standards)

`references/VFDA-Master-Interviewer-V2.1.md` (how builders interview) and `references/VFDA-Mandatory-Standards-V1.0.md`
(safeguards) are bundled into the server at build time (`npm run refs`, also run automatically before `npm run build`) and
sent with every interview turn, card build and completeness check, alongside the card's Trello template (its knowledge
files) and the practice's own earlier cards. To update either, edit the .md file and push: Vercel rebuilds with the new text.
Doctors never see them.
