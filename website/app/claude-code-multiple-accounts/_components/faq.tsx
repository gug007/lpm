import { ChevronDown } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { jsonLdString } from "@/lib/structured-data";

type QA = {
  question: string;
  answer: string;
};

const FAQS: QA[] = [
  {
    question: "Can I log into two Claude accounts at the same time?",
    answer:
      "Yes, in Claude Code. Claude Code keeps one login per configuration folder, so two accounts can be signed in at once as long as each has its own folder; Anthropic's docs do it by starting claude with CLAUDE_CONFIG_DIR set to a second folder. lpm sets that up for you: add each account once in Settings, pin one to each project, and both stay signed in and can run side by side. Nothing is logged out when you move between projects.",
  },
  {
    question: "Can I add a second account to the Claude desktop app or claude.ai?",
    answer:
      "Claude's help center describes switching, not adding: if your personal account and a Team or Enterprise account share an email address, you switch between them from the menu under your initials or name, bottom left, where a check mark shows the active one. Accounts on different email addresses mean logging out, then logging in with the other address. For two claude.ai logins open at once, the usual route is a separate browser profile for each. lpm's accounts are for Claude Code, the command-line agent, in lpm's terminals, and lpm doesn't touch the desktop app's or claude.ai's sign-in.",
  },
  {
    question: "Is it against Anthropic's terms to have multiple Claude accounts?",
    answer:
      "lpm can't answer for Anthropic, so read its terms for your plans. Holding more than one account, such as a company seat and a personal subscription, is a common setup, and lpm only keeps each one signed in for its own project. The open question is using several accounts of your own to keep working past a usage limit: Anthropic hasn't said whether that is allowed, which is why lpm leaves automatic switching off until you turn it on and confirm every account is yours.",
  },
  {
    question: "How is this different from claude-swap and other account switchers?",
    answer:
      "claude-swap keeps a backup of each account's login and swaps the one Claude Code uses, so every session on your main login changes account together. To run two accounts side by side you start each terminal with its cswap run command, which can also pick an account by folder. lpm never copies or swaps a login: it points each project at its own Claude Code home and lets Claude keep the login there, so plain claude in any of the project's terminals is already on the right account. A running conversation moves only when you move it, from its tab, and automatic switching only decides which account the next new session starts on.",
  },
  {
    question:
      "I keep separate accounts because of usage limits — does each project get its own limit?",
    answer:
      "Each Claude subscription has its own usage allowance, and pinning means every terminal session in a project draws from that project's account. A heavy afternoon on a side project can't eat the work seat's quota. Turn on Claude usage in lpm and each account gets its own meter in the sidebar, its own card on the Usage page, and its 5-hour and weekly usage in the Claude account menu, so you can see which one is close before it runs out.",
  },
  {
    question: "What do I do when one account hits its limit?",
    answer:
      "Three ways. To keep going in the conversation you're in, right-click its Claude tab and pick another account under Claude account: the conversation moves there and carries on, even mid-turn. Turn on Switch accounts automatically in Settings, and new Claude sessions move to the next account in your list once one is close to its 5-hour or weekly limit: lpm either asks in the sidebar first or moves them on its own and tells you. Or open the project's menu in the sidebar, then More, and pick another account under Claude account, which shows each account's usage and when it resets; if Claude tabs are open in the project, lpm lists them, the selected one ticked, and moves the ones you tick, or none if the account is only for new sessions. Automatic switching leaves sessions that are already open on the account they started with.",
  },
  {
    question: "Can I switch Claude Code accounts mid-session without losing the conversation?",
    answer:
      "Yes, in lpm. Right-click the Claude tab and open Claude account, where each account shows its 5-hour and weekly usage. Pick one, and the same conversation continues on it, in the same tab, with everything said so far. If Claude is in the middle of a turn, lpm interrupts it and Claude picks up where it stopped on the new account. Hover the tab to see which account it's on. Only Claude Code tabs can move, and only to accounts you've added to lpm. In Claude Code alone, switching means /logout and /login, which changes the login every session in that config folder shares, and a conversation started in one folder isn't in another folder's history.",
  },
  {
    question: "Can Claude Code use a different account for each project?",
    answer:
      "Not on its own: Claude Code ignores CLAUDE_CONFIG_DIR in a project's .claude/settings.json, so the account follows the terminal you start it in, not the project. In lpm you pick the account once per project, from the project's menu under More, then Claude account. Every terminal you open in that project starts Claude on it, and so do lpm's commit message, PR and branch-name helpers. Copies and worktrees of the project keep the same account.",
  },
  {
    question: "How does automatic switching pick an account?",
    answer:
      "Up to three accounts take turns, in the order you drag them in Settings. A new session starts on the first one that is under 90% of both its 5-hour and weekly limits. Accounts that hit a limit, are signed out, or are signed in as the same Claude account twice are skipped; if every account is close, the one with the most room is used. A project can keep its own list with Choose accounts in its menu, and a pinned project never switches. Resuming a past conversation goes back to the account that holds it.",
  },
  {
    question: "Is switching accounts when one runs low allowed?",
    answer:
      "Before switching starts, lpm asks you to confirm that every account in the list is yours alone. Anthropic hasn't said whether switching accounts when one runs low is allowed, and it can limit or close accounts it believes break its terms; usage credits or a higher plan are Anthropic's supported ways to keep working past a limit. Team and Enterprise seats only join once you allow them, since their use counts against the organization, and if an account is ever put on hold, lpm pauses switching everywhere until you turn it back on.",
  },
  {
    question: "Do I have to log out and back in when I change projects?",
    answer:
      "No. You sign in to each account once, right after you add it in Settings. After that, moving between projects is just clicking in the sidebar; each project's terminals are already signed in as the right account, even when several projects with different accounts are running at once.",
  },
  {
    question: "Where are my credentials stored? Does lpm see my tokens?",
    answer:
      "Claude Code itself stores them, one login per account, the way it always keeps a login: in the Keychain on macOS, and in a credentials file inside that account's own folder on Windows and Linux. It's the same mechanism as a single-account setup. lpm never reads, copies, or exports tokens. Removing an account from lpm deletes its sign-in, and projects pinned to it fall back to your main Claude login.",
  },
  {
    question: "Do my settings, memory, and skills work on every account?",
    answer:
      "Yes. Your Claude Code settings file, CLAUDE.md memory, skills, subagents, slash commands, and plugins are shared across all accounts, so a pinned project has the same tools and commands as your main setup. What Claude Code keeps in each account's own state, such as user-level MCP servers and past sessions, stays with that account. lpm's agent status (working, needs you, done) keeps working on pinned projects too.",
  },
  {
    question: "What happens to the account I already use?",
    answer:
      "Nothing. Your existing login stays the main one: any project without its own account keeps using it until you turn on switching, and you don't re-authenticate anything. You only add the extra accounts, a work seat or a client seat, and pin them where they belong.",
  },
  {
    question: "Do duplicates and worktrees keep the pinned account?",
    answer:
      "Yes. Copies and worktrees inherit the parent project's account or list, so a fan-out of a work repo stays on the work seat. A copy can still pick its own account from its menu in the sidebar, and Same as parent puts it back.",
  },
  {
    question: "I use an API key in some projects — does pinning interfere?",
    answer:
      "No; the pin decides which stored subscription login Claude Code uses, and a project that exports ANTHROPIC_API_KEY keeps billing to that key exactly as before.",
  },
  {
    question: "Does this work on Windows?",
    answer:
      "Yes. lpm runs on Windows 11 (x64) as well as macOS and Linux, with the Windows and Linux builds in beta, and Claude accounts work the same on each: add them in Settings, pin one per project, and move a tab between them. By hand in PowerShell, set $env:CLAUDE_CONFIG_DIR to a separate folder before you run claude, and that window uses the account signed in there.",
  },
  {
    question: "How does this compare with T3 Code's multiple Claude accounts?",
    answer:
      "T3 Code, an open-source app for coding agents, takes a second Claude account as a second Claude instance in its settings, pointed at its own CLAUDE_CONFIG_DIR folder. Its docs note that an existing thread can only switch between instances that share a config folder. In lpm you add and sign in to accounts from Settings, give each project its own, and can move a running conversation to another of your accounts from its tab.",
  },
  {
    question: "Does this work for Codex or other coding agents?",
    answer:
      "Codex, yes. Add your other ChatGPT logins in the Codex section of the same settings, then choose one per project under More › Codex account. Only Claude accounts can take turns automatically. Other agents run in lpm terminals on their own single login.",
  },
  {
    question: "Any limitations I should know about?",
    answer:
      "Per-project accounts apply to projects that run on your computer; SSH projects use whatever Claude login exists on the remote host. Scheduled automations run on the project's own account and never switch. Automatic switching needs Claude usage turned on in lpm, since it decides by each account's usage. Changing a project's account applies to terminals you open afterwards, plus any open Claude tabs you tick when lpm asks; a tab can also move on its own from its Claude account menu. Keep Claude Code reasonably up to date, since pinning relies on it keeping each account's login separate. One gotcha: if you set CLAUDE_CONFIG_DIR by hand in your shell profile (such as ~/.zprofile, ~/.zshrc or ~/.bashrc), remove it, because a login shell re-sources it and overrides the per-project account.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: {
      "@type": "Answer",
      text: answer,
    },
  })),
};

export default function Faq() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="FAQ"
          title="What developers ask about running multiple Claude Code accounts"
        />
        <ul className="space-y-3">
          {FAQS.map(({ question, answer }) => (
            <li key={question}>
              <details className="group rounded-2xl border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 transition-colors duration-200 open:border-gray-300 dark:open:border-gray-700 open:bg-gray-50/50 dark:open:bg-white/[0.02]">
                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none px-5 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 [&::-webkit-details-marker]:hidden">
                  <span>{question}</span>
                  <ChevronDown className="w-4 h-4 shrink-0 text-gray-500 dark:text-gray-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <div className="px-5 pb-4 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                  {answer}
                </div>
              </details>
            </li>
          ))}
        </ul>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd) }}
        />
      </div>
    </section>
  );
}
