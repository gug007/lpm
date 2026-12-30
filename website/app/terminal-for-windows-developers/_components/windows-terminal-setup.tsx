import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";

const STEPS = [
  {
    title: "Let Claude Code ring the bell",
    body: "On its own, Claude Code sends no alert to Windows Terminal. With this setting, it rings a few seconds after it asks for permission, or about a minute after it finishes, if you haven't typed since. You hear a sound and its tab shows a bell.",
    note: "The .claude folder is inside your user folder. If the file already has settings, add only the middle line, with a comma between it and the next one.",
    filename: ".claude\\settings.json",
    code: `{
  "preferredNotifChannel": "terminal_bell"
}`,
  },
  {
    title: "Flash the taskbar as well",
    body: "A bell on a tab is easy to miss while you're in another app. In Windows Terminal, open Settings, then Open JSON file. Find defaults inside profiles and put this line between its braces. The taskbar icon then flashes when a bell rings.",
    note: "You can also tick Flash taskbar in Settings, under Defaults → Advanced → Bell notification style.",
    filename: "Windows Terminal settings.json",
    code: `"bellStyle": "all"`,
  },
];

export default function WindowsTerminalSetup() {
  return (
    <section id="windows-terminal" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Staying in Windows Terminal"
          title="How to get an alert when Claude Code needs you"
          description="Two settings, and nothing to install."
          className="mb-10"
        />
        <ol className="grid gap-x-8 gap-y-8 md:grid-cols-2">
          {STEPS.map(({ title, body, note, filename, code }) => (
            <li key={title} className="min-w-0">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {title}
              </h3>
              <p className="mb-4 mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {body}
              </p>
              <CodeBlock filename={filename}>{code}</CodeBlock>
              <p className="text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                {note}
              </p>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          Codex rings the bell without a setting when you&apos;re in another tab
          or app. A bell tells you which tab to open, but not whether its agent
          is done or stuck. For that, pick an app above that shows a status, or
          run claude agents, which lists your background Claude Code sessions
          and shows which ones need you.
        </p>
      </div>
    </section>
  );
}
