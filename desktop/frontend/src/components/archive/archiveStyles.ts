import { FOCUS } from "../ports/portsStyles";

// Below 49rem of table the Archived and Automations columns fold into the
// project's own cell, and below 34rem Open moves into the row's menu.
export const ARCHIVE_GRID =
  "grid grid-cols-[1rem_minmax(10rem,1.7fr)_minmax(5.5rem,0.6fr)_minmax(11rem,1.5fr)_minmax(5rem,0.6fr)_10.5rem] items-center gap-3 @max-[49rem]/archive:grid-cols-[1rem_minmax(0,1fr)_7rem_10.5rem] @max-[34rem]/archive:grid-cols-[1rem_minmax(0,1fr)_4.5rem_auto]";

export const ARCHIVE_WIDE_ONLY = "@max-[49rem]/archive:hidden";

export const ARCHIVE_NARROW_ONLY = "hidden @max-[49rem]/archive:block";

export const ARCHIVE_OPEN = "@max-[34rem]/archive:hidden";

export const ARCHIVE_PRIMARY = `flex h-7 items-center whitespace-nowrap rounded-md bg-[var(--text-primary)] px-2.5 text-[12px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90 ${FOCUS}`;
