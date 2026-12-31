import { useState } from "react";
import { leftAloneTitle, type LeftAlone } from "../../diskItems";
import { saving } from "../../diskSaving";
import { stopServices } from "../../diskStopServices";
import { placeName, useDiskWaiting } from "../../hooks/useDiskWaiting";
import { plural } from "../../projectArchive";
import { useDisk } from "../../store/disk";
import { CARD_CLASS } from "../ui/fields";
import { DiskDisclosure } from "./DiskDisclosure";
import { DiskLeftAloneRow } from "./DiskLeftAloneRow";
import { DiskWaitAllRow } from "./DiskWaitAllRow";

/** What lpm doesn't offer to clean for now, and why, with what it cleans as soon
 *  as nothing uses it. */
export function DiskLeftAlone({ machine }: { machine: string }) {
  const { left, items, held, again, allow, forgetFolder, lookAgain } = useDisk();
  const { places: waiting, wait } = useDiskWaiting(machine);
  const [open, setOpen] = useState(false);

  // Nothing uses these any more, but lpm waits a little to be sure.
  const soon = (waiting ?? [])
    .filter((id) => !left.some((l) => l.id === id))
    .map((id): LeftAlone => ({ id, name: placeName(id, left, items), why: "", inUse: false }));
  if (left.length + soon.length === 0) return null;
  const count = waiting?.length ?? 0;
  const title = [
    left.length > 0 && leftAloneTitle(left, held),
    count > 0 && `${left.length > 0 ? count : plural(count, "thing")} ${count === 1 ? "is" : "are"} waiting to be cleaned`,
  ];
  // The ones that can be cleaned later: none known on an older lpm.
  const later = waiting ? [...left.filter((l) => l.inUse), ...soon] : [];
  const missing = later.filter((l) => !waiting?.includes(l.id));
  const waitForAll = async (on: boolean) => {
    for (const { id } of on ? missing : later) await wait(id, on);
  };
  const hasAll = later.length > 1;

  return (
    <section className={CARD_CLASS}>
      <DiskDisclosure title={title.filter(Boolean).join(". ")} open={open} onToggle={() => setOpen(!open)}>
        {hasAll && <DiskWaitAllRow waiting={missing.length === 0} onWait={(on) => void waitForAll(on)} />}
        {[...left, ...soon].map((place) => (
          <DiskLeftAloneRow
            key={place.id}
            place={place}
            held={held[place.id]}
            waiting={waiting?.includes(place.id)}
            short={hasAll}
            checking={again.includes(place.id)}
            onWait={(on) => void wait(place.id, on)}
            onAllow={() => void saving(allow(place))}
            onForget={() => void saving(forgetFolder(place.id))}
            onCheck={() => void lookAgain({ id: place.id, name: place.name })}
            onStop={() => stopServices(place)}
          />
        ))}
      </DiskDisclosure>
    </section>
  );
}
