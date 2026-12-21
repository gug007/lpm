import { ChevronDown } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { faqJsonLd, jsonLdString } from "@/lib/structured-data";

const FAQS = [
  {
    question: "What does /statusline do in Codex?",
    answer:
      "It opens a picker for the status line under the Codex prompt. Turn items on or off, reorder them and confirm: the line changes at once and is saved to tui.status_line in ~/.codex/config.toml. To change it for the current session only, list the items after the command, as in /statusline model git-branch, or hide them with /statusline --clear.",
  },
  {
    question: "How do I customize the Codex status bar?",
    answer:
      "Codex calls it the status line. Run /statusline, or set tui.status_line in ~/.codex/config.toml to an ordered list of built-in items, such as model-with-reasoning, current-dir, git-branch, context-remaining, five-hour-limit and weekly-limit. Others show the pull request, branch changes, tokens, permissions, approval mode, thread name and Codex version. An empty list hides the line, and status_line_use_colors = false drops the theme colors.",
  },
  {
    question: "Does ccstatusline work with Codex?",
    answer:
      "No. ccstatusline is a status line for the Claude Code CLI: it installs itself as the statusLine command in Claude Code's settings, and Codex has no setting that runs a command that way. In Codex, pick from its built-in items with /statusline, in config.toml or in lpm. Recent Codex releases also have an experimental Custom status line drawn by an MCP server, such as the one ccusage ships for Codex (model, session cost and today's cost): turn it on in /experimental, restart Codex, then open /statusline and pick the provider under Choose a status line provider.",
  },
  {
    question: "Does the Claude desktop app have a statusline?",
    answer:
      "Anthropic documents the status line for Claude Code in a terminal, set with /statusline or statusLine in ~/.claude/settings.json, and its guide to the Claude Code desktop app doesn't mention one. lpm is a desktop app with a real terminal: Claude Code and Codex run in it with their statuslines under the prompt, and Settings → Agents edits both.",
  },
  {
    question: "How do I customize a Claude Code statusline in lpm?",
    answer:
      "Open Settings (⌘, on macOS, Ctrl+, on Windows and Linux, or the More menu at the bottom of the lpm sidebar), choose Agents, and click Customize beside Claude Code status line. Start with Clean, Minimalistic, Modern, or Custom, then arrange items and tune their appearance. lpm applies valid changes while you work, and the preview updates alongside.",
  },
  {
    question: "What can I change in the Claude Code statusline?",
    answer:
      "You can arrange the project folder, full path, model, Git branch, context remaining, five-hour usage, weekly usage, session cost, and custom text. Each item can have its own color, label, and icon. You can also choose separators, usage meter styles, meter width, icons, and Git status.",
  },
  {
    question: "How does Codex statusline customization work in lpm?",
    answer:
      "Open Settings, choose Agents, and click Customize beside Codex status line. lpm lists 30 of Codex's built-in statusline fields, grouped as model and activity, project, context and limits, and session and access. Pick a preset, add or remove fields, reorder them, and choose whether Codex uses its theme colors. A field lpm doesn't recognize in your config is kept, so a setting from a newer Codex is never lost. Custom text and separators are Claude Code only.",
  },
  {
    question: "Do I need to edit settings.json or config.toml?",
    answer:
      "No. lpm provides visual controls and saves the matching local configuration for Claude Code or Codex. You can customize either statusline without hand-editing scripts, JSON, or TOML.",
  },
  {
    question: "Do I need to restart Claude Code or Codex to see the change?",
    answer:
      "Not for Claude Code: a session that is already running picks up the new statusline within a few seconds. Codex draws its status line when a session starts, so open Codex again and the new session shows it.",
  },
  {
    question: "Can lpm hide the statusline?",
    answer:
      "Yes. For Codex, choose Off or remove every item. For Claude Code, Off is offered when you have no statusline of your own; if you do, that option reads My status line and brings yours back. You can return to a preset or add fields again at any time.",
  },
  {
    question: "Will lpm overwrite my existing Claude Code statusline?",
    answer:
      "No. If you already have one, it shows up as My status line. Try a preset or build a custom line, and pick My status line again whenever you want your original back.",
  },
  {
    question: "Does the Claude Code statusline work on Windows and Linux?",
    answer:
      "Yes. The Claude Code statusline reads its session data with jq, which macOS 15 and later include; on older macOS, install it with brew install jq. On Windows, install it first (winget install jqlang.jq). On Linux, the .deb and .rpm packages bring jq along; with the AppImage, install jq yourself. Until jq is there, the line tells you to install it. The Codex status line needs nothing extra.",
  },
  {
    question: "Does the statusline use extra AI tokens?",
    answer:
      "No. The statusline formats session information already exposed by Claude Code or Codex. Previewing and rendering it does not send an additional model request.",
  },
  {
    question: "Is statusline configuration private?",
    answer:
      "Yes. lpm is a native desktop app and applies statusline settings locally on your computer. The visual editor does not require you to paste agent configuration or session data into a website.",
  },
];

export default function Faq() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader
          eyebrow="FAQ"
          title="What to know before you customize"
          description="How the visual editor works, what each agent supports, and what stays on your computer."
        />
        <ul className="space-y-3">
          {FAQS.map(({ question, answer }) => (
            <li key={question}>
              <details className="group rounded-2xl border border-gray-200 transition-colors duration-200 open:border-gray-300 open:bg-gray-50/50 hover:border-gray-300 dark:border-gray-800 dark:open:border-gray-700 dark:open:bg-white/[0.02] dark:hover:border-gray-700">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 dark:text-gray-100 dark:focus-visible:ring-white [&::-webkit-details-marker]:hidden">
                  <span>{question}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 group-open:rotate-180 dark:text-gray-400" />
                </summary>
                <div className="px-5 pb-4 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                  {answer}
                </div>
              </details>
            </li>
          ))}
        </ul>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd(FAQS)) }}
        />
      </div>
    </section>
  );
}
