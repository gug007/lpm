import { SectionHeader } from "@/components/section-header";

const POINTS = [
  {
    title: "A Chrome profile per project",
    body: "lpm runs your installed Chrome, Chromium, Edge or Brave on a profile of its own under ~/.lpm/browser. The project's duplicates and worktrees share it, so a site signed in once is signed in for every agent working on that project.",
  },
  {
    title: "No passwords inside the browser",
    body: "Chrome's own password saving and autofill are off in that profile, so Chrome never fills a password into a page an agent is reading. lpm's saved logins, typed where no agent is connected, are the only way in.",
  },
  {
    title: "Starts when an agent connects",
    body: "The first connection opens it, and one an agent started closes after 10 idle minutes. Sign-ins stay in the profile, and the address stays the same across restarts, so an MCP config can keep it.",
  },
  {
    title: "Or your own Chrome, fenced off",
    body: "Switch a project to My Chrome and agents work in your own profile through the lpm extension, in a window and tab group of their own. They can't see or use your other tabs.",
  },
];

const SETUP = [
  { comment: "# Playwright MCP", line: 'npx @playwright/mcp@latest --cdp-endpoint "$LPM_BROWSER"' },
  { comment: "# Chrome DevTools MCP", line: 'npx chrome-devtools-mcp@latest --browserUrl "$LPM_BROWSER"' },
  { comment: "# Playwright, in your own scripts", line: "chromium.connectOverCDP(process.env.LPM_BROWSER)" },
];

export default function AgentBrowser() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="The agent browser"
          title="A browser for the project's agents, not your everyday Chrome"
          description="Agents get the sites you chose for the project. Your personal email, bank and browsing history stay in the browser you use."
        />
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <ul className="min-w-0 space-y-6">
            {POINTS.map(({ title, body }) => (
              <li key={title}>
                <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
              </li>
            ))}
          </ul>
          <figure className="min-w-0">
            <pre
              aria-label="Connecting a browser tool to the agent browser"
              className="overflow-x-auto rounded-xl bg-[#161616] px-4 py-3.5 font-mono text-[12px] leading-[1.75] text-[#e5e5e5] shadow-xl shadow-gray-200/60 ring-1 ring-black/5 dark:shadow-black/40 dark:ring-white/10"
            >
              {SETUP.map(({ comment, line }, i) => (
                <span key={comment} className={`block ${i > 0 ? "mt-3" : ""}`}>
                  <span className="block text-[#8a8a8a]">{comment}</span>
                  {line}
                </span>
              ))}
            </pre>
            <figcaption className="mt-3 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
              Every terminal and automation lpm starts has <code className="font-mono text-[12px]">LPM_BROWSER</code>{" "}
              set to the project&apos;s browser. You rarely type these: the lpm skill tells Claude Code and Codex to
              connect their browser tool there instead of starting a signed-out browser of their own.
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
