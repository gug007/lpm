import { SectionHeader } from "@/components/section-header";

const STEPS = [
  {
    title: "Save a login for the project",
    body: "Right-click the project, point to More and choose Browser & Sign-ins. Click Add login and type the site, username and password, or import the logins you want from Chrome. Each is kept encrypted on your computer, for that project's agents only.",
  },
  {
    title: "The agent works in the project's browser",
    body: "Claude Code and Codex browse in a Chrome of the project's own, through Playwright MCP, Chrome DevTools MCP or any tool that speaks the DevTools protocol. It stays signed in to what you signed in to there.",
  },
  {
    title: "Signed out? It runs lpm signin",
    body: "The lpm skill tells the agent to run lpm signin with the page and a short reason before it ever asks you for a password. Then it waits.",
  },
  {
    title: "You allow it, and lpm types it in",
    body: "A card on your computer and your phone names the agent, the site and the reason. Allow, and lpm fills the form where no agent is connected, code included. The agent hears “signed in”, reloads the page and carries on.",
  },
];

const TERMINAL = [
  { text: '$ lpm signin https://sentry.io/organizations/acme/issues/ --reason "Check the latest checkout crash"', tone: "command" },
  { text: "Waiting for the user to answer in lpm, on this computer or their phone…", tone: "muted" },
  { text: "lpm is signing in with the user's saved login…", tone: "muted" },
  { text: "Signed in to sentry.io. Reload the page and carry on.", tone: "ok" },
] as const;

const TONE = {
  command: "text-[#e5e5e5]",
  muted: "text-[#8a8a8a]",
  ok: "text-[#4ade80]",
};

export default function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 bg-gray-50/70 py-16 sm:py-20 dark:bg-white/[0.02]">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="How it works"
          title="How Claude Code and Codex sign in to a website with lpm"
          description="You save the login once. From then on an agent asks, you answer, and lpm does the typing."
        />
        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-300 text-xs font-semibold tabular-nums text-gray-700 dark:border-gray-700 dark:text-gray-300">
                {i + 1}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <figure className="mx-auto mt-12 max-w-3xl">
          <pre
            aria-label="What the agent sees in its terminal"
            className="overflow-x-auto rounded-xl bg-[#161616] px-4 py-3.5 font-mono text-[12px] leading-[1.7] shadow-xl shadow-gray-200/60 ring-1 ring-black/5 dark:shadow-black/40 dark:ring-white/10"
          >
            {TERMINAL.map((line) => (
              <span key={line.text} className={`block ${TONE[line.tone]}`}>
                {line.text}
              </span>
            ))}
          </pre>
          <figcaption className="mt-3 text-center text-[13px] text-gray-500 dark:text-gray-400">
            Everything the agent gets back from lpm signin: progress, then the outcome. No password and no code.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
