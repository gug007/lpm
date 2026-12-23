import { useState } from "react";
import type { DoneCommand } from "../workHistory";
import { computerName, type SharingComputer } from "../workSharing";
import { TEXT_ACTION } from "./ui/buttons";
import { WorkSharingDoneRow } from "./WorkSharingDoneRow";

const SHOWN = 3;

// The project's commands that finished in a period, the last one first.
export function WorkSharingDone({
  title,
  done,
  count,
  computers,
  shown,
  onShow,
}: {
  title: string;
  done: DoneCommand[];
  // How many there are, which may be more than `done` lists.
  count: number;
  computers: SharingComputer[];
  shown: number | null;
  onShow: (c: DoneCommand) => void;
}) {
  const [all, setAll] = useState(false);
  const more = count > done.length ? `Show last ${done.length}` : `Show all ${count}`;
  return (
    <div className="flex flex-col px-3.5 pb-1">
      <div className="flex min-h-[22px] items-center justify-between">
        <h3 className="text-[11px] font-semibold text-[var(--text-muted)]">{title}</h3>
        {done.length > SHOWN && (
          <button type="button" onClick={() => setAll(!all)} className={`${TEXT_ACTION} -mr-1.5`}>
            {all ? "Show fewer" : more}
          </button>
        )}
      </div>
      {(all ? done : done.slice(0, SHOWN)).map((d) => (
        <WorkSharingDoneRow
          key={d.id}
          done={d}
          computer={computerName(d.on, computers)}
          shown={shown === d.id}
          onShow={() => onShow(d)}
        />
      ))}
    </div>
  );
}
