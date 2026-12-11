import type { ToolCommands } from "./commands-data";

const CELL = "block min-w-0 overflow-x-auto whitespace-nowrap font-mono text-xs";

// One tool's commands beside lpm's. Below sm each row stacks, the old command
// over the new one.
export function CommandTable({ id, name, intro, rows, keep }: ToolCommands) {
  return (
    <article id={id} className="scroll-mt-24">
      <h3 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
        {name}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
        {intro}
      </p>
      <dl className="mt-5 overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
        <div
          aria-hidden="true"
          className="hidden grid-cols-2 border-b border-gray-200 bg-gray-50/60 text-sm sm:grid dark:border-gray-800 dark:bg-white/[0.02]"
        >
          <span className="px-5 py-3 font-medium text-gray-500 dark:text-gray-400">
            {name}
          </span>
          <span className="bg-gray-100/70 px-5 py-3 font-semibold text-gray-900 dark:bg-white/[0.04] dark:text-white">
            lpm
          </span>
        </div>
        {rows.map(({ from, to, note }) => (
          <div
            key={from}
            className="grid border-gray-200 sm:grid-cols-2 [&:not(:last-child)]:border-b dark:border-gray-800"
          >
            <dt className="min-w-0 px-4 pb-2 pt-3 sm:px-5 sm:py-3.5">
              <code className={`${CELL} text-gray-700 dark:text-gray-300`}>
                {from}
              </code>
            </dt>
            <dd className="min-w-0 bg-gray-100/70 px-4 py-3 sm:px-5 sm:py-3.5 dark:bg-white/[0.04]">
              {to ? (
                <code className={`${CELL} text-gray-900 dark:text-gray-100`}>
                  {to}
                </code>
              ) : (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  No equivalent
                </span>
              )}
              {note && (
                <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                  {note}
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        {keep}
      </p>
    </article>
  );
}
