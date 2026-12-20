-- VFDA Card Builder: Mission 02 readiness check. Run once in the Supabase SQL Editor before deploying this version.
-- Mission 03 now opens only after all 12 Mission 02 steps AND the 15-minute readiness check with Dr. Matt
-- (step key 's2-readiness', marked on the clinic page).
-- So clinics that are already past Mission 02 keep their access, this marks the readiness check as done for any
-- clinic that already has all 12 Mission 02 steps, or has already ticked a Mission 03 / Shadow step.
-- It only adds rows; it changes and removes nothing. Safe to run again.
insert into public.clinic_steps (clinic_id, step_key, done_at)
select clinic_id, 's2-readiness', now()
from public.clinic_steps
where step_key in ('s2-1password', 's2-slack', 's2-connectwise', 's2-scripts', 's2-texting', 's2-ehr-logins',
                   's2-using-slack', 's2-email', 's2-csw', 's2-eod', 's2-decision-wheel', 's2-modules')
group by clinic_id
having count(distinct step_key) = 12
union
select distinct clinic_id, 's2-readiness', now()
from public.clinic_steps
where step_key = 's3-hire' or step_key like 'sh-%'
on conflict (clinic_id, step_key) do nothing
returning clinic_id, step_key;
