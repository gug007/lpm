import type { SessionRow } from "../../agentSessions";
import { LaunchpadSessionRow } from "../project-detail/LaunchpadSessionRow";
import { LAUNCHPAD_CAPTION } from "../project-detail/launchpadTabStyle";

/** Under the + popup's box: the last conversations no tab has open, in the
 *  empty project's rows. */
export function NewTabRecent({ rows, onResume }: { rows: SessionRow[]; onResume: (row: SessionRow) => void }) {
  if (rows.length === 0) return null;
  return (
    <section className="flex shrink-0 flex-col pt-2">
      <h3 className={`${LAUNCHPAD_CAPTION} px-2.5 pb-1`}>Pick up where you left off</h3>
      {rows.map((row) => (
        <LaunchpadSessionRow key={row.key} row={row} onResume={onResume} />
      ))}
    </section>
  );
}
