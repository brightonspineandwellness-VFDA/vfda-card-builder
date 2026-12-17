-- Trello card colors to match the VFDA template board (run once in Supabase SQL editor).
update public.builders set label_color = 'green'
  where slug in ('basics-of-chiropractic', 'branding-va-onboarding', 'patient-journey', 'open-and-closing', 'scheduling-cadence');
update public.builders set label_color = 'orange'
  where slug in ('re-exam-checklist', 'new-patient-checklist');
-- Lab SOPs: Trello has no gray, and its "black" cover shows as dark gray.
update public.builders set label_color = 'black'
  where slug = 'sop-architect';
