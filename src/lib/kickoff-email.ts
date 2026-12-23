// VFDA's Stage 5 kickoff email (the welcome email the doctor sends their VA on the day they hire). Dossier C-4 fills it
// in with the office's own details so the doctor can copy it and send it. The structure stays exactly as VFDA wrote it.
export const KICKOFF_EMAIL_SLUG = "s2-modules";
// Sections beyond VFDA's original kickoff email (Trello invite, the office computer, how we communicate, good to know)
// carry what the office set up in Mission 02, so the VA has it all on day one.

export const KICKOFF_EMAIL_TEMPLATE = `Subject: Welcome to Your First Day at [Your Office]

Hi [VA Name],

Welcome to the team! We're excited to have you join us at [Your Company Name] as our new Virtual Assistant. Your experience and attention to detail are exactly what we need to help the office run smoothly and efficiently.

Here's everything you need to know for your first day:

Start Time
Date: [Start Date]
Time: [Start Time, Time Zone]
(VFDA note: put the office hours here, and what times the VA will be scheduled.)

Lunch Break
Take a break between [Lunch Time Range] ([office time zone]).

First few days - Focus
Get familiar with our systems, SOPs, and tools. We'll provide access to everything you need for a smooth start.
You'll receive:
- Access to company documents and SOPs
- Overview of your main tasks
- A checklist to guide your first week

Next few days focus - Tasks
You'll begin tackling light training and role-specific activities, including:
- Reviewing Trello task cards
- Watching Loom video walkthroughs
- Shadowing common call or workflow scenarios

Weekly Training
We meet twice per week for live training.
Schedule: [Insert Days/Times with Time Zone]

You'll also submit a Daily Report with 3 key items:
- What you worked on
- What you're stuck on
- What you need help with
(VFDA note: insert the EOD Report Sheet so the VA gets used to it.)

Your Logins (Please check your inbox)
- 1Password or LastPass: Secure access to all logins (setup required)
- ScreenConnect: Remote desktop access (you'll set your password on first login)
- Slack: Our main communication channel (check for invite)
- Trello: Your training cards and daily tasks (check for invite)
- VOIP System: Download app + login (info sent separately)
(VFDA note: name the vault the VA's logins are in and the systems they'll find there.)

Connecting to the Office Computer
- Go to: [ScreenConnect web address]
- Username: [ScreenConnect username]
- Temporary password: [temporary password] (you'll set a new one on first login; save it in the password manager right away)
- Connect to: [computer name]
This temporary password is the only one we'll ever send by email. Every other login lives in the password manager. Never post a password or code in Slack, Trello, text or email.

How We Communicate
(VFDA note: list each Slack channel and what it's for, the VA's go-to person and backup, and the office's urgent rule.)
- Patient emergency on a call: tell the caller to hang up and call 911, then message us. Never wait for a reply first.
- No patient names or health details in shared channels, ever.

Good to Know
(VFDA note: days the office is closed, camera and dress for calls, and who greets the VA on day one. Leave out any the office didn't give.)

Your First Onboarding Meeting
Date/Time: [Insert Date & Time]
Meeting Link: [Insert Zoom/Meet Link]
We'll review your role, expectations, and give you space to ask questions.

If you need anything before we get started, feel free to reach out to us directly:
[Your Name]
[Email Address]
[Phone Number (optional)]

We're glad you're here and excited to build something amazing together.

Best,
[Your Name]
[Title]
[Company Name]`;

export type KickoffEmail = { subject: string; body: string; at: string };

// The latest welcome email saved in the C-4 debrief (an assistant message of kind "email" holding its JSON).
export function savedKickoffEmail(messages: { kind?: string; text: string }[]): KickoffEmail | null {
  const m = [...messages].reverse().find((x) => x.kind === "email");
  if (!m) return null;
  try {
    return JSON.parse(m.text) as KickoffEmail;
  } catch {
    return null;
  }
}

// The email never goes on the C-4 Trello card or its PDF: it stays in the app (C-4 page and Mission 03's
// "welcome email sent" step) as a Word file the doctor edits. Drops any welcome-email section the build wrote.
export function withoutEmailSection(description: string): string {
  const parts = description.split(/(?=^#{1,3} )/m);
  const kept = parts.filter((p) => !/^#{1,3} [^\n]*welcome email/i.test(p));
  if (kept.length === parts.length) return description;
  return `${kept.join("").trimEnd()}\n\n## Welcome email\nYour welcome email to your VA is in the VFDA app (Dossier C-4, and again at "Welcome email is sent" when you hire), as a Word file to edit and send.`;
}
