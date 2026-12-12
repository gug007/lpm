// Below 44rem of table a row stacks: port, process and actions on its first
// line, who owns it, the computer and how long it's been up under them.
export const PORTS_GRID =
  "grid grid-cols-[3.5rem_minmax(5rem,1fr)_minmax(7rem,2.2fr)_minmax(5rem,1fr)_3rem_14rem] items-center gap-3 @max-[44rem]/ports:grid-cols-[3.5rem_minmax(0,1fr)_auto] @max-[44rem]/ports:gap-y-1";

export const PORTS_STACKED =
  "contents @max-[44rem]/ports:col-span-2 @max-[44rem]/ports:col-start-2 @max-[44rem]/ports:row-start-2 @max-[44rem]/ports:flex @max-[44rem]/ports:min-w-0 @max-[44rem]/ports:items-center @max-[44rem]/ports:gap-2 @max-[44rem]/ports:text-[12px]";

export const PORTS_STACKED_NEXT = "@max-[44rem]/ports:before:mr-2 @max-[44rem]/ports:before:content-['·']";

export const PORTS_ACTIONS = "@max-[44rem]/ports:col-start-3 @max-[44rem]/ports:row-start-1";

export const PORTS_ACTION_SLOT = "flex justify-end @max-[44rem]/ports:w-auto";

export const FOCUS = "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]";

export const PORT_ACTION = `flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&>svg]:h-3.5 [&>svg]:w-3.5 ${FOCUS}`;

export const PORT_DANGER = `flex h-7 items-center rounded-md border border-[var(--accent-red)]/30 px-2.5 text-[12px] font-medium text-[var(--accent-red-text)] transition-colors hover:bg-[var(--accent-red)]/10 ${FOCUS}`;
