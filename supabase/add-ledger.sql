-- 8. Ledger: optional billing operation (insurance, patient payments, personal injury). Shown after 7. Endgame,
-- open any time, not part of Mission 01. Paste once in the Supabase SQL editor. Edit it later in Admin > Builders.

alter table public.builders drop constraint if exists builders_kind_check;
alter table public.builders add constraint builders_kind_check check (kind in ('card', 'planner', 'handbook', 'extra'));

insert into public.builders (slug, name, card_title, label_color, label_name, default_list, unlock_order, kind, active)
values ($q$ledger$q$, $q$HOW TO: Billing$q$, $q$8. HOW TO: Billing$q$, 'blue', $q$Billing$q$, $q$VFDA Review$q$, 8, 'extra', true)
on conflict (slug) do nothing;

insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 1,
$q$Insurance claims, patient payments and personal injury billing, step by step, so your VA can run billing your way.$q$,
$q$This builder creates your **Billing** card: how your office bills insurance, takes and posts patient payments, keeps balances clean and handles personal injury cases, written so your VA can do it.

It's **optional**. Build it if your office bills insurance, runs personal injury cases, or wants your VA to handle payments and statements. Skip anything you don't do.

About 20 minutes, one question at a time. If you already have a billing SOP or Trello card, upload it and I'll only ask about what's missing.

No patient information: use made-up examples only.$q$,
$q$How the office handles billing and money, as VA-ready steps: what billing the office does (insurance, cash, personal injury, Medicare); billing day and weekly rhythm; systems (EHR/billing software, clearinghouse, payment processor) and who has access; insurance verification (who verifies, when, in- and out-of-network rules, what to tell patients); claim creation and submission (charge entry, codes and modifiers come from the doctor's notes, chart-vs-charges check before submitting, multiple locations or providers kept separate); payment posting (insurance EOB/ERA and patient payments); denials, rejections and AR follow-up; patient payments (copays, deductibles, care plan payments and payment plans, card on file, refunds and discounts and who approves them); statements, balances and collections; personal injury (attorney/insurer packets, HCFA and SOAP notes, liens, records requests, letters of protection); month-end reports; and what the VA must escalate.$q$,
$q$[
{"key": "billing-types", "title": "What billing you do", "question": "Let's map how money moves through your office. Which of these does your office do? Pick any:\n\nInsurance (commercial) · Medicare · Cash / self-pay · Care plan payments or payment plans · Personal injury (PI) · Workers' comp · Other\n\nIf you already have a billing SOP or Trello card, upload it now and I'll only ask about what's missing."},
{"key": "systems-access", "title": "Systems and access", "question": "Which systems does billing run through: your EHR or billing software, clearinghouse, payment processor or card terminal, any portals? Which of these will your VA log into, and who else handles billing (in-office biller, outside billing company, you)?"},
{"key": "billing-rhythm", "title": "Billing day and rhythm", "question": "When does billing happen? For example a set billing day each week, daily posting, end of month. What has to be done each time, in order?"},
{"key": "verification", "title": "Insurance verification", "question": "When a new patient has insurance, who verifies benefits, and when? Which plans are in-network and which aren't, and what does the VA tell patients about insurance on the phone?"},
{"key": "claims", "title": "Creating and sending claims", "question": "Walk me through a claim from the visit to submitted: where charges come from, what the VA checks before sending (does the chart match the charges?), how it's submitted, and how you keep providers or locations separate if you have more than one."},
{"key": "posting", "title": "Posting payments", "question": "How are payments posted: insurance payments (EOBs/ERAs) and patient payments? Where, how often, and what does the VA do when an amount doesn't match?"},
{"key": "denials-ar", "title": "Denials and follow-up", "question": "What happens when a claim is denied or rejected, or hasn't been paid? Who follows up, how soon, and how far back does the VA check unpaid claims?"},
{"key": "patient-payments", "title": "Patient payments and card on file", "question": "How do patients pay: copays, care plan or package payments, payment plans? Do you keep a card on file, and how is it collected and updated? Who can approve refunds, discounts or write-offs?"},
{"key": "statements-balances", "title": "Statements and balances", "question": "How are patient balances handled: statements, reminders, how often, and when (if ever) does an account go to collections? What can the VA say to a patient who asks about their balance?"},
{"key": "personal-injury", "title": "Personal injury", "question": "If you take personal injury cases: what goes to the attorney or insurer (claim forms, notes, records), how often, how files are named and sent, and how you track liens or letters of protection. If you don't do PI, just say so and I'll skip it."},
{"key": "reports-escalation", "title": "Reports and escalation", "question": "Last one: which billing reports do you want from your VA (daily, weekly, month-end), and what should the VA always bring to you or your biller instead of handling alone?"}
]$q$,
$q$You build the office's Billing card (8. HOW TO: Billing). It's optional: the office chose to build it.

Interview the doctor one question at a time, using the sections as an outline. Skip any section the office says it doesn't do (for example no personal injury, cash only), and mark it done. If the doctor uploaded a billing SOP or Trello card, follow document-first mode.

For every process, capture: the exact steps in order, the system and screen used, who does it (VA, in-office team, biller, doctor), when and how often, how files are named and where they're saved, and what the VA does when something doesn't match. Ask for real step names from their software, but never assume another office's software: knowledge-file examples are examples only.

The VA's limits (always on the card, in Escalation): the VA never chooses or changes diagnosis or procedure codes or modifiers (they come from the doctor's notes), never gives legal advice on personal injury cases, never promises what insurance will pay, and never writes off, discounts or refunds without the approval the doctor named. Card and bank numbers are never written on the card or in Slack. No patient information anywhere: use fictional examples only.

Hard blocks: never skip steps; never generalize; never ask for video links or file attachments (an uploaded document is fine if the doctor offers one).

Card format for this card: the description is two or three lines: what billing this office does, its billing day, and the systems used. Then one checklist per process the office does, in this order and with these names: "Billing Day Flow", "Insurance Verification", "Claims: Create and Submit", "Payment Posting", "Denials and Follow-up", "Patient Payments and Card on File", "Statements and Balances", "Personal Injury Billing", "Reports", "Escalate to the Doctor or Biller". Leave out any the office doesn't do. Each item is one VA-ready step in order, starting with who does it when it isn't the VA, e.g. "(Biller) Approves write-offs over $50".$q$,
$q$Starting version$q$, 'seed'
from public.builders where slug = $q$ledger$q$
and not exists (select 1 from public.builder_versions v join public.builders b on b.id = v.builder_id where b.slug = $q$ledger$q$);

insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$Billing card examples (VFDA offices, de-identified).txt$q$,
$q$BILLING CARD EXAMPLES. Examples 1, 2 and 4 come from VFDA offices' Trello boards (de-identified); 3 and 5 are common billing routines.
Use for structure, order and level of detail only.
Software names (Platinum, etc.) are examples: never assume another office uses them. Never quote or show this to the doctor.

EXAMPLE 1: HOW TO: Friday Billing Flow (weekly billing every Friday, Platinum EHR)
Personal injury (PIP) submission:
- Open the EHR's billing/process screen, enter the week's date range, choose paper submission.
- Select one PIP patient at a time; print on a black-and-white background; save as PDF.
- File naming: Patient name + PIP HCFA + date range, saved in the weekly billing folder.
- Repeat patient by patient until every PIP case has its own HCFA for the week.
- In the EHR, open the patient's SOAP history for the same date range; save as PDF named Patient name + PIP soaps + date range.
- Send the HCFA and SOAPs to the insurer or attorney as the office directs; log what was sent.

EXAMPLE 2: Onsite PI billing (multi-location office)
- Open batch billing (PI claims section); review the total to be billed; list providers with claims.
- Separate by clinic (critical): process one location first, confirm the billing location on every claim, never mix locations.
- Pick a provider; start with the oldest claim date and move forward.
- Verify patient setup: correct clinic, PI configuration, date of accident entered.
- Compare chart vs charges (critical): modalities, regions treated, manual therapy, visit dates all match; include every visit up to the billing date.
- Preview the claim, confirm diagnosis pointers, print the claim plus paperwork.

EXAMPLE 3 (common routine): Commercial insurance billing
- Same chart-vs-charges check before every claim; claims sent through the clearinghouse; rejected claims corrected and resent the same day; unpaid claims over 30 days followed up.

EXAMPLE 4: Payments & billing (front desk rules)
- Insurance verification goes to the office's verifier for in-network plans only; out-of-network plans are not sent for verification.
- Benefits reset at the start of the year: patients may need re-verification and updated recommendations.
- Copy every insurance card the patient provides and save it to their file.
- Approved phone answer to "Do you take insurance?": yes, bring your card; first visit price is the same with or without insurance.
- Card on file: in the office, the card is tapped in front of the patient the first time; if declined, the patient gives another card right away. Card details are never written down or sent in chat.

EXAMPLE 5 (common routine): Daily, weekly and month-end billing (cash plus insurance)
- Daily: post every payment the same day; reconcile the card terminal total with the EHR.
- Weekly: run the open balances report; send statements; flag accounts over 60 days to the doctor.
- Month-end: collections report, insurance AR report, write-offs list for the doctor to approve.$q$, 'claude_project'
from public.builders where slug = $q$ledger$q$
and not exists (select 1 from public.knowledge_files k join public.builders b on b.id = k.builder_id where b.slug = $q$ledger$q$);

update public.builders b set current_version_id = v.id, updated_at = now()
from public.builder_versions v
where b.slug = 'ledger' and v.builder_id = b.id and v.version = 1 and b.current_version_id is null;
