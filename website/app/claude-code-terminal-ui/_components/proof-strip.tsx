import { ArrowLeftRight, KeyRound, SquareTerminal } from "lucide-react";

const POINTS = [
  {
    icon: SquareTerminal,
    title: "The CLI you installed",
    body: "The tab runs your own claude or codex. lpm reads the transcript it writes; it doesn't re-make the agent.",
  },
  {
    icon: ArrowLeftRight,
    title: "Switch mid-turn",
    body: "The terminal stays live under the chat, so you can flip between them while the agent works.",
  },
  {
    icon: KeyRound,
    title: "Your login, your setup",
    body: "No API key. Hooks, skills, MCP servers and slash commands keep working, because nothing about the CLI changes.",
  },
];

export default function ProofStrip() {
  return (
    <section className="border-y border-gray-100 bg-gray-50/70 py-12 dark:border-gray-800/70 dark:bg-white/[0.015]">
      <ul className="mx-auto grid max-w-5xl gap-8 px-6 md:grid-cols-3">
        {POINTS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-gray-700 ring-1 ring-gray-200 dark:bg-white/[0.06] dark:text-gray-300 dark:ring-white/10">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-gray-950 dark:text-white">{title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
