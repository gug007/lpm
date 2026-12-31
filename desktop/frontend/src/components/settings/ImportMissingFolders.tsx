import { useState } from "react";
import { BrowseFolder, LocateImportedProject } from "../../../bridge/commands";
import type { MissingFolder } from "../../configImport";
import { MACHINE } from "../../machineWords";
import { ImportMissingFolderRow } from "./ImportMissingFolderRow";
import { ImportReportSection } from "./ImportReportSection";

// The projects whose folder isn't where it was on the other computer. Choosing one
// fixes the others found beside it too.
export function ImportMissingFolders({ missing }: { missing: MissingFolder[] }) {
  const [found, setFound] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<{ project: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const left = missing.filter((m) => !(m.project in found)).length;

  const choose = async (project: string) => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      const folder = await BrowseFolder("", `Choose the folder of ${project}`);
      if (!folder) return;
      const located = await LocateImportedProject(project, folder);
      setFound((prev) => ({ ...prev, ...Object.fromEntries(located.map((l) => [l.project, l.root])) }));
    } catch (err) {
      setFailed({ project, text: `Couldn't set the folder: ${err}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ImportReportSection
      title={left > 0 ? `Missing project folders (${left})` : "Project folders found"}
      tone={left > 0 ? "warn" : "good"}
      note={
        left > 0
          ? `These folders aren't where they were on ${MACHINE.otherMachine}. Choose where they are now, or clone them there.`
          : undefined
      }
    >
      <ul className="flex flex-col gap-1 text-xs">
        {missing.map((m) => (
          <ImportMissingFolderRow
            key={m.project}
            project={m.project}
            root={found[m.project] ?? m.root}
            found={m.project in found}
            problem={failed?.project === m.project ? failed.text : null}
            busy={busy}
            onChoose={() => void choose(m.project)}
          />
        ))}
      </ul>
    </ImportReportSection>
  );
}
