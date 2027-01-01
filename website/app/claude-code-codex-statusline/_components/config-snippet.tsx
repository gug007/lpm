import { CopyButton } from "@/components/copy-button";

export function ConfigSnippet({ file, children }: { file: string; children: string }) {
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-2 border-b border-gray-200 bg-white py-1 pl-3 pr-1 dark:border-gray-800 dark:bg-white/[0.04]">
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-gray-600 sm:text-xs dark:text-gray-300">
          {file}
        </span>
        <CopyButton text={children} label={`Copy the lines for ${file}`} />
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto bg-gray-50 px-3 py-2.5 font-mono text-[12.5px] leading-relaxed text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-400 dark:bg-black/30 dark:text-gray-200"
      >
        <code>{children}</code>
      </pre>
    </div>
  );
}
