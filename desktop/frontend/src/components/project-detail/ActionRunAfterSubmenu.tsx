import { checkStateIcon } from "../ChecksButton";
import { ClockIcon, SparkleIcon, ZapIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";
import type { RunAfterOption } from "../../runAfter/types";

function optionIcon(option: RunAfterOption) {
  if (option.on === "ciPassed") {
    return checkStateIcon(option.disabled ? "pass" : option.now.endsWith("failed") ? "fail" : "pending", 14);
  }
  return option.on === "agentFinished" ? <SparkleIcon /> : <ZapIcon />;
}

// "Run after ›": what the action can wait for, each with how it stands now.
export function ActionRunAfterSubmenu({
  label,
  options,
  onPick,
}: {
  label: string;
  options: RunAfterOption[];
  onPick: (option: RunAfterOption) => void;
}) {
  return (
    <ContextMenuSubmenu label={label} icon={<ClockIcon size={14} />}>
      {/* A submenu is as wide as its narrowest row lets it be, which would cut
          these names short: give them room, up to a point. */}
      <div className="w-max min-w-[220px] max-w-[360px]">
        {options.length === 0 ? (
          <ContextMenuItem label="Nothing is running to wait for" disabled onClick={() => {}} />
        ) : (
          options.map((option) => (
            <ContextMenuItem
              key={`${option.on}:${option.target}`}
              icon={optionIcon(option)}
              label={option.label}
              trailing={<span className="pl-3 text-[10px]">{option.now}</span>}
              disabled={option.disabled}
              title={option.disabled ? "CI already passed on this commit" : option.label}
              onClick={() => onPick(option)}
            />
          ))
        )}
      </div>
    </ContextMenuSubmenu>
  );
}
