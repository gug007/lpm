import { SectionHeader } from "@/components/section-header";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { CLAUDE_IN_CHROME_FACTS, ONEPASSWORD_CLAUDE_FACTS, checkedLabel } from "@/lib/rival-facts";

type Way = { name: string; good: string; catch: string; ours?: boolean };

const WAYS: Way[] = [
  {
    name: "Paste the password into the chat",
    good: "Nothing to set up.",
    catch: "The password stays in the session file and goes to the model with every turn. Agents may refuse to type it anyway, and you paste a fresh code every time.",
  },
  {
    name: "Connect the agent to your everyday Chrome",
    good: "Claude in Chrome, Chrome DevTools MCP's auto-connect or Playwright MCP's extension start out signed in as you.",
    catch: `The agent can reach every account that profile is signed in to. When a session runs out, Claude in Chrome ${CLAUDE_IN_CHROME_FACTS.atLogin}.`,
  },
  {
    name: "Save a session file",
    good: "Playwright's storage state is quick for a test account you log in to by hand.",
    catch: "The file is a live session, as good as the password while it lasts, and when it expires somebody signs in and saves it again, two-factor code included.",
  },
  {
    name: "1Password for Claude",
    good: "Fills logins and one-time codes after you approve them, and the model never gets the password.",
    catch: `Works with ${ONEPASSWORD_CLAUDE_FACTS.worksWith}, on ${ONEPASSWORD_CLAUDE_FACTS.platforms}, and needs ${ONEPASSWORD_CLAUDE_FACTS.needs}. Its setup guide doesn't cover Claude Code in the terminal or Codex.`,
  },
  {
    name: "lpm",
    ours: true,
    good: "Claude Code, Codex and other agents in lpm terminals sign in through lpm signin, with your OK on your computer or phone, on macOS, Windows and Linux.",
    catch: "Your logins live in lpm, not in your password manager: you save or import each one for the project that needs it. The browser and sign-ins are in beta.",
  },
];

const SOURCES = [...CLAUDE_IN_CHROME_FACTS.sources, ...ONEPASSWORD_CLAUDE_FACTS.sources];

export default function Compare() {
  return (
    <section className="bg-gray-50/70 py-16 sm:py-20 dark:bg-white/[0.02]">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Compared"
          title="Ways to get an AI agent past a login page"
          description="What each one is good for, and what it costs you."
        />
        <ul className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-transparent">
          {WAYS.map((way) => (
            <li
              key={way.name}
              className={`grid gap-3 p-5 sm:p-6 md:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1fr)] md:gap-8 ${
                way.ours ? "bg-gray-50 dark:bg-white/[0.05]" : ""
              }`}
            >
              <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{way.name}</h3>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                  Good for
                </span>
                {way.good}
              </p>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                  The catch
                </span>
                {way.catch}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <ComparisonBasis
        reviewed={checkedLabel(ONEPASSWORD_CLAUDE_FACTS.checked)}
        reviewedIso={ONEPASSWORD_CLAUDE_FACTS.checked}
        sources={SOURCES}
      />
    </section>
  );
}
