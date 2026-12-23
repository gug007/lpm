import { MUTED_LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { checkedLabel } from "@/lib/rival-facts";

const CHECKED = "2026-12-23";

const CLIS = [
  {
    name: "Claude Code",
    source: "https://code.claude.com/docs/en/commands",
    rows: [
      { key: "/copy", does: "Copies Claude's last answer." },
      { key: "/copy 2", does: "Copies the one before it. Go higher for older ones." },
      {
        key: "/copy, then pick",
        does: "When the answer has code blocks, a list lets you take just one of them.",
      },
      {
        key: "w in that list",
        does: "Saves it to a file instead, which helps over SSH.",
      },
    ],
  },
  {
    name: "Codex CLI",
    source: "https://developers.openai.com/codex/cli/slash-commands",
    rows: [
      { key: "Ctrl+O", does: "Copies the latest finished answer." },
      {
        key: "/copy",
        does: "Lets you pick the whole answer, one code block or one quote from it.",
      },
      {
        key: "/raw",
        does: "Shows plain output that's easier to select with the mouse. Alt+R does the same.",
      },
    ],
  },
];

export default function CopyCommand() {
  return (
    <section id="copy-command" className="scroll-mt-20 py-14 sm:py-16">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          className="mb-10"
          title="Copy the last answer with /copy"
          description="Both CLIs have this built in. It takes the answer itself rather than what's drawn on the screen, so the wrapped lines and markers stay behind."
        />
        <div className="grid gap-4 md:grid-cols-2">
          {CLIS.map(({ name, source, rows }) => (
            <div
              key={name}
              className="min-w-0 rounded-2xl border border-gray-200 p-5 sm:p-6 dark:border-gray-800"
            >
              <h3 className="text-base font-semibold text-gray-950 dark:text-white">
                In {name}
              </h3>
              <dl className="mt-4 space-y-3">
                {rows.map(({ key, does }) => (
                  <div
                    key={key}
                    className="grid gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_minmax(0,1fr)]"
                  >
                    <dt className="font-mono text-[13px] leading-6 text-gray-900 dark:text-gray-100">
                      {key}
                    </dt>
                    <dd className="text-sm leading-6 text-gray-600 dark:text-gray-400">
                      {does}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 text-xs text-gray-500 dark:text-gray-400">
                From{" "}
                <a
                  href={source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={MUTED_LINK}
                >
                  {name}&apos;s command list
                </a>
                , checked <time dateTime={CHECKED}>{checkedLabel(CHECKED)}</time>.
              </p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-balance text-center text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          That covers the newest answers. For one from an hour ago, a command
          the agent ran, or a few words from the middle, read the session as a
          chat in lpm and copy straight from the page.
        </p>
      </div>
    </section>
  );
}
