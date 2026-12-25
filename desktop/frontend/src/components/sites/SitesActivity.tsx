import { clockLabel } from "../../sendLater/time";
import { activityDays, activityLine, type SiteActivity } from "../../sites";
import { CARD_CLASS } from "../ui/fields";
import { SitesSectionTitle } from "./SitesSectionTitle";

// What the project's agents and lpm did with its sites, day by day, newest first.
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
      <div className={`${CARD_CLASS} flex flex-col`}>
        {activityDays(activity).map((day) => (
          <section
            key={day.start}
            aria-label={day.label}
            className="border-t border-[var(--border)] pb-1 pt-2 first:border-t-0"
          >
            <h3 className="px-3 pb-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              {day.label}
            </h3>
            <ol className="flex flex-col">
              {day.acts.map((act, i) => (
                <li
                  key={`${act.ts}-${i}`}
                  className="flex gap-3 px-3 py-1.5 text-[12.5px]"
                >
                  <span className="w-16 shrink-0 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                    {clockLabel(act.ts * 1000)}
                  </span>
                  <span className="min-w-0 text-[var(--text-secondary)]">
                    {activityLine(act, name)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {activity.length === 0 && (
          <p className="px-3 py-5 text-center text-[12.5px] text-[var(--text-muted)]">
            Nothing yet.
          </p>
        )}
      </div>
    </section>
  );
}
