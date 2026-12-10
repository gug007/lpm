import { SectionHeader } from "@/components/section-header";
import { CLAUDE_IN_CHROME_FACTS } from "@/lib/rival-facts";

const PROBLEMS = [
  {
    title: "A pasted password stays in the session",
    body: "Claude Code keeps every session as a file under ~/.claude/projects, and Codex under ~/.codex/sessions. A password typed into the chat sits in that file for as long as it exists, and comes back with every resume.",
  },
  {
    title: "It goes to the model with every turn",
    body: "Whatever is in the conversation is sent to Anthropic or OpenAI each time the agent thinks. A password in the chat is sent along with it.",
  },
  {
    title: "Your everyday Chrome opens every account",
    body: "Pointing an agent at the Chrome you browse in hands it whatever that profile is signed in to: your email, your bank, your cloud console. A prompt hidden in a web page reaches all of it.",
  },
  {
    title: "Sign-ins expire in the middle of the work",
    body: `Sites sign you out on their own schedule. Claude in Chrome ${CLAUDE_IN_CHROME_FACTS.atLogin}, so an overnight automation can sit at a login screen until morning.`,
  },
];

export default function WhyNotPaste() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="The problem"
          title="Why not just paste the password into the chat?"
          description="AI coding agents need the same websites you do. The usual ways to get them past a login each give something away."
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {PROBLEMS.map(({ title, body }) => (
            <li
              key={title}
              className="rounded-2xl border border-gray-200 p-5 sm:p-6 dark:border-gray-800"
            >
              <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
