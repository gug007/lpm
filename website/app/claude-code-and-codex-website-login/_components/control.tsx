import { SectionHeader } from "@/components/section-header";

const CONTROLS = [
  {
    title: "Activity",
    body: "Every sign-in is listed with who did it, Claude or Codex, and how: approved on this computer, on your phone, with Touch ID, or by an Always login. Passwords and codes are never written there.",
  },
  {
    title: "An hourly check",
    body: "While a project's agent browser is open, lpm looks at each site its agents use about once an hour and tells you when one has signed them out, before an agent runs into it.",
  },
  {
    title: "Stop and sign out everywhere",
    body: "One button closes every agent browser, signs every agent profile out of every site, and puts every Always login back on Ask. Your own Chrome keeps its sign-ins.",
  },
  {
    title: "Per project, shared when you say",
    body: "A login belongs to the project that saved it, with its duplicates and worktrees. Share it with the projects you pick, or with all of them. Removing a project removes its logins.",
  },
];

const STORAGE = [
  "Saved logins are encrypted with AES-256-GCM in ~/.lpm/sites, under a key in the macOS Keychain or Windows Credential Manager, or an owner-only key file on Linux.",
  "That key never leaves your computer: it isn't synced, and passwords are never sent to your phone. The phone only answers the card.",
  "Import from Chrome reads the passwords file you export from Chrome's Password Manager, and saves only the logins you tick. lpm never opens Chrome's own password store.",
];

const LIMITS = [
  "The site itself gets the password, as it does when you sign in.",
  "Once an agent is signed in, it can do on that site what you can. Save logins only for accounts you'd let an agent use, and keep Ask or Touch ID on email and money.",
  "A program running as you on your computer can reach the same files lpm can.",
];

function Points({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-2.5">
      {items.map((text) => (
        <li key={text} className="flex gap-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          <span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-gray-400 dark:bg-gray-500" />
          {text}
        </li>
      ))}
    </ul>
  );
}

export default function Control() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Stay in control"
          title="See every sign-in, and stop them all at once"
          description="Browser & Sign-ins shows each site the project's agents can reach, whether it's signed in right now, and who signed in last."
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {CONTROLS.map(({ title, body }) => (
            <li key={title} className="rounded-2xl border border-gray-200 p-5 sm:p-6 dark:border-gray-800">
              <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 grid gap-8 rounded-2xl bg-gray-50/80 p-6 sm:p-8 md:grid-cols-2 dark:bg-white/[0.03]">
          <div>
            <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">Where your passwords live</h3>
            <Points items={STORAGE} />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">What it can&apos;t protect against</h3>
            <Points items={LIMITS} />
          </div>
        </div>
      </div>
    </section>
  );
}
