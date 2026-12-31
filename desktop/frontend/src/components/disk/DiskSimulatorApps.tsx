import { useEffect, useState } from "react";
import { readSimulatorApps, type SimulatorApp } from "../../diskApi";
import { itemTitle, type DiskItem } from "../../diskItems";
import { errorText } from "../../errorText";
import { peerLacks } from "../../peer/lacks";
import { useDisk } from "../../store/disk";
import { DiskSimulatorApp } from "./DiskSimulatorApp";

/** The apps that go with a simulator, to look at before saying yes. */
export function DiskSimulatorApps({ item }: { item: DiskItem }) {
  const machine = useDisk((s) => s.machine);
  const [apps, setApps] = useState<SimulatorApp[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let isOpen = true;
    readSimulatorApps(machine, item.id)
      .then((found) => isOpen && setApps(found))
      .catch((err: unknown) => {
        if (!isOpen) return;
        const isOlder = peerLacks("disk_simulator_apps", err);
        setProblem(isOlder ? "Update lpm on that computer to see its apps here" : `Couldn't look in it: ${errorText(err)}`);
      });
    return () => {
      isOpen = false;
    };
  }, [machine, item.id]);

  const said = problem ?? (apps === null ? "Looking…" : apps.length === 0 ? "No apps of yours in it" : null);
  return (
    <ul aria-label={`Apps in ${itemTitle(item)}`} className="mb-1.5 text-[12px] text-[var(--text-muted)]">
      {said && <li className="flex min-h-7 items-center pl-[26px]">{said}</li>}
      {apps?.map((app) => <DiskSimulatorApp key={app.id} app={app} />)}
    </ul>
  );
}
