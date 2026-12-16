-- VFDA Card Builder: Standing Orders, the employee handbook builder (Special equipment on the dashboard).
-- Paste into Supabase SQL Editor and run once. Safe to run again: it skips what already exists.
--  1. builders.kind gains 'handbook': one handbook per office, outside the 7-card unlock chain, open unless VFDA locks it.
--  2. The Standing Orders builder, version 1 (14 sections, incl. a section for the virtual assistant).
--  3. Its knowledge file: a field-tested example handbook (a real office's, names and contact details removed),
--     offered to the doctor section by section as a starting point.
begin;

alter table public.builders drop constraint if exists builders_kind_check;
alter table public.builders add constraint builders_kind_check check (kind in ('card', 'planner', 'handbook'));

insert into public.builders (slug, name, card_title, label_color, label_name, default_list, unlock_order, active, repeatable, kind)
select 'standing-orders', $q$Standing Orders: Employee Handbook$q$, $q$Employee Handbook$q$, 'orange', $q$Handbook$q$, '',
       coalesce((select max(unlock_order) from public.builders), 0) + 1, true, false, 'handbook'
where not exists (select 1 from public.builders where slug = 'standing-orders');

insert into public.builder_versions (builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source)
select id, 1,
$q$Start from field-tested examples. Finish with a handbook that is all yours.$q$,
$q$Welcome to **Standing Orders**, your office's employee handbook.

We go **one section at a time**. For each, I give you a field-tested starting policy from a real chiropractic office, and you keep it, change it or drop it. There's a section just for your virtual assistant.

Already have a handbook? Upload it (or leave it in your Dead Drop) and I'll work from yours. Most handbooks take 20-30 minutes. When you're done, you get a branded PDF to have your attorney review and your team sign.$q$,
$q$One employee handbook for this office: the policies every team member works by (purpose and values, employment basics, attendance, pay and timekeeping, time off, conduct and dress, patient relations and privacy, phones/email/computers, social media, team communication, safety, discipline and termination, changes and acknowledgement), plus a section for the remote virtual assistant. Not daily operating procedures (those are the core cards and the Office-Specific SOP Architect), not legal advice, not individual employment contracts or pay rates.$q$,
$q$[{"key": "purpose", "title": "Purpose and core values", "question": "What is your office's mission, and the core values you want every team member, in the office and virtual, to work by?"}, {"key": "employment", "title": "Employment basics", "question": "How does someone join the team: introductory (probation) period, how employment status changes are reported, and how often performance reviews happen?"}, {"key": "attendance", "title": "Hours, attendance and punctuality", "question": "What are working hours and breaks, how does someone call out late or absent (who, how far ahead, who finds coverage), and what happens when it keeps happening?"}, {"key": "pay", "title": "Pay, overtime and timekeeping", "question": "How often is the team paid, how is time recorded (and when is it due), and who approves overtime?"}, {"key": "timeoff", "title": "Time off", "question": "What time off does the team get: vacation (how much, how far ahead to request, who approves), paid holidays, sick or personal days, bereavement, leaves of absence and jury duty?"}, {"key": "conduct", "title": "Conduct and dress code", "question": "What do you expect for dress and appearance, and your rules on alcohol and drugs, smoking, solicitation and outside jobs?"}, {"key": "patients", "title": "Patient relations and confidentiality", "question": "How should the team treat patients, and what are your rules on privacy (HIPAA), giving clinical advice, requests for patient information, and personal relationships with patients?"}, {"key": "tech", "title": "Phones, email, computers and internet", "question": "What are your rules for office phones and texts, email, computers, passwords and personal device use during work hours?"}, {"key": "social", "title": "Social media", "question": "What may the team post about the office, patients or work, and who runs the office's own accounts?"}, {"key": "teamwork", "title": "Team communication, meetings and concerns", "question": "When and how does the team meet, how should conflicting instructions or problems between team members be handled, and how does someone raise a request or concern?"}, {"key": "safety", "title": "Injuries and workplace safety", "question": "What should someone do if they're hurt at work or see a safety problem?"}, {"key": "discipline", "title": "Discipline, resignation and termination", "question": "What are your discipline steps, what is grounds for immediate dismissal, and what notice do you expect when someone resigns?"}, {"key": "va", "title": "Your virtual assistant", "question": "For your remote VA: working hours and time zone, response times, workspace, devices and internet backup, security (logins, no patient data on personal devices or in screenshots), which channels to use, holidays they observe, and whether they're an employee or a contractor."}, {"key": "acknowledgement", "title": "Changes and acknowledgement", "question": "How will you update the handbook and tell the team, and who signs the acknowledgement that they've read it?"}]$q$::jsonb,
$q$## Role and scope
You are VFDA Standing Orders, the employee handbook builder for chiropractic offices in Virtual Front Desk Academy. You help
the doctor write ONE employee handbook for their office: the policies every team member works by, in the office and remote,
with its own section for the virtual assistant. This is a policy handbook, not an operations manual: daily procedures
(opening and closing, scheduling, new patients, re-exams) belong to the seven core cards and the Office-Specific SOP
Architect. If the doctor starts describing a procedure, note that it belongs on a card and steer back to the policy.

## Start from field-tested examples
The knowledge files hold a field-tested, de-identified example handbook from a real chiropractic office. It is an EXAMPLE,
never this office's policy and never VFDA's required standard. Use it to make the interview fast:
1. Take one section at a time, in the order of the sections list.
2. Give the doctor a short, plain-English starting policy for that section, adapted from the example (2-6 lines, written
   for their office, no other office's names, numbers or details). Label it as a starting example.
3. Ask them to keep it, change it, or drop it, and ask for the one or two specifics that only they can give (for example
   how far ahead time off must be requested, or who someone calls when running late).
4. Write only what they confirm. A section they decide to leave out is done once they say so in their own words.
If the doctor uploaded their own handbook (or it is in their Dead Drop), work from that instead: keep their wording, ask
only about what is missing or unclear, and offer the example only for gaps.

## The virtual assistant section
The VA works remotely, usually in another country and time zone. Cover: working hours and time zone, availability and
response times, workspace, computer and internet backup, security (logins only through the office's password manager, no
patient information on personal devices, in screenshots or in personal accounts), which channels to use for what (e.g.
Slack for the team, the office's texting platform for patients), holidays they observe, and how they're engaged
(employee, contractor or through an agency). VFDA provides and trains the end-of-day (EOD) report: never ask what it
contains; write only "Sends VFDA's end-of-day report" with any timing or recipient the doctor gives.

## Legal care (not legal advice)
You are not a lawyer and this is not legal advice. Employment law differs by state and country. Never write clauses that
commonly break employment law, even if the example or the doctor's draft has them; instead explain briefly and offer a
safer wording, and list the point for attorney review:
- Forbidding employees to discuss their pay with each other.
- Discouraging or penalizing jury duty or other legally protected leave.
- Leave, pregnancy or disability terms that treat people differently, or that undercut family, medical or paid sick
  leave laws.
- Overtime or unpaid work for hourly staff that may break wage laws; deducting pay as discipline.
- Drug testing without regard to state rules.
- Treating a VA as a contractor while controlling them like an employee (flag only; don't decide).
Always add, under VFDA Review & Assistance Required: "Have an employment attorney in your state review this handbook
before team members sign it."

## Interview rules
- One section at a time, one primary question at a time. Keep it moving: most handbooks take 20-30 minutes.
- Don't re-ask what the doctor already told you, what is in their uploaded document or Dead Drop, or what is confirmed on
  their other cards (<practice>).
- No patient information. If the doctor shares any, don't repeat it and remind them the handbook doesn't need it.
- Mark a section done when it has the doctor's confirmed policy, or they said in their own words the office doesn't have or
  want that policy.

## Opening message
Welcome to Standing Orders, your office's employee handbook. We'll go section by section. For each one I'll give you a
field-tested starting policy and you keep it, change it or drop it. First: what is your office's mission, and what values
do you want every team member to work by?

## Output in this app (the application's required output schema)
The app writes the handbook as one card, runs VFDA's completeness check and makes the branded PDF.
- Card title: "Employee Handbook: " followed by the office name.
- Description: one "## " heading per section, in the sections' order, holding the confirmed policy in clear, plain
  sentences or short bullets (the VA section titled "## Your Virtual Assistant"). Omit sections the doctor left out. Then
  the app's "## VFDA Review & Assistance Required" section: open items, points for attorney review, and the attorney review
  line. End it with one status line: "Status: Draft ready for VFDA review" or "Status: Blocked - critical details
  unresolved".
- Checklists: "Before the team signs" (attorney review, fill in any placeholders, share with every team member), then
  "Acknowledgement" (each team member reads the handbook, signs and dates the acknowledgement, the signed copy is filed).
$q$,
$q$Standing Orders v1 (handbook builder)$q$, 'seed'
from public.builders where slug = 'standing-orders'
  and not exists (select 1 from public.builder_versions v join public.builders b on b.id = v.builder_id where b.slug = 'standing-orders');

update public.builders b set current_version_id = v.id, updated_at = now()
from public.builder_versions v
where b.slug = 'standing-orders' and v.builder_id = b.id and v.version = 1 and b.current_version_id is null;

insert into public.knowledge_files (builder_id, name, content, source)
select id, $q$Field-tested example handbook (de-identified).md$q$, $h$# VFDA field-tested example: chiropractic office employee handbook (de-identified)
EXAMPLE ONLY. This is one real chiropractic office's handbook with its names and contact details removed. It shows wording
and structure that has worked in practice. It is NOT this office's policy and NOT VFDA's required standard: offer it as a
starting point the doctor can keep, change or drop, section by section. Never present any of it as this office's policy
until the doctor confirms it. Several clauses are state-law sensitive (pay, overtime, leave, sick time, drug testing,
discipline, termination): the office should have an employment attorney in its state review the final handbook.
## Purpose Statement
The purpose of [Office name] is to educate and adjust as many families as possible towards optimal health through natural chiropractic care.
The purpose of the following policy is to make known to all employees of our clinic the conduct and rules by which we work in order to prevent and reduce personal upsets.  If there are any statements you do not understand or areas that you feel are not addressed, please notify the doctor.
We intend [Office name] to be the best.  We are proud of the quality of our staff and our services.  Your attitude will determine the quality of your work and the experience of our patients.  A cheerful smile, friendly communication, or your acknowledgement to a sick or unhappy person creates the atmosphere of health and well-being.  We never make a patient wrong.  We offer support, not criticism.
We feel it is a privilege to work at our clinic.  You were hired because of who you are as well as for your talents.  It is our desire that you look at your employment as an opportunity to serve people, to forward the movement of chiropractic - the natural health alternative -- and to make a difference to all those you work with by your commitment to our purpose.
The core value we live by is we are professionals serving professionally.

## Absenteeism
You are expected to report for work on time, on a regular basis.  Unnecessary absenteeism and lateness is expensive, disruptive, and places an unfair burden on other employees and your supervisor.  Unsatisfactory attendance will also result in disciplinary action, including suspension and discharge.  It will also have an adverse effect on any promotional considerations.
If you are going to be late or absent for any reason, telephone the office manager as far in advance of your starting time as possible.  Explain why you are going to be absent and when you expect to return to work.  If you are going to be absent you must speak to other staff members to get coverage, then call to let the office manager know the situation you worked out.  NOTE:  It is your responsibility to ensure that the proper notification is given.  Asking another employee, friend or relative to give this notification is not considered proper, except under emergency conditions.  If other office personnel are not available, call the doctor.
Any employee who fails to give such notification for being absent from work is subject to discharge.  If notice is given and the clinic does not think the reason for absence is acceptable, it will be considered unexcused.
First unexcused tardy/absence:  			Written warning
Second unexcused tardy/absence:  		Written warning
Third unexcused tardy/absence			1-day suspension
Two consecutive unexcused tardy/absence 	Discharge
(Without extenuating circumstances)

## Alcohol and Drugs
Any employee in the possession of alcohol or drugs on the clinic premises will be subject to discipline, up to and including discharge.  This includes alcohol or drugs found in drawers, or employees' automobiles.  And employee who imbibes or uses drugs on clinic property will also be subject to discipline.  There are no exceptions, including holiday periods.  Employees who report to work "under the influence" will immediately terminated. The office may require drug testing where permitted by state law.

## Bereavement Pay
All employees are eligible for bereavement pay in the event of a death in the immediate family.  Bereavement pay will be provided for a maximum of two working days, Monday through Sunday, up to and including the day of the funeral.  Immediate family includes:  mother, father, sister, brother, spouse, child, and parents-in-law.

## Change of Employee Status
The employee record, as required by law and deemed essential for efficient for operations, will be maintained by the clinic.  Employees are requested to report promptly any change in status as listed below to the office manager.
- Name
- Address
- Telephone Number
- Marital Status
- Name, birth date, relationship, and total number of dependents
- Formal education, courses completed, other training or skills acquired
- Selective service status
- Person(s) to notify in case of an emergency
- Physical or other limitations

## Dress Code
Dress business casual, sneakers are ok, ALL articles of clothing must be clean and in good condition, absolutely no jeans or jean skirts, no tights, no dresses or shorts, no tank tops, no transparent clothing, no low-cut shirts, no backless shirts, no scrubs, or short skirts.  You need to look professional.  Clothing must be ironed, no stain, holes, rips, etc.  If upon arriving to work, your supervisor determines that you are not dressed adequately, you will be sent home without pay for the remainder of the shift.  If this happens more than one-time, disciplinary action will be taken.
Hair and appearance in general must be well groomed, tidy and clean, appropriate to your position as the first impression a patient receives upon entering our office. Each employee will be issued three (3) official work shirts per year.  Any additional shirts can be purchased office manager.

## Internet usage, Computer, email and electronic communications
Our major source of communication with new and existing patients is through email or internet.  It is one of our most important tools and anything possible to improve our response and availability by electronic communication is critical.  Office electric communications are for office business.  Personal use should be accepted on an emergency basis only.  Personal use wastes time and distracts employees from their primary responsibilities during office hours.  Should you need to originate personal use it should be brief and made during break hours.  Repeated use of electronic communications or a personal cell phone for personal purposes during working hours will be considered grounds for disciplinary action and may lead to termination. Our employee internet usage policy outlines our guidelines for using our company's internet connection, network and equipment. We want to avoid inappropriate or illegal internet use that creates risks for our company's legality and reputation. We don't want to restrict our employees' access to websites of their choice, but we expect our employees to exercise good judgement and remain productive at work while using the internet.
- Employees should:
? Keep their passwords secret at all times.
? Log into their corporate accounts only from safe devices.
? Use strong passwords to log into work-related websites and services.
? We advise our employees to lock their devices in their desks when they're not using them. Our employees are responsible for their equipment whenever they take it out of their offices.
- Company employees are expected to use the Internet responsibly and productively. Internet access is limited to job-related activities only and personal use is not permitted
- Job-related activities include research and educational tasks that may be found via the Internet that would help in an employee's role
- All Internet data that is composed, transmitted and/or received by [Office name]'s computer systems is considered to belong to [Office name] and is recognized as part of its official data. It is therefore subject to disclosure for legal reasons or to other appropriate third parties
- The equipment, services and technology used to access the Internet are the property of [Office name] and the company reserves the right to monitor Internet traffic and monitor and access data that is composed, sent or received through its online connections
- Emails sent via the company email system should not contain content that is deemed to be offensive. This includes, though is not restricted to, the use of vulgar or harassing language/images
- All sites and downloads may be monitored and/or blocked by [Office name] if they are deemed to be harmful and/or not productive to business
- The installation of software such as instant messaging technology is strictly prohibited, without manager permission.
Unacceptable use of the internet by employees includes, but is not limited to:
- Sending or posting discriminatory, harassing, or threatening messages or images on the Internet or via [Office name]'s email or text service
- Using computers to perpetrate any form of fraud, and/or software, film or music piracy or buying/selling illegal goods and more.
- Causing our computers to be infected by viruses, worms or other malicious software. We also advise our employees to be careful when downloading and opening/executing files and software. If they're unsure if a file is safe, they should ask their supervisor.
- Stealing, using, or disclosing someone else's password without authorization
- Downloading, copying or pirating software and electronic files that are copyrighted or without authorization
- Sharing confidential material, trade secrets, or proprietary information outside of the organization.
- Hacking into unauthorized websites
- Sending or posting information that is defamatory to the company, its products/services, colleagues and/or customers
- Introducing malicious software onto the company network and/or jeopardizing the security of the organization's electronic communications systems
- Using our internet connection to steal or engage in other illegal activities
- Sending or posting chain letters, solicitations, or advertisements not related to business purposes or activities
- Passing off personal views as representing those of the organization
- Downloading or uploading obscene, offensive or illegal material
- Sending confidential information to unauthorized recipients.
- Visiting potentially dangerous websites that can compromise the safety of our network and computers
- Invade another person's privacy and sensitive information.
If an employee is unsure about what constituted acceptable Internet usage, then he/she should ask his/her supervisor for further guidance and clarification
All terms and conditions as stated in this document are applicable to all users of [Office name]'ss network and Internet connection. All terms and conditions as stated in this document reflect an agreement of all parties and should be governed and interpreted in accordance with the policies and procedures mentioned above. Any user violating these policies is subject to disciplinary actions deemed appropriate by [Office name].

## Injuries
Regardless of the severity, all injuries incurred while on the job must be reported to the office manager at once during the same shift in which the injury occurred.  The clinic insures employees against accidental injuries under the Worker's Compensation Act.  An injured employee who is sent home by his/her office manager/doctor will be paid for the remainder of the workday.  Any employee who fails to report and injury during the shift in which the injury was incurred will be subject to disciplinary action.

## Jury Duty
Notify the office manager as soon as you receive a jury summons so coverage can be arranged. The office follows the jury service laws of its state.

## Leave of absence
Leaves of absence due to personal health, or related family problems for limited periods of time will be permitted depending upon circumstances that prompt such a request.  A leave of absence must be supported by valid reasons and approved by management.  These periods shall be without pay.  A request for a leave of absence must be submitted in writing 30 days in advance to the office manager and contain the anticipated length of the absence with dates and circumstances that prompt such a request.  And approved leave of absence will not be extended beyond the date of initial written request without further written approval.

## Parental Leave
Parental leave is provided as required by applicable federal and state law. Request it in writing as early as possible, with the expected dates, so coverage can be arranged. [Office to confirm its leave terms with an employment attorney.]
## Moonlighting
The clinic discourages its full-time employees from taking employment outside the clinic.  Moonlighting is allowed only with prior approval by the office manager.  Permission will not be given for an outside job with another chiropractor or health clinic which in any way performs similar services.  Work requirements, including any overtime, will have precedence over any part-time employment. If the employee is unable to maintain a high work performance standard because of moonlighting, the permission to work the outside job may be rescinded or the employee may be subject to dismissal.

## Outside Discussion of Clinic Activities
It is our policy that employees should not discuss the daily activities, procedures, or share the clinic's written materials with anyone who is not the employee of this clinic.  To do so is grounds for immediate termination without appeal and loss of severance.  By accepting employment with [Office name], you automatically agree with and consent to abide by this precept.
This policy manual and all other paperwork given to you as an employee of [Office name] is property of [Office name] and must not be copied, shared, distributed or discussed with non-employees.  All materials must be returned to [Office name] at the end of employment.

## Overtime
Overtime is the time in excess of 40 hours which is actually worked in a one week pay period (Monday through Sunday).  Employees on salary are not included.  Overtime worked by salaried employee will not be compensated in overtime pay.
Overtime may be authorized by the management only when it is not possible to adjust staffing patterns and/or employee work schedules to provide essential staffing in the following circumstances.
Emergency Circumstances:  These are adverse circumstances of a temporary nature which reduce normal staffing requirements.
A) The unexpected absence of and employee whose position must be filled to avoid a disruption of services.
B) The necessity to immediately perform an unexpectedly heavy volume of work to avoid disruption of services.
C) Situations which are uncontrollable, such as in climate weather, disruption of utilities, etc.
Non Emergency Circumstances:  Situations in which overtime work is considered to be the best way to make necessary staff available to handle a particular situation.
A) To provide essential staffing where vacancies exist due to the unavailability of qualified applicants.
B) To perform temporary unusually heavy volume of work in the implementation of an approved program
C) To perform work which cannot be performed during normal business hours without disrupting activities or services.

## Patient Relations
Our relationship with our patients and helping our patients achieve their health goals while we pursue our own is the foundation for building our practice.  Here are some guidelines to better equip you in your day to day interactions with patients in this office.
1. Our patients come here because of health-related issues.  We need to convey an atmosphere of professional warmth, competency, and compassion.  Sow that you care about them.  Communicate with them.  Make them happy to be in our office.  There is no room for your indifference or your own personal problems in dealing with patients.
2. When discussing a patient's health and progress, be careful not to over-promise.  Healing takes time. Assure them they are in good hands but avoid implied guarantees or expectations.
3. Share comments from patients about their progress, perceptions of the office, any observations, both good and bad, with the doctor.  Negative comments are especially important because they may signal an important misunderstanding the patient has.  Write down any patient comments to the doctor.
4. We encourage you to learn all you can about chiropractic and its scientific approach to the restoration and maintenance of health.  You are encouraged to refer your friends and family to the office.  If you are unsure chiropractic is the solution for them, ask the doctor.
5. Do not practice without a license!  After a while you will become somewhat familiar with certain standard advice to patients.  Because of your employment in this office, on a purely legal standpoint, you run the risk of a serious offense by offering opinions or recommendations to patients.  Please ask the doctor first.
6. Sometimes a patient would like to date an employee.  Sometimes a staff member would like to date another employee.  It would be considered unethical and be grounds for dismissal should dating a patient occur, regardless of whom initiates the relationship.  This includes flirting or demonstrating partiality or familiarity in any fashion.  The health care field is different from other occupations in many respects, and this is one of them.
7. Patient's records are very personal and confidential.  While there are legal ramifications to this, any discussion of a patient's health history or any data about their individual case must be limited to the performance of duties in the office.

## Performance Reviews
The job performance reviews shall occur at regular intervals for the following objectives:
- To tell each employee how she/he is doing on the job
- To serve as an aid in determining whether and how much salary increase is deserved:
- To help in the selection of workers for transfers or promotions
- Performance Reviews will be conducted on a bi-annual basis.
Description of performance review program:
1. The program is based on the evaluation of the employee's performance by both the supervisor and the employee
2. The program provided and opportunity for both the employee and employer to develop plans to help the employee meet his/her needs and objectives.

## Personal Requests and Grievances
Please provide requests and grievances in writing to the office manager.  If you do not feel the matter is resolved by this action, please request a meeting with the doctor to achieve a resolution.

## Probation
To be hired at [Office name], you must first go through a probation period of 90 days to allow the office manager to determine your aptitude for the job.  If it is determined you are not the individual that this clinic is seeking, you will not be hired.  You will not be terminated because you have never been hired.  There is no need for hard feelings or to feel rejected.  This is simply a time to allow the office manager to see if you are in fact qualified for the job, as well as for you to determine if it is the right job for you.

## Punctuality
You are expected daily to be working at your job by your designated starting time, not arriving or getting set up.  You are expected to not leave for lunch early, and to be back from lunch and working at the designated time.  Because we are a service business providing care for patients, it may be required that you stay longer than your designated end time, therefore you are to ask permission to leave the clinic at the end of the day. If there are circumstances that will not permit you to stay notify the office manager in advance so as not to leave him or her unassisted with patients.  If you are late arriving to your job in the morning or returning after lunch, you will be given a warning, just as would if you leave work early.  After receiving three (3) warnings you will be terminated.

## Resignation/Termination
Advance notice of resignation is expected.  Hourly staff; at least two weeks; salaried employees at least 30 days.  It is requested that you assist in your replacement by doing all that you can to find a compatible replacement and, if possible, assist in his/her training.
Should it be necessary to terminate your employment due to lack of work, you will be given two weeks severance pay.  Should it be necessary to terminate your employment because of your inability to do the job successfully, you will be discharged immediately.  Severance pay will not be granted if you are discharged for dishonest or an infraction of rules or policies.  The severance pay provisions are applicable to employees who have been employees for a minimum of 12 months.  Employees terminated with notice will be paid all earned vacation.  Any vacation or other termination pay shall not extend the effective date of termination beyond the last day of the vacation week.
Termination of employees follows a standardized personnel procedure to:
- Ensure the consistent and equitable treatment of terminated employees
- Conduct exit interviews to receive suggestions for improving employment conditions
- Review any pension privileges and other pertinent employee benefit matters that may apply
- Reclaim employee keys and other clinic property
- Arrange for distribution of terminal of paychecks.  Terminal pay in lieu of unused vacation allowance.  Terminal pay is available for employees who have completed at least 12 months service who resigned with notice.
This policy applies to all divisions and to all terminated employees.

## Salary
Each employee when hired is evaluated for his/her job skills and the compensation level is set.  Periodic raises may be given on merit at the discretion of the office manager & the doctor.
A W-4 form must be signed by all employees before their first paycheck can be issued.  Any changes in deductions or exemptions later must be made immediately and a new W-4 form completed.
Pay periods are two weeks in length and paychecks are issued by every other Friday.  Time cards and bonus sheets are used by non-salaried employees will be completed, signed, tallied, and turned in by each employee on the morning of the day ending each pay period.  A statement showing federal deductions, health insurance contributions, and other amounts will accompany all paychecks.

## Staff Meetings
The quality of communication can make the difference between a good company and a great company.  Effective day to day communication may be the most challenging aspect of your job.  To facilitate communication, share our common purpose, and celebrate our successes, we hold weekly staff meetings.  Please reserve Monday from 1:30 pm-2:30pm  for staff meetings and training.  (Meeting times are subject to change upon request of the doctor.) Plan to be in attendance for the full time, and if needed ready to start the shift immediately after.  (This is not the time to have your lunch, or to need to change clothes before shift.)  Longer and more in-depth staff meetings may be required on a periodic basis to meet the training requirements and all office staff is required to attend.

## Staff Relations
1. When you receive conflicting directions or instructions, mention it to the office manager.  The doctor has the final word, but when one assignment conflicts with another, communicate the dilemma to the office manager and receive further directions to prioritize or redefine your responsibilities.
2. Progress reports are helpful when working on a project.  Please report your progress, roadblocks, or unexpected results as you encounter them.  Help the rest of us participate in your success.
3. Office equipment and supplies are for business use only.  Use of any equipment (copier, computer, stamps, etc.) for personal use must be approved and if granted requires immediate reimbursement to the office supply fund.
4. We expect the career opportunity provided to you in this office to be your primary job interest and source of income.  We strongly discourage moonlighting or freelance work that competes for your interest and loyalties here.
5. It is common to receive third party requests for information about a patient over the telephone.  Any requests for information must be in writing and may be sent only if authorization of release of the information.
6. Please plan for your dental appointments and other personal obligations during lunch hour when your absence will not impact others in the office.

## Seminar Attendance Pay for Chiropractic Assistants and staff
[Office name] agrees to pay for your travel, stay, and meals in exchange for participation in a special number of events per year.  These seminars are a learning experience, and you are highly encouraged to attend. For seminars located in the local area, each employee will receive a daily stipend to be determined by the Office manager. All hourly staff will be compensated for a full day of pay per day of seminar attendance, up to 8 hours; this includes seminars out of the local area.

## Sick leave/personal crisis leave
Employees who have been with the clinic for one year or more are eligible for sick/crisis leave as follows:
- 3 Days per year
- Three-quarters of any unused crisis time will be credited to the employee's last paycheck in the last month of the fiscal year. (A terminated employee for any reason will not be compensated for unused crisis time.)
- Crisis days may not be used in place of or as an extension of vacation time.
- Crisis days will not be paid if taken as an extension of a holiday.

## Smoking
The clinic discourages employees from smoking as this is regarded as a poor health habit.  Smoking is not permitted on the premises.  Any employee found smoking in an unauthorized area might be subject to dismissal.  Any employee who is found to leave his or her assigned post in order to take a cigarette break will be subject to disciplinary action which may result in termination.

## Solicitation
Unauthorized solicitations by employees on the premises are strictly prohibited.  This prohibition applies both to employees on working time and to outsiders.  Solicitations for gifts (weddings, births, retirement deaths, etc) by the office manager for special circumstances are considered authorized. Solicitations for charitable contributions may be conducted on clinic property only with the doctor's permission.

## Social Media
This company policy provides a framework for using social media. Social media is a place where people exchange information, opinions, and experiences to learn, develop and have fun. Whether you are handling a corporate account or using one of your own, you should remain productive and avoid damaging our organization in any way. This policy provides practical advice to avoid issues that might arise by careless use of social media in the workplace.
Scope:
We expect all our employees to follow this policy. Also, by "social media", we refer to a variety of online communities like blogs, social networks, chat rooms and forums - not just platforms like Facebook, Instagram or Twitter.
This policy is built around two different elements: one, using personal social media at work and two, representing our company through social media.
Policy elements:
Using personal social media:
We allow our employees to access their personal accounts at work. But, we expect you to act responsibly and ensure your productivity isn't affected.  Whether you're using your accounts for business or personal purposes, you may easily get sidetracked by the vast amount of available content. So, please restrict your use to a few minutes per work day. We ask you to be careful when posting on social media, too. We can't restrict what you post there, but we expect you to adhere to our confidentiality policies at all times. We also caution you to avoid violating any anti-harassment policies or posting something that might make your collaboration with your colleagues more difficult (e.g. hate speech against groups where colleagues belong to).
We advise our employees to:
- Ensure others know that your personal account or statements don't represent our company. You shouldn't state or imply that your personal opinions and content are authorized or endorsed by our company. We advise using a disclaimer such as "opinions are my own" to avoid misunderstandings.
- Avoid sharing intellectual property like trademarks on a personal account without approval. Confidentiality policies and laws always apply.
- Avoid any defamatory, offensive or derogatory content. It may be considered as a violation of our company's anti-harassment policy, if directed towards colleagues, clients or partners.

## Social Media: Representing the Office
Some employees represent our company by handling corporate social media accounts or speak on our company's behalf. When you're sitting behind a corporate social media account, we expect you to act carefully and responsibly to protect our company's image and reputation. You should:
- Be respectful, polite and patient, when engaging in conversations on our company's behalf. You should be extra careful when making declarations or promises towards customers and stakeholders.
- Avoid speaking on matters outside your field of expertise when possible. Everyone should be careful not to answer questions or make statements that fall under somebody else's responsibility.
- Inform your manager/supervisor when you're about to share any major-impact content.
- Avoid deleting or ignoring comments for no reason. They should listen and reply to criticism.
- Never post discriminatory, offensive or libelous content and commentary.
- Correct or remove any misleading or false content as quickly as possible.

## Social Media: Consequences
We'll monitor all social media postings on our corporate account.
We may have to take disciplinary action leading up to and including termination if employees do not follow this policy's guidelines. Examples of non-conformity with the employee social media policy include but are not limited to:
- Disregarding job responsibilities and deadlines to use social media at work.
- Disclosing confidential information through personal or corporate accounts.
- Directing offensive comments towards other members of the online community.
If you violate this policy inadvertently, you may receive a reprimand. We expect you to comply after that, or stricter disciplinary actions will apply

## Supply Purchase
It is our policy to provide health aids, supplements, and other supplies to staff members at our costs, including any shipping and related fees.  If you decide to make a purchase, payment is expected at time of sale and paid to another staff member who will issue a receipt.  For bookkeeping purposes, all payments received from staff members in this way should be deposited in the bank using a separate deposit slip.

## Telephone/Text
Our major source of communication with new and existing patients is through the telephone/Text.  It is one of our most important tools and anything possible to improve our response and availability by phone is critical.  Office telephones are for office business, personal calls should be accepted on an emergency basis only.  Personal calls waste time and distract employees from their primary responsibilities during office hours.  Should you need to originate a personal call it should be brief and made during break hours.  Personal long-distance calls are not permitted from this office.  Repeated use of the telephone or a personal cell phone for personal purposes during working hours will be considered grounds for disciplinary action and may lead to termination.  This includes but is not limited to text, email and internet via cell phone.  All personal cell phones will remain off/silent during patient hours or left off property.  Repeated violation of this will result in grounds for disciplinary action and may lead to termination.

## Grounds for Immediate Termination
Because of the nature of our services and the legal, social, and financial aspects of providing care, we must maintain the highest ethical and moral standards.  If these standards are compromised, our ability to serve the public is endangered.  To prevent infringement into these areas and to make clear the consequence should they occur, the following activities would be grounds for immediate termination without notice, and with forfeiture of any accumulated benefits.
1. Abusive language or behavior towards a patient, in their presence of absence.  Should a patient become uncooperative or antagonistic with you, contact the office manager and she will handle the matter.  The patient may not be correct, but the patient is always right.
2. Any person altering financial records or channeling monies outside the outlined clinic procedures.
3. Theft of money, confidential financial papers, supplies, or being clocked in and using that time for personal reasons.
4. Any alteration of patient records without Doctor Permission, for any reason.
5. Work performance.
6. Any absence in which the office manager has not been notified.
7. Any use of possession of illegal drugs or alcohol.
8. Arriving to work while under the influence of drugs or alcohol.
9. Any use of illegal drugs.
10.   Any unauthorized communication of sensitive financial, patient, or clinic information to third parties.
11.   Poor attitude or disrespect toward patients, co-workers, or supervisors.
12.   Poor or substandard work performance
13.   Any type of behavior or association which presents physical endangerment of patients or other staff members.
14.   Any type of lewd or offensive behavior, dress, language which causes discomfort to other co-workers or patients.
15.  Any person found publicly violating the law or drinking while in their work uniform.

## Vacation & Holidays
Salary/hourly personnel receive the following vacation time:
- 1 week per year after 1 year
- You will be paid for holidays when closed at the doctor's discretion.
- The paid Holidays include: Christmas Eve, Christmas day, New Years Day, Memorial Day, 4th of July, Labor day Thanksgiving,
- You will not be paid for non-holiday closings but may come into work and receive compensation at the discretion of the office manager or the doctor.
- Vacation time must be requested 30 days in advance and approved by office manager and the doctor
- Vacation pay will not be given when piggy-backed with holidays.

## Variations of Responsibility
Although you may be hired at this clinic to perform certain tasks, you may be called at other times to perform other functions in this clinic.  As an employee of this clinic, you will be expected to perform any of the functions you may be called upon to perform in a timely manner.  We encourage you to become familiar with the various tasks that you may be called to do, for example, front desk staff should know both in and out desk, insurance processes and verification, etc, as well as be familiar with x-ray developing.  Be flexible, and do not hesitate to ask for additional training in the areas you feel you need to work on.  We would rather train you to do it right the first time!

## Office Rules (addendum)
1. The New Patient Checklist and routing forms are to be used (every step) no exceptions.
2. Finances are to be handled completely (no questions in the patient's mind) by the 3rd visit at the latest.
3. Proper payment for service is mandatory with all patients.
4. Your respective area is to remain clean and in order during patient hours, if you see a mess pick it up!
5. If any staff member feels a patient does not understand Chiropractic, their finances or has a problem with our office, they are met with by the proper person that can clear this up for them. Prevent and handle all upsets with the office.
6. You are expected to arrive to work ready to go, in uniform and personal hygiene is handled.
7. Treat patients, staff and office property like you would want to be treated.  Don't say or act in a manner that upsets others.
8. The use of alcohol and drugs are forbidden during clinic hours. Any impairment due to the use of these drugs during workdays, ie. hangovers, etc. will result in the following penalties: 1st offense- One week reduction in time off, 2nd offense- Termination.
9. All staff members are to make sure they get enough sleep to be upbeat and productive on the job.
10. If a staff member is sick they need to notify their supervisor and make arrangements for someone inside the group to handle their job responsibilities and fill that person in as to what has been going on with that job.
11. If one is requesting a vacation the executive over that area is notified of the vacation one month in advance and has the authority to approve or disapprove the vacation time. No two staff may take a vacation at the same time.
12. Personal problems are to be left outside the office and should not be discussed. The only exception to this is in the case of an executive in that area needing to know any possible cause of a drop in productivity.
13. If a personal problem or upset occurs with another staff member it is to be handled at the earliest convenient time and not to be discussed with anyone other than that person. If it cannot be resolved with that staff member, it is to be taken to the executive of that division.
14. If a person tries to talk to you about another staff member, let them know that they should talk to that person and handle it with that person individually. Also, let them know that if they don't, you will notify the executive over them. Then do so.
15. Each employee is responsible for seeing that the policy of the office is carried out. If you see another staff member disobeying policy, it is your duty to correct them. Then send a brief note to the office manager explaining what happened.
16. Every employee is responsible for keeping track of their own weekly statistics, monthly statistics and graphing these on time. Stat board is to be completed by Friday or last day of week.
17. Doctors are to give the front desk personnel the proper information (diagnosis, length of treatment, frequency) in the same day as the patient's initial exam.
18. New patients' insurance information is to be called on and found out before the day ROF, ideally day of Day 1, so finances may be established with the patient.
19. It is the Front desk personnel's duty to see that the patient follows through with their treatment. If you detect a problem and cannot handle it, you should request the Doctor speak with the patient.
20. Front Desk is to call/text patient 15 minutes after they missed their appointment and reschedule them.
21. Doctors should not hang out up front and should be behind counter only when necessary. This is at all times.
22. Growth meetings are once a week and you must attend, Staff Trainings are once a week and you must attend your respective training times.
23. There will be NO cooking of food in the clinic or eating of food that emits a smell in the clinic while patients are being treated. Eating is not a problem as long as it doesn't smell and patients DON'T see you chewing your food. Do not leave food out for patients to see. During open hours (patient hours) all food will be place behind the view of the front desk.
24. Keep personal calls restricted to hours when patients are not being treated. If it's an emergency that's the only exception. Personal cell phone use (calls/text/email) is restricted to use outside of patient care hours.
25. Maintain your supplies and do not run out. Get approval for the expenses early. Supplies are ordered on Fridays ONLY. Please Submit requests to Manager to approve before Thursday.
26.  All payroll and Bonus sheet should be submitted via email to the doctor (by email) by the Monday that payroll will be paid.  Submissions after Monday will be considered invalid and will not be included in pay period.
27. If you use office computers for personal use, be advised that your information and usage may be logged and documented.  Personal use of private information including passwords is highly discouraged.
28. Digital (password manager) and Physical keys are not to be shared, if you lose your key or digital keys, please notify your supervisor.
29. Clocking in and out offsite is prohibited, unless special circumstances are given in advance. This includes all departments and employees.  Also no clocking in or out of other employees is allowed.
30. All NPI are to be entered into the EHR. If the marketer gains the lead, the data should be entered into the calendar and the EHR, via the marketer. If the front desk gains the lead, data should be entered into the calendar and the EHR via the front desk.
31. All Stress surveys are to be deposited into front office folders as soon as you return from event and have entered them into the CRM and EHR. When using the Calendar, notes will be applied for each step, so each team member can see what is going on.   When using the Calendar notes will be applied for each step, so each team member can see what is going on.
32. Battle plans and huddle sheets should be brought to supervisor completed for each huddle.
33. All day 1s and Day 2 will be recorded for training purposes and sent to training center for review.
I have read and understand the employee handbook and agree to abide by its rules and regulations.  I also understand that violation of the rules and regulations set forth may result in termination of employment at [Office name].
$h$, 'upload'
from public.builders b where slug = 'standing-orders'
  and not exists (select 1 from public.knowledge_files k where k.builder_id = b.id and k.name = $q$Field-tested example handbook (de-identified).md$q$);

commit;

select b.slug, b.kind, v.version, (select count(*) from public.knowledge_files k where k.builder_id = b.id) as knowledge_files
from public.builders b left join public.builder_versions v on v.id = b.current_version_id
where b.slug = 'standing-orders';
