import Link from "next/link";
import { LINUX_HOST_PATH } from "@/lib/links";

const NEEDS = [
  {
    label: "macOS 13 or newer",
    body: "Claude Code's minimum; Codex asks for macOS 12. At least 4 GB of memory, and Codex recommends 8 GB.",
  },
  {
    label: "A sign-in for each",
    body: "Claude Code needs a Pro, Max, Ultra, Team, Enterprise or Console account. Codex signs in with ChatGPT or an API key.",
  },
  {
    label: "Power, network, no sleep",
    body: "Plugged in, online, and set not to sleep, so a run doesn't stop halfway.",
  },
  {
    label: "A way in from your laptop",
    body: "Screen Sharing, ssh with tmux, or lpm on both Macs.",
  },
];

export default function QuickAnswer() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-6 sm:p-8 dark:border-gray-800 dark:bg-white/[0.025]">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            The short answer
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Can you run Claude Code and Codex on a Mac mini?
          </h2>
          <div className="mt-4 space-y-4 text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
            <p>
              Yes. Claude Code and Codex are command-line tools that run on
              macOS, and they send your prompts to Anthropic&rsquo;s and
              OpenAI&rsquo;s models over the internet, so the Mac mini
              doesn&rsquo;t run the AI itself. It runs the agents, your builds,
              tests and dev servers, and it has to stay on, awake and online.
              That is why a Mac mini is the usual pick: small, quiet, and with
              no lid to close.
            </p>
          </div>
          <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {NEEDS.map(({ label, body }) => (
              <div key={label}>
                <dt className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {label}
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                  {body}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 space-y-4 text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
            <p>
              The hard part is reaching them. Screen Sharing hands you a whole
              second desktop in a window. ssh and tmux hand you a shell that
              can&rsquo;t tell you which agent finished or which one is waiting
              on you. With lpm on both Macs, you pair them once from{" "}
              <strong className="font-medium text-gray-900 dark:text-gray-100">
                + → Another computer
              </strong>{" "}
              above your projects. The Mac mini&rsquo;s projects then sit in
              your laptop&rsquo;s sidebar. Open one and start Claude Code or
              Codex in a tab: the session runs on the Mac mini, with the CLIs
              and sign-ins installed there. Close the laptop, and when it
              reconnects, the sidebar shows each finished session as Done with
              how long it worked, and its answer is in the tab.
            </p>
            <p>
              Any Mac or PC running lpm can do this job. If you would rather
              rent a machine than keep one at home,{" "}
              <Link
                href={LINUX_HOST_PATH}
                className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
              >
                run Claude Code and Codex on a Linux VPS
              </Link>{" "}
              instead.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
