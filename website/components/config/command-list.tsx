import { CopyButton } from "@/components/copy-button";
import { CodeBlockHeader } from "./code-block-header";

export type ListedCommand = { about: string; command: string };

// Commands that are alternatives, or steps for different moments: one copy
// button each, as pasting them all would run one after the other.
export function CommandList({ title, commands }: { title: string; commands: ListedCommand[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
      <CodeBlockHeader title={title} />
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {commands.map(({ about, command }) => (
          <li
            key={command}
            className="flex items-center gap-3.5 py-2.5 pr-3 pl-4 font-mono text-xs leading-relaxed"
          >
            <div className="min-w-0 flex-1">
              <p className="text-gray-500 dark:text-gray-400"># {about}</p>
              <pre
                tabIndex={0}
                className="overflow-x-auto text-gray-700 scrollbar-none dark:text-gray-300"
              >
                <code>{command}</code>
              </pre>
            </div>
            <CopyButton text={command} label={`Copy: ${about}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
