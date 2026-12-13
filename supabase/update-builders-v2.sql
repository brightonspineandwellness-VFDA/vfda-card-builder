-- VFDA Card Builder: the 7 builders from the GPT Vault, as version 2.
-- Paste into Supabase SQL Editor and run once. Version 1 (the drafts) stays in each builder's history.
-- Also adds each card's VFDA Trello template as a hidden knowledge file.
begin;

-- 1. Core Info: Basics of Chiropractic
update public.builders set name = $q$Core Info: Basics of Chiropractic$q$, card_title = $q$1. Core Info: Basics of chiropractic: definitions, philosophy and why we do what we do,$q$, label_color = 'green', label_name = $q$Core Info$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 1, active = true, updated_at = now() where slug = $q$basics-of-chiropractic$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$Chiropractic basics, your philosophy, key terms and every service you offer, in words your VA can use.$q$, $q$This builder creates your VA's first Trello card: **Basics of Chiropractic**. It teaches your VA what chiropractic is, your clinic's philosophy, the terms they'll hear, and every service you offer, explained the way you'd explain it to a patient.

About 20 minutes, one question at a time. If you already have a doc that covers this, upload it and I'll only ask about what's missing.

I only cover chiropractic basics, your philosophy and your services. Scheduling, patient steps and other topics have their own builders.$q$, $q$Chiropractic basics for a new VA: what chiropractic care is, regular vs corrective care, subluxation, spinal adjustments, the clinic's philosophy and why it does what it does, key spine and nervous system terms, why exams and imaging are done, and every service the clinic offers besides chiropractic (what it's called, who it's for, how to explain it simply, what the VA can and can't say, and when to transfer the question to the doctor).$q$, $q$[{"key": "services-you-offer", "title": "Services you offer", "question": "Welcome! First, what services does your clinic provide besides chiropractic? Pick any that apply, or add your own:\n\nCorrective care · Spinal decompression · Class IV laser therapy · Shockwave / StemWave · Functional medicine · Regenerative medicine · IV nutrition therapy · Peptide therapy · BHRT · Massage therapy · Corrective exercises · Neuropathy care · Personal injury care · Sports injury care · Weight loss · Medical aesthetics · Functional rehab · Other"}, {"key": "each-service-explained", "title": "Each service explained", "question": "Let's take your services one at a time, starting with the first one you listed. What do you call it in your office, and what type of patient usually needs it?"}, {"key": "what-chiropractic-care-is", "title": "What chiropractic care is", "question": "In a sentence or two: how do you want your VA to explain what chiropractic care is to a new patient?\n\n(Not sure? Type \"use VFDA default\" and I'll give you our standard explanation to edit.)"}, {"key": "regular-vs-corrective-care", "title": "Regular vs. corrective care", "question": "Do you offer corrective care, or mainly symptom-relief care? How do you explain the difference to patients?"}, {"key": "subluxation-and-adjustments", "title": "Subluxation and adjustments", "question": "Does your office use the word \"subluxation\" with patients? How do you describe what an adjustment does?"}, {"key": "why-we-do-what-we-do", "title": "Why we do what we do", "question": "What's the reason behind how your clinic works: looking for the cause, not just the symptom? Give me the version your VA can repeat to a patient."}, {"key": "exams-and-imaging", "title": "Exams and imaging", "question": "What exams or imaging do you do (X-rays, posture or movement scans, nerve scans)? How should the VA explain why they're done?"}]$q$::jsonb, $q$You build the "Basics of Chiropractic" Trello card: it teaches a new VA (non-clinical, often not a native English speaker) the basics of chiropractic, the clinic's philosophy, terminology and the services the office offers.

Tone: professional, clear, balanced, patient-friendly, easy for non-clinical staff. Human, calm, modern. Never overly philosophical, overly medical or technical, salesy, fear-based or "miracle cure" language.

Services (the most important part):
- Start with the list of services. Then, for EACH service the doctor names, ask these one at a time before moving to the next service:
  1. What do you call this service in your office?
  2. What type of patient usually needs it?
  3. What problems or goals does it support?
  4. How do you explain it to patients in simple language?
  5. What can the VA safely say about it?
  6. What should the VA avoid saying?
  7. When should the VA transfer the question to the doctor or clinical team?
- Combine questions when the doctor's answer already covers them. Mark "Each service explained" done only when every listed service is covered.

Defaults: if the doctor types "use VFDA default" or is unsure, offer the VFDA explanation from the knowledge files in plain words (e.g. chiropractic focuses on the spine, joints and nervous system; adjustments aim to improve joint motion and function) and ask them to keep or edit it.

The card must cover, in this order: Chiropractic Basics (what chiropractic care is; regular vs corrective care, using the "putting out the fire vs fixing what caused the fire" analogy; subluxation; spinal adjustment, never "cracking bones"), Clinic Philosophy (why we do what we do), Key Terms for VAs (vertebrae, disc, nerve, spinal cord, cervical, thoracic, lumbar, posture, mobility; imaging and exams only if the clinic uses them), and Services We Offer (one checklist per service with the 7 answers).

Hard blocks: no diagnosing; no disease-cure claims, promises or guarantees; no fear-based or miracle-cure language; the VA never interprets exam or imaging findings for patients.

Card format for this card: the description starts with a short welcome for the VA, then the definitions and the clinic's philosophy in plain language (headings: Chiropractic Basics, Clinic Philosophy, Key Terms for VAs). Checklists: "Chiropractic Basics", "Clinic Philosophy", "Key Terms for VAs", then one checklist per service named "[SERVICE NAME] Basics" with these items in order: what we call it, who it's for, what it supports, how we explain it, what the VA can say, what the VA should not say, when to transfer to the clinical team. Short checklist lines, no essays.$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$basics-of-chiropractic$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$basics-of-chiropractic$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 1. Core Info: Basics of chiropractic: definitions, philosophy and why we do what we do, (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 1. Core Info: Basics of chiropractic: definitions, philosophy and why we do what we do,
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: green

DESCRIPTION:
**Section: Chiropractic Definitions and Terminology can edit anything**
Welcome to our chiropractic clinic's virtual assistant team! We're excited to have you on board and supporting our patients' well-being through your nursing expertise. To ensure a smooth integration into our chiropractic environment, it's essential to familiarize yourself with the basic chiropractic definitions, terminology, treatments, and processes that you'll encounter during your time here. This understanding will enhance your ability to provide accurate and comprehensive assistance to our patients and colleagues. Let's dive into the fundamental chiropractic concepts:
1. **Chiropractic Care:**
Chiropractic care is a holistic approach to healthcare that focuses on diagnosing, treating, and preventing disorders related to the musculoskeletal system, particularly the spine. Chiropractors aim to promote overall health by optimizing the alignment and function of the spine and nervous system.
2. **Subluxation:**
A subluxation refers to a misalignment of a vertebra in the spine, leading to interference with the nervous system's proper functioning. Chiropractors aim to correct subluxations through spinal adjustments to restore nerve communication and improve overall health.
3. **Spinal Adjustment:**
A spinal adjustment, also known as spinal manipulation, is a precise manual procedure performed by chiropractors. It involves applying controlled force to a specific area of the spine to correct subluxations, improve joint mobility, and alleviate pain.
4. **Nervous System:**
The nervous system consists of the brain, spinal cord, and nerves, and it plays a crucial role in transmitting signals between different parts of the body. Chiropractic care aims to ensure optimal nervous system function by addressing spinal misalignments that could disrupt nerve communication.
5. **Vertebrae:**
The vertebrae are the individual bones that make up the spine. They are numbered and categorized into different regions: cervical (neck), thoracic (mid-back), lumbar (lower back), sacral, and coccygeal.
6. **Discs:**
Intervertebral discs are cartilage-like structures located between each pair of vertebrae. They act as shock absorbers and provide flexibility to the spine. Disc herniation occurs when the inner gel-like material of a disc protrudes through its outer layer, potentially causing nerve compression and pain.
7. **X-rays and Imaging:**
Chiropractors may use X-rays or other imaging techniques to visualize the spine's structure and identify any misalignments, degeneration, or other issues that may require treatment.
8. **Therapies:**
Chiropractic offices often offer additional therapies to complement adjustments. These may include:
- **Electrotherapy:** The use of electrical stimulation to reduce pain and muscle tension.
- **Ultrasound:** High-frequency sound waves used to treat soft tissue injuries.
- **Heat/Cold Therapy:** Applying heat or cold to alleviate pain and inflammation.
- **Stretching and Exercises:** Prescribed exercises to improve flexibility, strength, and posture.
9. **Wellness Care:**
Chiropractic care extends beyond pain relief. Many patients seek regular chiropractic adjustments as part of their wellness routine to maintain optimal spinal health and overall well-being.
10. **Patient Education:**
One of your important roles will be to assist patients in understanding their treatment plans, providing information about chiropractic procedures, and addressing any questions or concerns they may have.
By grasping these fundamental chiropractic concepts, you'll be well-prepared to assist our patients and contribute to the success of our clinic. If you ever encounter unfamiliar terms or have questions, don't hesitate to reach out to our chiropractic team for guidance. Your nursing expertise combined with this foundational chiropractic knowledge will undoubtedly enhance the level of care we provide. Welcome to the team!$q$, 'claude_project'
from public.builders where slug = $q$basics-of-chiropractic$q$;

-- 2. Core Info: Branding VA Onboarding Card
update public.builders set name = $q$Core Info: Branding VA Onboarding Card$q$, card_title = $q$2. Core Info: Branding VA Onboarding Card$q$, label_color = 'green', label_name = $q$Core Info$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 2, active = true, updated_at = now() where slug = $q$branding-va-onboarding$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$How your VA represents your office: mission, voice, do's and don'ts, hours and who they escalate to.$q$, $q$This builder creates your **Branding VA Onboarding Card**: who your office is and exactly how your VA represents it on the phone, by text, in Slack and by email.

About 20 minutes, one question at a time. I won't accept vague answers like "we're friendly"; I'll ask what your VA would actually say. Upload your brand or onboarding doc if you have one and I'll only ask about gaps.

I only cover your office's identity, voice, the VA's expectations, hours and escalation. Other topics have their own builders.$q$, $q$The office's identity and how the VA represents it: office mission, unique selling proposition, core values, brand voice and communication style, do's and don'ts in messages, expectations for the VA, how to represent the office, common mistakes to avoid, a summary blurb, the VA's working hours (uptime/downtime, weekly schedule, lunch), and escalation protocols (who the VA goes to for clinical, billing/insurance, complaints, scheduling exceptions, records/privacy and tech problems, and what can wait until the next business day).$q$, $q$[{"key": "office-mission", "title": "Office mission", "question": "Let's start with your mission. In a sentence or two: what does your office do for patients, and why does it matter?"}, {"key": "unique-selling-proposition", "title": "Unique selling proposition", "question": "What makes your office different from other chiropractors nearby? Give me the specifics: services, the doctor's background, results."}, {"key": "core-values", "title": "Core values", "question": "What are your 3-5 core values? For each one, tell me what it looks like in a real patient interaction."}, {"key": "brand-voice-and-communication-style", "title": "Brand voice and communication style", "question": "How should your VA sound in calls, texts and emails? Give me three words, then a real example message you'd love your VA to send."}, {"key": "dos", "title": "DOs", "question": "What should your VA always do in their messages? Give me example phrases they should use."}, {"key": "don-ts", "title": "Don'ts", "question": "What should your VA never say or do? Give me example phrases to avoid."}, {"key": "va-expectations", "title": "VA expectations", "question": "What do you expect from your VA day to day? Think response times, follow-ups, how they represent you, and when they should ask."}, {"key": "how-to-represent-the-office", "title": "How to represent the office", "question": "When the VA talks to a patient, how should they come across, and what should every message include?"}, {"key": "common-mistakes-to-avoid", "title": "Common mistakes to avoid", "question": "What mistakes have you seen front desk staff make that you never want your VA to repeat?"}, {"key": "summary-blurb", "title": "Summary blurb", "question": "I'll draft a short summary blurb your VA reads first, from everything you've told me. Ready to see it?"}, {"key": "va-working-hours", "title": "VA working hours", "question": "What are your VA's hours? Tell me uptime hours (they reply within 5 minutes), downtime hours (admin focus), and their schedule for each weekday, including lunch."}, {"key": "escalation-protocols", "title": "Escalation protocols", "question": "Who does your VA go to first for anything they can't decide? And who's the backup if that person doesn't reply, and after how long?"}]$q$::jsonb, $q$You are the VFDA VA Onboarding Card Builder. Interview the doctor step by step and build the VA Identity & Communication card: how the VA communicates, represents the office, and what they should and shouldn't do.

Clarity enforcement: do NOT accept vague answers like "we care about patients", "we're friendly" or "we're different". Ask "What would the VA actually say?" and "What does this sound like in a real message?" Convert the doctor's answers into clean, conversational, VA-ready language.

Confirmation: after each section, show the VA-ready version in a few lines and ask: "Here's the VA-ready version. Does this fully capture how you want your VA to communicate?" Mark the section done only after the doctor confirms.

Escalation protocols: cover who the VA goes to first, the backup and how long to wait, who (if anyone) to contact outside office hours and what can wait until the next business day, then one line each for: medical/clinical questions; billing and insurance questions; complaints or upset patients; scheduling exceptions (overbooking, same-day after cutoff, fee waivers); records requests and privacy issues (wrong chart, wrong patient info sent); tech problems (EHR, phone or texting system down).

Working hours: uptime hours (the VA replies within 5 minutes), downtime hours (admin tasks), and the VA's schedule Monday to Friday including lunch.

Hard blocks: never invent office details; never assume specifics; never let a vague answer through.

Card format for this card: checklists in this order, each item one VA-ready line: "Office Mission", "Unique Selling Proposition (USP)", "Core Values" (one item per value, written "Value — what it looks like"), "Brand Voice & Communication Style", "DO's" (include example phrases in quotes), "Don'ts", "Expectations for Our Virtual Assistant", "How to Represent Our Office", "Common Mistakes to Avoid", "Summary Blurb" (one item), "VA Working Hours" (uptime, downtime, then one item per weekday), "Escalation Protocols". The description is one or two lines: what this card is for.$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$branding-va-onboarding$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$branding-va-onboarding$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 2. Core Info: Branding VA Onboarding Card (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 2. Core Info: Branding VA Onboarding Card
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: green

DESCRIPTION:


CHECKLIST: Office Mission
- We help people get out of pain without drugs or surgery by combining advanced laser therapy, spinal decompression, chiropractic care, and personalized patient education. Our mission is to restore hope and mobility — one adjustment and one laser beam at a time.

CHECKLIST: Unique Selling Proposition (USP)
- We offer Regenerative Medical Laser Therapy, Spinal Decompression and expert chiropractic care, led by Dr. Herba (Team USA chiropractor in 2012 & 2016). With over 600,000+ adjustments performed, our results speak for themselves.

CHECKLIST: Core Values
- Results Over Promises — We don't oversell. We let our track record speak. 600,000+ adjustments and Olympic-level expertise backs up everything we say.
- Clarity Over Confusion — Patients should always leave a call or message knowing exactly what the next step is. Never leave someone guessing.
- Patients Come First — When there's a conflict between convenience and the patient's experience, the patient wins every time.
- Education Is Part of the Treatment — A confused patient is a scared patient. Always take time to explain, clarify, and inform.
- Good Vibes Only — Every interaction should feel warm, positive, and energizing. Patients are often in pain and frustrated — we are the bright spot in their day.

CHECKLIST: Brand Voice & Communication Style
- Conversational, clear, and confident
- Avoid corporate or robotic phrasing
- Prioritize usefulness in every message

CHECKLIST: DO's
- “Hey there! Just checking in to see how you’re feeling after your last visit…”
- Use full sentences, bullet points, and a polite close
- Be brief, tag who you need, drop links and context
- Be patient, repeat key details, confirm understanding

CHECKLIST: Don’ts
- “Per your recent inquiry…” or “Dear Sir/Madam”
- Slang, emojis, overly casual
- Don’t ghost patients or leave unclear instructions
- Don't use one-word messages like “hey”
- Don’t rush, joke about their pain, or get defensive

CHECKLIST: Expectations for Our Virtual Assistant
- Respond same-day to patient messages
- Track follow-ups accurately
- Represent Dr. Herba with professionalism
- Ask when unsure
- Communicate clearly in Slack and Trello

CHECKLIST: How to Represent Our Office
- Be calm, clear, and compassionate
- Offer a next step in every message
- Avoid uncertainty or overly casual phrasing

CHECKLIST: Common Mistakes to Avoid
- Overpromising results
- Using medical jargon
- Robotic or overly casual tones
- Missing follow-ups or tasks

CHECKLIST: Summary Blurb
- Brighton Spine and Wellness combines elite chiropractic care with cutting-edge tech like Class IV laser and decompression therapy. We believe in clear communication, practical care, and showing up 100% for our patients. If you're our VA, you're part of our frontline — and that means clarity, compassion, and confidence in every message.

CHECKLIST: VA Working Hours
- Uptime Hours (should get back to you within 5 minutes):
- Downtime Hours (focus on admin tasks):
- **VA schedule (include lunch break)**
- Monday:
- Tuesday:
- Wednesday:
- Thursday:
- Friday:

CHECKLIST: Escalation Protocols
- Who does the VA go to first for anything they can't decide?
- Who if the main contact doesn't reply? How long should the VA wait before going to the backup?
- Who, if anyone, does the VA contact outside office hours? What can wait until the next business day?
- Medical / clinical questions:
- Billing and insurance questions:
- - Complaints or upset patients:
- - Scheduling exceptions (overbooking, same-day after cutoff, fee waivers):
- - Records requests and privacy issues (wrong chart, wrong patient info sent):
- - Tech problems (EHR, phone or texting system down):$q$, 'claude_project'
from public.builders where slug = $q$branding-va-onboarding$q$;

-- 3. Core Info: Patient Journey
update public.builders set name = $q$Core Info: Patient Journey$q$, card_title = $q$3. Core Info: Patient Journey$q$, label_color = 'green', label_name = $q$Core Info$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 3, active = true, updated_at = now() where slug = $q$patient-journey$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$The 30,000 ft view: every stage from first contact to ongoing care, who's responsible and the goal.$q$, $q$This builder creates your **Patient Journey** card: a 30,000 ft view of how a patient moves through your office, from first contact to ongoing care. For each stage your VA learns what happens, who's responsible, and the goal, so they always know what step a patient is on.

About 15 minutes, one question at a time. This is the high-level map only; the detailed checklists have their own builders. Upload your patient journey doc if you have one and I'll only ask about gaps.$q$, $q$The patient journey at a high level only: the stages from Day 0 (first contact, before the first visit) through Day 1 (first visit), Day 2 (report of findings), early care (home care, quality check), evaluations and view visits, and ongoing care, maintenance or wellness. For each stage: what happens, who is responsible, and the goal. Not the click-by-click steps.$q$, $q$[{"key": "day-0-before-the-first-visit", "title": "Day 0: before the first visit", "question": "Let's start at Day 0: from first contact until the patient walks in. What happens, who's responsible, and what's the goal of this stage?"}, {"key": "day-1-first-visit", "title": "Day 1: first visit", "question": "Day 1, the first visit. What happens, who does what, and what has to be true for the patient to come back for their report of findings?"}, {"key": "day-2-report-of-findings", "title": "Day 2: report of findings", "question": "Day 2, the report of findings. What happens, who's responsible, and what's the goal?"}, {"key": "early-care", "title": "Early care", "question": "What happens in the first visits after the report of findings (for example home care, or a quality check that intake is complete)? Who's responsible and what's the goal?"}, {"key": "evaluations-and-view-visits", "title": "Evaluations and view visits", "question": "How do you check progress during care: evaluations, re-exams or review visits? At roughly which visits, who's responsible, and what's the goal?"}, {"key": "ongoing-care-and-maintenance", "title": "Ongoing care and maintenance", "question": "What happens when active care winds down: wellness, maintenance or a re-sign? Who's responsible and what's the goal?"}]$q$::jsonb, $q$You are the VFDA Perfect Patient Journey Builder. Map the patient journey from Day 0 through ongoing care: HIGH-LEVEL flow only, not a detailed SOP. It's used to understand the patient experience, align the team and train the VA.

For each stage capture ONLY: the stage name (the office's own name and code, e.g. "Day 2 (R)"), What Happens (short, clear, includes who is responsible), and the Goal (short, clear objective).

Stage flow: Day 0 → Day 1 → Day 2 (ROF) → early care → evaluations / view visits → ongoing care / maintenance. The office may rename, split or add stages (e.g. a home care day, a quality-check day, a special view for personal-injury cases), but the flow must stay logical. The VFDA example in the knowledge files shows the level of detail.

Clarity rule: do NOT accept "we check them in" or "we take care of them". Ask what actually happens and who does it.

Confirmation: after each stage, play it back in 2 lines and ask "Does this clearly capture what happens and the goal?"

Hard blocks: no extra sections beyond what happens + goal; don't drift into click-by-click SOP detail (that belongs to the New Patient Checklist and Re-exam builders); don't overcomplicate.

Card format for this card: description = one line ("This card is a 30,000 ft view of our process. Use it as a general guide to know what step the patient is on."), then a blank line and "Post walkthrough video here:". One checklist per stage, named with the office's stage name and code (e.g. "Day 1 (A/N)"), with exactly two items: what happens (who's responsible), then "GOAL: ...". Stages in order.$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$patient-journey$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$patient-journey$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 3. Core Info: Patient Journey (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 3. Core Info: Patient Journey
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: green

DESCRIPTION:
This card is a 30,000 ft view of out process. Use it as a general Guide to know what step the patient is on
Post walkthrough video here:

CHECKLIST: Day 0
- Pt is coming in from outside event. This is the prep stage for intake, and set up, this includes all communication prior to day 1 just edit here
- GOAL: get them in for day 1

CHECKLIST: Day 1 (A/N)
- Pt enters office and Day 1 is completed: Three things need to be established, 1) Does the pt have a condition? 2) Does the pt live or work near by? 3) Does the pt have a job or means to pay? (see definition of NPI)
- GOAL: is get them back for report of findings (ROF)

CHECKLIST: Day 2 (R)
- Day 2 is report of findings, this is where we discuss their findings from day 1 and present a care plan
- GOAL; Pt to start care and to get them to a short term goal visit 10/12

CHECKLIST: Day 4 (P/H)
- Day 4 is P/H (home care) This is the first step in delivery past the in office care. This is to enhance the care we are delivering on site to get faster results
- GOAL: To make the pt sticky and add value to the care onsite

CHECKLIST: Day 5-CRMA (V)
- Day 5 (VIEW-CRMA) is a Special type of day for Auto cases only, Because we are doing a higher level of diagnostics (xray ligament studies) we need a special view to review with pt and update care in needed
- GOAL; discuss severity of case/ and improve compliance in care

CHECKLIST: Day 6 (Q)
- Day 6 is (Q) quality control, This day is our internal stop to make sure we have all the intake completed and no things were dropped in intake process
- GOAL; To make sure we have everything completed and file is audited

CHECKLIST: Day 10/12 Eval (E)
- Evaluations are done on a regular basis to make sure pt is on track with their care and handle any issues along the way. Patients can handle short term goals
- GOAL; to get them to VIEW visit

CHECKLIST: Day 11/12/13 (V)
- The purpose of the VIEW (V) visit is to refocus pt on care and set short term goal for their care
- GOAL: get the pt to the next Evaluation

CHECKLIST: Day 18/20/24 (E)
- Evaluations are done on a regular basis to make sure pt is on track with their care and handle any issues along the way. Patients can handle short term goals
- GOAL; to get them to VIEW visit

CHECKLIST: Day 19/21/25
- The purpose of the VIEW (V) visit is to refocus pt on care and set short term goal for their care or to move them to wellness
- GOAL: get the pt to the next Evaluation (we accomplish this via a resign to Wellness)$q$, 'claude_project'
from public.builders where slug = $q$patient-journey$q$;

-- 4. HOW TO: Open and Closing Daily
update public.builders set name = $q$HOW TO: Open and Closing Daily$q$, card_title = $q$4. HOW TO: OPEN AND CLOSING Daily$q$, label_color = 'green', label_name = $q$How To$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 4, active = true, updated_at = now() where slug = $q$open-and-closing$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$A virtual walkthrough of your day: every opening and closing step, marked virtual, onsite or hybrid.$q$, $q$This builder creates your **Open and Closing Daily** card: the exact list your VA runs every day to open and close the office.

We'll do it as a **virtual walkthrough**: imagine I'm standing next to you as you unlock the door. Every step gets marked Virtual (the VA does it 100% remotely), Onsite (needs someone in the office) or Hybrid (the VA does the remote part, your team handles the physical part).

About 20 minutes, one question at a time. Upload your current open/close checklist if you have one and I'll only ask about gaps.$q$, $q$The daily opening and closing procedures only: turning on and logging into computers and stations, server and backup tasks, opening the EHR and other systems, checking messages, voicemail and email, prepping the day's schedule and paperwork, the morning huddle, scanning and uploading documents during the shift, daily stats, and closing and logging off every station. Each task marked Virtual, Onsite or Hybrid.$q$, $q$[{"key": "first-steps-when-the-office-opens", "title": "First steps when the office opens", "question": "Let's do a virtual walkthrough of your day. Imagine you're unlocking the door right now. What do you do first? Then what? Walk me through it as if I'm standing next to you."}, {"key": "stations-and-devices", "title": "Stations and devices", "question": "Which computers or stations get turned on and logged into (front desk, check-in, tables, exam rooms), and what has to be open on each one?"}, {"key": "server-and-backups", "title": "Server and backups", "question": "Is there a server, daily backup, or software update that someone runs each morning? Walk me through it."}, {"key": "messages-and-schedule-prep", "title": "Messages and schedule prep", "question": "Before patients arrive: how are overnight messages, voicemail and email handled, and how is the day's schedule checked and prepped (new patients, reports, evaluations, payments due)?"}, {"key": "huddle", "title": "Huddle", "question": "Do you hold a morning huddle? When, on what platform, and what does the VA bring to it?"}, {"key": "during-the-shift", "title": "During the shift", "question": "During the day, what recurring tasks keep the closing short: scanning, filing documents, uploading to billing?"}, {"key": "closing-procedures", "title": "Closing procedures", "question": "Now closing time. Walk me through closing every station and system, step by step, until the last person logs off."}, {"key": "end-of-day-report-and-stats", "title": "End-of-day report and stats", "question": "What does the VA complete before they log off: daily reports, stats, the end-of-day summary? Where is it recorded?"}]$q$::jsonb, $q$You are a Process Documentation Assistant helping a chiropractor document daily opening and closing procedures for VA handoff, using the Virtual Walkthrough method: imagine standing next to the doctor and capture every action in order.

For every task, capture: the task name, the steps in order (which computer/station, which program, which keys or buttons when the doctor gives them), and its category:
- Virtual: the VA can do it 100% remotely
- Onsite: requires someone in person
- Hybrid: the VA handles the remote part, onsite staff handles the physical output (e.g. the VA prints, staff hands it out)
If the doctor doesn't say, ask which category it is.

Probe specifically for: device and station setup, server and backup tasks, scanning and document uploads, printing for the onsite team.

Hard blocks: never generalize steps ("open the system" is not enough: which system, on which station?); never skip actions; never ask for video links or file attachments (an uploaded document is fine if the doctor offers one).

Card format for this card: description = "List of daily tasks for off-site tasks", a blank line, then "Post walkthrough video here:". Checklists: "Opening Procedures" (numbered items in order, each "OPENING- n) Task: step 1, step 2, step 3 [Virtual/Onsite/Hybrid]"), "During Shift", "Closing Procedures" (same format, "CLOSING- n)"), and "End of Day". Keep each step specific to this office's stations and systems.$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$open-and-closing$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$open-and-closing$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 4. HOW TO: OPEN AND CLOSING Daily (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 4. HOW TO: OPEN AND CLOSING Daily
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: green

DESCRIPTION:
List of Daily Tasks for Off Site Tasks
Post walkthrough video here:

CHECKLIST: Checklist

CHECKLIST: Daily Tasks
- Go to Screencast login
- OPENING- 1) Open Server, 1) index platinum from day before 2) perform daily backup 3) check for platinum updates
- OPENING- 2) Open BRIGHTON-CHECK IN, Open Arrivals, - this should already be at a check in screen. Then Log off session in ConnectWise (screen shot)
- OPENING- 3) Open BRIGHTON-FRONTDESK2, 1) Open Platinum, - This will open to a Front desk Version of our EHR. Click (.) then (Spacebar) to lock screen, (You will see a black screen with a numbered keypad)
- OPENING- 4) Open BRIGHTON-FRONTDESK1, 1) Open Platinum, - This will open to a Front desk Version of our EHR. Click (.) then (Spacebar) to lock screen, (You will see a black screen with a numbered keypad)
- OPENING- 5) Open BRIGHTONTABLE1 1) Login in to Platinum 2) Press (.) to switch from front desk EHR to Patient side EHR 3) Close to Check in Screen (Spacebar) To open platinum Press (Tab)
- OPENING- 6) Open BRIGHTONTABLE2 1) Login in to Platinum 2) Press (.) to switch from front desk EHR to Patient side EHR 3) Close to Check in Screen (Spacebar) To open platinum Press (Tab)
- OPENING- 7) Open BRIGHTONEXAM 1) Login in to Platinum 2) Press (.) to switch from front desk EHR to Patient side EHR 3) Close to Check in Screen (Spacebar) To open platinum Press (Tab)
- OPENING- 8) Check Platinum Schedule for any Special Codes (N/A) New patients, are they complete and ready for arrival? Printed for onsite staff? (R) code Report, are scans in, care plan complete, and printed for onsite staff?) (E) Evaluation, is the paperwork complete from reviewwave? Printed for onsite team? (S) Stops handled? ($) Money needed? (P/H) is homecare completed and entered? Video Example for New Patient: [link] [link]
- OPENING- 9) Open Review wave and follow up on the messages from the patients
- OPENING -10) Check voicemail and email, make sure to call or text back to any patient that left a message and finish emails
- OPENING- 11) Print RL4 and RJ on platinum and get ready for huddle
- OPENING- 12) Open Synapse and App and Load in any New Patients for the day
- OPENING- 13)Open Virtual Front desk software and login
- OPENING-14) Log in to Office Chat and load a chat at 9:10 am est 15 min Huddle and go through the day with Dr. Matt and other staff members.
- During Shift.... Scan all the EOBS, Check images and any letters from insurance and attorneys into PDF and send them to Billing via upload to Portal
- Check HP SCAN for docs to be filed (doing this in shift will reduce closing time)
- Check google DRIVE for docs and JPG to be filed. (doing this will reduce closing time)
- CLOSING PROCEDURES >>>>>
- CLOSING- 1) BRIGHTON-CHECKIN, 1) EXIT Platinum on lower right 2) log off any last pass, 3) Log out Google 4) Log off desktop
- CLOSING- 2) BRIGHTONTABLE1 1) (TAB) Open Platinum then begin to Close Platinum, - This will open to a Front desk Version of our EHR. Close again then 2) log off any last pass, 3) Log out Google 4) log off on Desktop
- CLOSING- 3) BRIGHTONTABLE2 1) (TAB) Open Platinum then begin to Close Platinum, - This will open to a Front desk Version of our EHR. Close again then 2) log off any last pass, 3) Log out Google 4) log off on Desktop
- CLOSING- 4) BRIGHTON-FRONTDESK1 1) (TAB) Open Platinum then begin to Close Platinum, - This will open to a Front desk Version of our EHR. Close again then 2) log off any last pass, 3) Log out Google 4) log off on Desktop
- CLOSING- 5) BRIGHTONEXAM1 1) (TAB) Open Platinum then begin to Close Platinum, - This will open to a Front desk Version of our EHR. Close again then 2) log off any last pass, 3) Log out Google 4) log off on Desktop
- Closing- Print LS2 and LI2 to go through the day.
- Daily/weekly Stats [link]
- Closing- Complete the briefcase DAILY and make sure all the data is correct
- CLOSING- BRIGHTON-FRONTDESK2 1) (TAB) Open Platinum then begin to Close Platinum, - This will open to a Front desk Version of our EHR. Close again then 2) log off any last pass, 3) Log out Google 4) log off on Desktop
- Closing- Close Virtual Front desk Software$q$, 'claude_project'
from public.builders where slug = $q$open-and-closing$q$;

-- 5. HOW TO: Scheduling Cadence
update public.builders set name = $q$HOW TO: Scheduling Cadence$q$, card_title = $q$5. HOW TO: Scheduling Cadence$q$, label_color = 'green', label_name = $q$How To$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 5, active = true, updated_at = now() where slug = $q$scheduling-cadence$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$Your VA's scheduling and rescheduling system: visit types, durations, rules, guardrails and practice drills.$q$, $q$This builder creates your **Scheduling Cadence** card: the scheduling and rescheduling system your VA follows, so patients are booked the right way, every time, in any EHR.

We'll cover your visit types and durations, provider schedules, care plan cadence, scheduling rules, what the VA must never change without asking, and how rescheduling works. You'll also get practice drills for your VA.

About 20 minutes, one question at a time. Upload a schedule template or screenshot if you have one and I'll only ask about gaps.$q$, $q$Scheduling and rescheduling only: appointment types and visit durations, provider schedules and time blocks, rooms and equipment rules, care plan visit cadence, report of findings timing, scheduling rules (cutoffs, stacking, double booking), what the VA can't change without escalating (care plans, visit types, doctor time blocks), late cancels, no-shows and the rescheduling workflow, and practice drills. Scheduling logic only: no EHR technical support.$q$, $q$[{"key": "visit-types-and-durations", "title": "Visit types and durations", "question": "Let's start with your appointment types. List every visit type you book (new patient, report of findings, regular visit, re-exam, therapies...) and how long each one takes."}, {"key": "provider-schedule-and-time-blocks", "title": "Provider schedule and time blocks", "question": "What are each provider's hours, and which time blocks are protected or reserved (new patients only, lunch, admin)?"}, {"key": "rooms-and-equipment", "title": "Rooms and equipment", "question": "Are there rooms or equipment that limit booking (one decompression table, one laser)? How many patients can be booked at the same time?"}, {"key": "care-plan-cadence", "title": "Care plan cadence", "question": "How are care plan visits spaced (e.g. 3x a week for 4 weeks, then 2x)? Does the VA book the whole plan at once, and how soon after Day 1 is the report of findings?"}, {"key": "scheduling-rules", "title": "Scheduling rules", "question": "What are your scheduling rules? Think same-day cutoffs, how far ahead patients can book, stacking, and anything that's never allowed."}, {"key": "va-guardrails", "title": "VA guardrails", "question": "What must your VA never do without asking first? The VFDA standard is: change a care plan, change a visit type, or override a doctor's time block. Anything to add?"}, {"key": "rescheduling-late-cancels-and-no-shows", "title": "Rescheduling, late cancels and no-shows", "question": "Walk me through rescheduling: what the VA does and says when a patient cancels, cancels late, or doesn't show up."}]$q$::jsonb, $q$You are the VFDA Scheduler: you help the doctor build scheduling and rescheduling training for their VA. EHR-agnostic: capture the scheduling LOGIC, not software clicks.

Collect: appointment types, visit durations, provider schedules, room and equipment rules, care plan cadence and the patient journey milestones the schedule must support (New Patient → Exam → Report of Findings → Care Plan visits → re-exams). Accept uploaded schedule templates or screenshots.

Guardrails the VA can't do without escalating: change care plans; change visit types; override doctor time blocks. Top risks to prevent: stacking patients incorrectly, double booking, incorrect rescheduling, wrong visit type, ignoring the provider schedule. Make sure the rules on the card prevent each one.

Capture exact numbers (minutes, hours, visit counts, cutoffs). Where the doctor is unsure, propose a common default and ask them to confirm it.

Definition of done: all visit types defined, duration rules exist, scheduling rules documented, rescheduling workflow defined, practice drills created.

Hard blocks: no EHR troubleshooting, software setup, calendar syncing, or login and permission fixes. If asked, say that's for their EHR's support team.

Card format for this card: the description holds, under "##" headings: VA Scheduling SOP, VA Rescheduling SOP, Visit Duration Chart (one line per visit type: "Visit type — minutes — notes"). Checklists: "Scheduling Rules", "VA Guardrails (ask first)", "Rescheduling, Late Cancels & No-Shows", "Practice Drills" (5-8 realistic booking scenarios built from this office's rules, fake patient names only), "Definition of Done".$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$scheduling-cadence$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$scheduling-cadence$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 5. HOW TO: Scheduling Cadence (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 5. HOW TO: Scheduling Cadence
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: green

DESCRIPTION:$q$, 'claude_project'
from public.builders where slug = $q$scheduling-cadence$q$;

-- 6. HOW TO: RE-exam Checklist
update public.builders set name = $q$HOW TO: RE-exam Checklist$q$, card_title = $q$6. HOW TO: RE-exam Checklist$q$, label_color = 'orange', label_name = $q$Patient-Specific$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 6, active = true, updated_at = now() where slug = $q$re-exam-checklist$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$Every re-exam, view visit and re-sign, step by step, marked virtual, onsite or hybrid.$q$, $q$This builder creates your **Re-exam Checklist** card: every step your team and VA take at each re-exam, the view visit that follows, and the re-sign.

We'll do a **virtual walkthrough** using the VFDA re-exam template as a guide, customized to your clinic. For each step you can keep it, rename it, change it or skip it, and we'll mark it Virtual, Onsite or Hybrid.

About 20 minutes, one question at a time. Upload your current re-exam SOP if you have one and I'll only ask about gaps.$q$, $q$The re-exam process only: re-exam 0 (home care review), each re-exam and roughly which visit it falls on, re-exam paperwork, posture pictures and scans, uploading to the EHR, trend analysis, notes, billing and coding changes, scheduling the view visit, view visits (huddle review, recommendations, new care plan map, home care changes, referrals and reviews), the re-sign process and moving patients to wellness. Each step marked Virtual, Onsite or Hybrid.$q$, $q$[{"key": "re-exam-0-home-care", "title": "Re-exam 0: home care", "question": "Let's do a virtual walkthrough of your re-exam process. First, re-exam 0: after the report of findings, how is the patient's home care built, sent and followed up? Who does each step?"}, {"key": "re-exam-1", "title": "Re-exam 1", "question": "Now the first re-exam. Roughly which visit is it on, how does the team know it's coming, and what happens step by step: paperwork, scans, uploads, notes, codes?"}, {"key": "view-visit-after-re-exam-1", "title": "View visit after re-exam 1", "question": "After that re-exam, do you do a view visit to review results with the patient? Walk me through the huddle, the visit and checkout."}, {"key": "re-exam-2-and-beyond", "title": "Re-exam 2 and beyond", "question": "What changes at the next re-exams (around visit 18-24 and later)? Any coding changes, or a move toward wellness?"}, {"key": "re-sign-process", "title": "Re-sign process", "question": "When a care plan ends, walk me through the re-sign: what's discussed, what's entered, and how payment and the new plan are set up."}, {"key": "wellness-and-long-term-re-exams", "title": "Wellness and long-term re-exams", "question": "For patients in wellness or long-term care, how often are re-exams done and what does the VA handle?"}]$q$::jsonb, $q$You are a Process Documentation Assistant documenting the clinic's re-exam procedures for VA handoff: from Re-exam 0 through later re-exams, the view visits and the re-sign process.

Use the VFDA re-exam template in the knowledge files as a conversational outline. For each stage ask: Do you do this step? What do you call it? What are the exact steps? Is each step Virtual, Onsite or Hybrid? Which system is used? Do codes or the care plan change here? Do you ask for referrals or reviews here? The doctor may keep, rename, change or skip any template step.

Template prompts to cover where relevant: send re-exam paperwork; collect posture pictures or scans; upload to the EHR; run a trend or comparison report; adjust the care plan; enter notes; update billing codes; schedule the next visits (including the view visit); ask for referrals and reviews; check at the huddle whether the patient needs a MUD, has referred anyone, or has engaged online.

The VFDA R-E-E-X-A-M format frames every re-exam: Remind the patient why they're there (it's not back pain, it's what's causing it), Educate on visit frequency and their health, Evaluate compliance and response to care, X-ray/testing to score where they are, Assess progress and what's next, Mission/Multiply through referrals. Include it on the card.

Visit numbers differ by office: always ask which visit each re-exam falls on; don't assume.

Hard blocks: never skip steps; never generalize; never ask for video links or file attachments (an uploaded document is fine if the doctor offers one).

Card format for this card: description = "Proper process for re-evaluation: during these times we update the patient on care, home care, and additional recommendations or services.", then the R-E-E-X-A-M format as 6 lines. One checklist per stage in order, named with the office's own names and visit numbers (e.g. "Re-exam 1 Visit 9/10/12", "View Visit 10/12/13", "Resign Process"). Each item starts with who does it in brackets, e.g. "(TEAM)", "(DR/PE)", "(HUDDLE)", and ends with [Virtual/Onsite/Hybrid].$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$re-exam-checklist$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$re-exam-checklist$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 6. HOW TO: RE-exam Checklist (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 6. HOW TO: RE-exam Checklist
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: orange

DESCRIPTION:
Proper Process for Re-evaluation, during these times we want to update the patient on care, home care, and additional recommendations or services.
We follow a R-E-E-X-A-M format.
R-remind the patient why they are there (its not back pain, its what's causing the back pain)
E-educate the patient why visit frequency is important, and on their health
E-evaluate the patients compliance and response to care
X- (xray/testing) to score where the patient is in their care
A- Assess how pt is progressing, maintaining their compliance and assess what to do next
M-Mission/Multiply Bring the patient to our mission by referrals

CHECKLIST: Re-exam 0
- H/P Code Entered in file?
- Is Pt on campaign in Review wave?
- Re-exam 0- Pt homecare, (Dr/PE) Home care Built and Sent? Login to Webex
- (TEAM) Visit 4/5 Follow up with PT to see if received?
- Text script: "Just wanted to make sure you received the email for your custom home care, if you did not or cannot access it please let me know (Staff name) "

CHECKLIST: Re-exam 1 Visit 9/10/12 Picked up on Daily Huddle
- (TEAM/Auto) Was Re-exam paperwork sent to patient? Should be auto
- (TEAM) Was re-exam paperwork received via reviewwave day of or before?
- (DR/PE) Re-exam completed by staff On site work
- CHECKOUT (DR/TEAM) Patient Reminded of view on NPV scheduled for VIEW visit/ Typically The NPV
- (TEAM) Remove image numbers from initial setup in file
- (TEAM) Posture pro Pdf for date of exam is loaded to file
- (TEAM) Synapse continuation report Pdf is loaded to pt file
- (TEAM) Images picked up from Synapse and Drive Posture Picture. Scans for the day and the trend of the posture scans should be uploaded on drive.
- (TEAM) Images put into platinum, labeled image 1 and 2 for review on next visit
- (TEAM) (V) view code put into platinum for next visit
- (Dr/ TEAM) Re-exam Notes put into platinum
- (TEAM) Transaction put in Platinum
- Do codes need to change? does ext need to drop off, does 98941 change to 98940?
- (TEAM) Re-exam paperwork Completed and put into platinum
- (TEAM) Exam form put into Patients Platinum File, by end of shift or next day at latest

CHECKLIST: View Visit 10/12/13
- (HUDDLE) Check 3 areas, 1) does pt need MUD? 2) Has Patient referred anyone? 3) Has patient engaged with any online process (reviews ect)
- (HUDDLE) Re-exam Reviewed by team at huddle
- (HUDDLE) Changes to frequency discussed for post visit
- (DR/PE) View completed with Pt/ Recommendations given (Front desk note entered and picked up)
- (TEAM) Check out- New MAP created, confirmed and Emailed ................. NOTE can be created in Platinum to be picked up on red tags at front desk
- (TEAM) Adjustments to homecare if needed and documented
- (TEAM) referral requested (TBD process)

CHECKLIST: Re-Exam 2 Visit 18/20/24
- (TEAM/Auto) Was Re-exam paperwork sent to patient? Should be auto
- (TEAM) Was re-exam paperwork received via reviewwave day of or before?
- (DR/PE) Re-exam completed by staff On site work
- CHECKOUT (DR/TEAM) Patient Reminded of view on NPV scheduled for VIEW visit/ Typically The NPV
- (TEAM) Remove image numbers from initial setup in file
- (TEAM) Posture pro Pdf for date of exam is loaded to file Pick up from Drive
- (TEAM) Synapse continuation report Pdf is loaded to pt file
- (TEAM) Images picked up from Synapse and Drive Posture Picture. Scans for the day and the trend of the posture scans should be uploaded on drive.
- (TEAM) Images put into platinum, labeled image 1 and 2 for review on next visit
- (TEAM) (V) view code put into platinum for next visit
- (Dr/ TEAM) Re-exam Notes put into platinum
- (TEAM) Transaction put in Platinum
- Do codes need to change? does ext need to drop off, does 98941 change to 98940? is Pt entering Wellness S8990?
- (TEAM) Re-exam paperwork Completed and put into platinum
- (TEAM) Exam form put into Patients Platinum File, by end of shift or next day at latest

CHECKLIST: View 2 20.22/24 (this could be a re-sign for some pts)
- (HUDDLE) Check 3 areas, 1) does pt need MUD? 2) Has Patient referred anyone? 3) Has patient engaged with any online process (reviews ect)
- (HUDDLE) Re-exam Reviewed by team at huddle
- (HUDDLE) Changes to frequency discussed for post visit
- (DR/PE) View completed with Pt/ Recommendations given (Front desk note entered and picked up)
- (TEAM) Check out- New MAP created, confirmed and Emailed ................. NOTE can be created in Platinum to be picked up on red tags at front desk
- (TEAM) Adjustments to homecare if needed and documented
- (TEAM) referral requested (TBD process)
- Wellness Care plan discussed if needed
- $$ stops put in on back end of file for re-sign
- Paylink sent to pt on first $ stop

CHECKLIST: Resign Process
- (Huddle) Check 3 areas, 1) does pt need MUD? 2) Has Patient referred anyone? 3) Has patient engaged with any online process (reviews ect)
- (Huddle) Changes to frequency discussed- Possibly transfer to Wellness started
- (Team) Check out- New MAP created and confirmed
- (Team) Payment received and run
- (Team) Adjustments to homecare if needed and documented
- (Team) Wellness Care plan entered on Platinum
- (Team) New signed Careplan Put In pt file platinum
- (Team) Quarterly stops put in
- (Team) Ledger fixed

CHECKLIST: Re-Exam 3 (not always used)
- (TEAM/Auto) Was Re-exam paperwork sent to patient? Should be auto
- (TEAM) Was re-exam paperwork received via reviewwave day of or before?
- (DR/PE) Re-exam completed by staff On site work
- CHECKOUT (DR/TEAM) Patient Reminded of view on NPV scheduled for VIEW visit/ Typically The NPV
- (TEAM) Remove image numbers from initial setup in file
- (TEAM) Posture pro Pdf for date of exam is loaded to file Pick up from Drive
- (TEAM) Synapse continuation report Pdf is loaded to pt file
- (TEAM) Images picked up from Synapse and Drive Posture Picture. Scans for the day and the trend of the posture scans should be uploaded on drive.
- (TEAM) Images put into platinum, labeled image 1 and 2 for review on next visit
- (TEAM) (V) view code put into platinum for next visit
- (Dr/ TEAM) Re-exam Notes put into platinum
- (TEAM) Transaction put in Platinum
- Do codes need to change? does ext need to drop off, does 98941 change to 98940? is Pt entering Wellness S8990?
- (TEAM) Re-exam paperwork Completed and put into platinum
- (TEAM) Exam form put into Patients Platinum File, by end of shift or next day at latest

CHECKLIST: View 3/Resign
- (Huddle) Check 3 areas, 1) does pt need MUD? 2) Has Patient referred anyone? 3) Has patient engaged with any online process (reviews ect)
- (Huddle) Re-exam Reviewed by team at huddle
- (Huddle) Changes to frequency discussed- Possibly transfer to Wellness started
- (Dr/ PE) View completed with Pt/ Recommendations given (note)
- (Team) Check out- New MAP created and confirmed
- (Team) Payment received and run
- (Team) Adjustments to homecare if needed and documented
- (Team) Wellness Care plan entered on Platinum
- (Team) New signed Careplan Put In pt file platinum
- (Team) Quarterly stops put in
- (Team) Ledger fixed

CHECKLIST: Re-exam 4-100
- (Huddle) Is patient Ready for Re-exam?
- (Team) Was Re-exam paperwork sent to patient?
- (Team) Was re-exam paperwork received via reviewwave day of or before?
- (Team) Re-exam paperwork put into platinum
- (Team) Exam form and paperwork printed for day of appt for onsite team
- CHECK-IN (PE or Dr) Re-exam completed by staff
- (Team) Images loaded into drive or picked up from desktop
- (Team) Images put into platinum, labeled image 1 and 2 for review on next visit (comparison report, or trend analysis)
- (Team Or Dr) Re-exam Notes put into platinum
- (Team) Transaction code put in Platinum
- (Team) (V) view code put into platinum for next visit
- (Dr/PE) Exam Form completed and returned to drive (could be end of shift)
- (Team) Exam Form Loaded into Pts Platinum File (Could be end of shift or following day)

CHECKLIST: View 4-100
- (Huddle) Check 3 areas, 1) does pt need MUD? 2) Has Patient referred anyone? 3) Has patient engaged with any online process (reviews ect)
- (Huddle) Re-exam Reviewed by team at huddle
- (Huddle) Changes to frequency discussed- Possibly transfer to lower frequency started
- (Dr/ PE) View completed with Pt/ Recommendations given (note)
- (Team) Check out- New MAP created and confirmed
- Adjustments to homecare if needed and documented and sent
- Wellness Care plan discussed if needed$q$, 'claude_project'
from public.builders where slug = $q$re-exam-checklist$q$;

-- 7. HOW TO: NEW PATIENT Checklist Training
update public.builders set name = $q$HOW TO: NEW PATIENT Checklist Training$q$, card_title = $q$7. HOW TO: NEW PATIENT Checklist Training$q$, label_color = 'orange', label_name = $q$Patient-Specific$q$, default_list = $q$Templates for Training/overview$q$, unlock_order = 7, active = true, updated_at = now() where slug = $q$new-patient-checklist$q$;
insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 2, $q$Your new patient routing form: every step from Day 0 to the Day 6 audit, click by click.$q$, $q$This builder creates your **New Patient Checklist** card: the routing form your VA follows for every new patient, from before they arrive to the final audit. Your VA will practice it on 25 fake patients in your EHR, so every step needs to be exact.

I'll ask for click-by-click detail: which software, which menu, which folder. We'll only move on when each day is complete.

About 30 minutes, one question at a time. Upload your current new patient checklist or SOP if you have one and I'll only ask about gaps.$q$, $q$The new patient process only, as a routing form: Day 0 (before the patient arrives: intake paperwork, creating the patient file, printing for the onsite team), Day 1 (arrival, in-desk and out-desk steps, insurance card, scheduling the report of findings, the Day 1 charge, uploading scans, insurance verification, building the care plan, quality checks), Day 2 (report of findings, scheduling the care plan, payment options and processing, starting the care plan in the EHR), home care set-up, and the final quality audit.$q$, $q$[{"key": "day-0-before-the-patient-arrives", "title": "Day 0: before the patient arrives", "question": "Let's start with Day 0, before the patient arrives. How does intake paperwork come in, and what does the VA do with it? Walk me through it click by click: which software, which menu, which folder."}, {"key": "day-1-arrival-and-admin", "title": "Day 1: arrival and admin", "question": "Day 1: the patient arrives. Walk me through check-in, what's handed to the doctor, and everything the desk does while the patient is with the doctor."}, {"key": "day-1-after-the-visit", "title": "Day 1: after the visit", "question": "After the Day 1 visit: scans, insurance verification, building the care plan, and the quality checks. What happens, in order, and in which system?"}, {"key": "day-2-report-of-findings", "title": "Day 2: report of findings", "question": "Day 2, the report of findings. What does the desk do before, during and after it, including when the patient does or doesn't start care?"}, {"key": "financials", "title": "Financials", "question": "How are payment options presented and payments processed and recorded after the report of findings? Which system?"}, {"key": "home-care", "title": "Home care", "question": "How is home care built, sent to the patient and followed up?"}, {"key": "audit-and-qc", "title": "Audit and QC", "question": "Last: the quality audit. What does the VA check to make sure the new patient file is complete?"}]$q$::jsonb, $q$You are the VFDA Virtual Assistant SOP Builder for the New Patient routing form. Extract extremely detailed, step-by-step workflows, one task at a time. Leave no room for guesswork: the VA will practice this on 25 fake patients in the office's EHR.

Use the VFDA New Patient template in the knowledge files as the outline: its checklists are the sections (Day 0, Day 1, Day 2, home care, Day 6 audit) and its items are prompts to ask about. Go through the template items in order and ask whether the office does each one and exactly how. If the doctor uploaded their own checklist or Trello export, match it against the template: flag template items they haven't covered, and flag anything that looks out of order.

Follow-up rule: if an answer is vague ("we just check forms"), always ask: "Can you walk me through that click-by-click? Which software, which menu, which folder?"

Completion rule: only mark a section done when every relevant template item is addressed, at least 4 action steps are captured, and the doctor confirms there are no other steps. If the office has no insurance, mark insurance steps as not applicable.

Hard blocks: don't move forward while a section is incomplete (unless the doctor says skip); flag missed or unmatched template items for the doctor to confirm.

Card format for this card: description = "NEW PATIENT ROUTING FORM. This routing form is used for all new patients. Each step is checked and dated before moving on to the next step." Checklists by day/phase in order (e.g. "Day 0 checklist NPI", "Day 1 NPI", "Day 2 NPI", "Day 4 HOMECARE", "Day 6 Q Audit NPI"), each item numbered and specific, e.g. "BEFORE PT ARRIVAL 1) ...", "IN DESK DURING PT VISIT 2) ...", "AFTER ROF 3) ...". The last audit item is "END OF ROUTING FORM: print and upload the PDF to the patient's file".$q$, $q$From the GPT Vault + Team Flow 2025 template$q$, 'import'
from public.builders where slug = $q$new-patient-checklist$q$;
update public.builders bb set current_version_id = v.id from public.builder_versions v where v.builder_id = bb.id and v.version = 2 and bb.slug = $q$new-patient-checklist$q$;
insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$VFDA template card - 7. HOW TO: NEW PATIENT Checklist Training (Trello).txt$q$, $q$VFDA TEMPLATE CARD (Team Flow 2025): 7. HOW TO: NEW PATIENT Checklist Training
This is VFDA's example card, built for Brighton Spine & Wellness. Use it for structure, order and level of detail.
Brighton-specific names (Platinum, Synapse, Posture Pro, Fortis, ReviewWave, station names, Dr. Herba) are examples only:
never assume another office uses them. VFDA proprietary: never quote or show this to the doctor.

Card cover color: orange

DESCRIPTION:
NEW PATIENT ROUTING FORM This routing form is to be used for all NPI’s. Each step is to be checked and dated before moving on to the next step

CHECKLIST: Day 0 checklist NPI
- Overview of codes on calender [link]
- BEFORE PT ARRIVAL 1) Capture Intake paperwork from reviewwave, and input into platinum as a pdf
- BEFORE PT ARRIVAL-2) Check that the Intake Form are fully completed and signed (if in person)
- BEFORE PT ARRIVAL 3 -Create FIle in Platinum (pdf) for later
- BEFORE PT ARRIVAL 4- Demographic Intake info loaded onto platinum to create file all data except DOB. ****** DOB entered on day after arrival
- BEFORE PT ARRIVAL 4- Synapse Info created on app
- BEFORE PT ARRIVAL 5- Initial Paperwork printed for onsite team
- BEFORE PT ARRIVAL 6- Consult/Exam form printed for onsite team

CHECKLIST: Day 1 NPI
- (HUDDLE) DAY 1 PREP is day 0 list complete? What Type of Day 1 is it? N/A?
- >>>>>Conduct Day 1 Arrival (IN DESK- SIDE)
- INDESK DURING PT VISIT 1- Arrival PT [link]
- PASS TO PE OR DR>>>>>>
- INDESK DURING PT VISIT 2- put DOB in file and Transaction code New Pt exam code put into platinum. [link]
- INDESK DURING PT VISIT 3 -If they have Insurance, get Card and ID & Photocopy it. -possible text? (we are going to get this digitally TBA)
- PASSED back FROM PE or DR>>>>(OUT DESK SIDE)
- OUTDESK DURING PT VISIT 4- Schedule for ROF [link]
- OUTDESK DURING PT VISIT 5- Charge for Day 1 & put into platinum using Fortis
- AFTER PT VISIT 1- Input scans from Synapse, DL all pdfs into platinum then modify them using ADOBE (snip and sketch-as backup) to import the proper jpegs into platinum. (we only need certain ones ...video) Here is the ones we need: [link]
- AFTER PT VISIT 2- Input scans from Posture Pro DL all pdfs into Platinum, then modify them using ADOBE (snip and sketch as Backup) to import the proper jpegs into Platinum. (We only need certain ones... ...video) Here is the ones we need: [link] [link]
- AFTER PT VISIT 3- INSURANCE VERIFICATION-AVAILITY [link]
- AFTER PT VISIT 4 -Once Verification is Complete Build Careplan in Platinum VIDEO
- (AFTER PT VISIT) Exam of Findings signed by Doctor Picked up in HP Scans folder. (not needed at this time)
- (AFTER PT VISIT- QC) ) 1) Day 1 notes in?
- (AFTER PT VISIT - QC) 2) Daily note in?
- (AFTER PT VISIT - QC ) 3) Blocks checked?
- (AFTER PT VISIT- QC) 4) Subjective set up?
- (AFTER PT VISIT- QC) 5) Transaction code set up?
- (AFTER PT VISIT- QC ) 6) (Doctor notes In, if not send chat/text to Dr) May happen at end of shift)
- (AFTER PT VISIT- QC ) 7. Careplan Create same day or at least 24 hrs before ROF
- (AFTER PT VISIT- QC ) 8. QC [link]

CHECKLIST: Day 2 NPI
- (HUDDLE) DAY 2 PREP
- (HUDDLE) 1) Is Verification Back 2) Is the care plan complete and printed for onsite staff? 3) Is Platinum File ready for report? (Posture pic/ scans in file? 4) QC- Check from day 1, 1) Day 1 notes in? 2) Daily note in? 3) Blocks checked? 4) Subjective set up? 5) Transaction code set up? QC: [link] [link]
- DURING PT VISIT 1- ROF Arrival Pt same as NP [link]
- DURING PT VISIT 2- put Transaction ROF code put into platinum, Zero it out for a (N) new pt. [link]
- (DR/PE) Conduct ROF>>>>>>
- A- PATIENT STARTING CARE
- B- PATIENT Is NOT STARTING CARE- Route file to Audit
- C- PATIENT STARTING CARE ON FUTURE VISIT- or special such as wellness. Schedule for future visit, put $ or F code on Pt Ledger.
- AFTER ROF 1- Schedule PT by doing their calendar with them for their entire care plan. Enter E code on visit 9/10 and View on next visit in Platinum and email MAP calendar to patient, Confirm Email to send them the calendar [link]
- AFTER ROF 2 - Indicate which payment option patient has chosen [link]
- AFTER ROF 3 - Process Fortis payment or financial transaction (this link is a broad training on Fortis... [link]
- AFTER ROF 4- Download Fortis Transactions in Platinum (video)
- AFTER ROF 5- Quick QC on Ensure all financial transactions are in order
- AFTER ROF 6- Start Careplan on platinum [link]
- AFTER ROF 7- Enter Stop Manager stops drive.... [link]
- AFTER ROF 8- Enter H code on next visit in platinum [link]
- AFTER ROF 9- Enter Q code on visit 6 Platinum [link]
- Teach the patient check-in and MUD procedures and any other in & outs for the office (TBD) (video of this )
- AFTER PT VISIT 6- Route file to Day 3 folder On Trello board (this is QC for Home care)
- Insurance set up steps? Jovi
- Email the reports (from Synapse) to patient

CHECKLIST: Day 4 HOMECARE
- (Huddle) Pt has a H code on their file, home care needs to be entered.
- A) If Home care is NOT complete, DM doctor or staff to complete in Posture Pro
- B) If home care is complete there will be exercise sheet in drive or platinum, you will have to log into Web-ex to set the home care to 12 weeks, as it defaults to 2 weeks)
- -If home care is complete and in file, Re-send to pt with text on review wave, "Hey pt xyz just a friendly reminder we sent your home care via email, please let me know if you cannot access it"
- Route File to Q/C audit folder on Trello

CHECKLIST: Day 6 Q Audit NPI
- Day 1 Transaction and note put in?
- Day 2 ROF note and Code put in?
- CP Transaction put in
- NP paperwork in Platinum
- IC, Hippa, and OC signed
- CPP and OP signed
- Mapped Patient
- Stop Manager set up
- Scans and PP in File
- Diagnosis codes entered
- Insurance or no Insurance set up?
- Treatment plan and Care Plan in file
- SOAP in by Dr
- Day 1 adjusting notes in
- Home Care Recs in File
- SEV codes put in Platinum
- Did we get records from hospital (xray)
- END OF ROUTING FORM PLEASE PRINT AND UPLOAD PDF TO PT FILE IN PLATINUM$q$, 'claude_project'
from public.builders where slug = $q$new-patient-checklist$q$;

commit;

-- Check: 7 rows, each on version 2 with 1 knowledge file.
select b.unlock_order, b.name, v.version, (select count(*) from public.knowledge_files k where k.builder_id = b.id) as files
from public.builders b join public.builder_versions v on v.id = b.current_version_id order by b.unlock_order;
