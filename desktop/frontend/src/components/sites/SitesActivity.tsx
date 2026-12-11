import { activityLine, activityTime, type SiteActivity } from "../../sites";
import { CARD_CLASS } from "../ui/fields";
import { SitesSectionTitle } from "./SitesSectionTitle";

// What the project's agents and lpm did with its sites, newest first.
export function SitesActivity({
  name,
  activity,
}: {
  /** The project, as the sidebar names it. */
  name: string;
  activity: SiteActivity[];
}) {
  return (
    <section className="flex flex-col gap-3">
      <SitesSectionTitle
        title="Activity"
        caption="Passwords and codes are never written here."
      />
      <ol className={`${CARD_CLASS} flex flex-col py-1`}>
        {activity.map((act, i) => (
          <li
            key={`${act.ts}-${i}`}
            className="flex gap-3 px-3 py-1.5 text-[12.5px]"
          >
            <span className="w-24 shrink-0 tabular-nums text-[var(--text-muted)]">
              {activityTime(act.ts)}
            </span>
            <span className="min-w-0 text-[var(--text-secondary)]">
              {activityLine(act, name)}
            </span>
          </li>
        ))}
        {activity.length === 0 && (
          <li className="px-3 py-4 text-center text-[12.5px] text-[var(--text-muted)]">
            Nothing yet.
          </li>
        )}
      </ol>
    </section>
  );
}
