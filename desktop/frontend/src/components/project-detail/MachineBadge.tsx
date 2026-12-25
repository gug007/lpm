import type { LinkTrouble } from "../../peer/linkTrouble";
import { peerNextStep } from "../../peer/sidebarStatus";
import { LaptopIcon } from "../connections/LaptopIcon";
import { LinkFixButton } from "./LinkFixButton";
import { NAME_BADGE, NAME_BADGE_ALERT } from "./nameBadge";

interface MachineBadgeProps {
  name: string;
  slug?: string;
  trouble: LinkTrouble | null;
  // The header hides the project's name, and with it this tag, until there is
  // something to say.
  onlyTrouble: boolean;
}

// The connected computer a project runs on. While its link is slow or quiet the
// tag says so, with the button that helps, instead of a bar that would resize
// the terminal under it.
export function MachineBadge({ name, slug, trouble, onlyTrouble }: MachineBadgeProps) {
  const step = trouble && peerNextStep(trouble.status);
  return (
    <>
      <span role="status" className="sr-only">
        {trouble?.why}
      </span>
      {(trouble || !onlyTrouble) && (
        <span className="relative flex shrink-0 items-center gap-2">
          <span
            title={trouble?.why ?? `Runs on ${name}`}
            className={trouble ? `${NAME_BADGE_ALERT} group-data-[tag-button]/title:[&>svg]:invisible` : NAME_BADGE}
            data-extra={onlyTrouble ? "" : undefined}
          >
            <LaptopIcon size={11} />
            <span className={`flex ${trouble ? "" : "group-data-[no-machine]/title:-ml-1"}`}>
              <span
                data-machine-name={onlyTrouble ? undefined : ""}
                className="overflow-hidden whitespace-nowrap group-data-[no-machine]/title:max-w-0"
              >
                {name}
              </span>
              {trouble && (
                <span aria-hidden data-extra={onlyTrouble ? undefined : ""} className="whitespace-pre">
                  <span className="group-data-[no-machine]/title:hidden">{" · "}</span>
                  {trouble.status.short}
                </span>
              )}
            </span>
          </span>
          {slug && (step === "wake" || step === "reconnect") && (
            <span
              data-extra
              className="-ml-2 pl-2 group-data-[tag-button]/title:absolute group-data-[tag-button]/title:inset-0 group-data-[tag-button]/title:m-0 group-data-[tag-button]/title:p-0"
            >
              <LinkFixButton step={step} slug={slug} machine={name} />
            </span>
          )}
        </span>
      )}
    </>
  );
}
