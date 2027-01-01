import type { ReactNode } from "react";

export type Connection = {
  what: string;
  body: ReactNode;
  // One switch in Settings stops it completely.
  canTurnOff?: boolean;
};

export function NetworkGroup({ title, connections }: { title: string; connections: Connection[] }) {
  return (
    <section>
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2 sm:px-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h3 className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
        <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
          {connections.length} connections
        </span>
      </div>
      <dl className="divide-y divide-gray-200 dark:divide-gray-800">
        {connections.map(({ what, body, canTurnOff }) => (
          <div key={what} className="grid gap-1 px-4 py-3.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4 sm:px-5">
            <dt className="text-sm font-semibold text-gray-900 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-2.5 max-sm:gap-y-1 dark:text-gray-100">
              {what}
              {canTurnOff && (
                <span className="table whitespace-nowrap rounded-full border border-gray-200 px-2 py-px text-[11px] font-medium text-gray-600 sm:mt-1.5 dark:border-gray-700 dark:text-gray-400">
                  Can be turned off
                </span>
              )}
            </dt>
            <dd className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
