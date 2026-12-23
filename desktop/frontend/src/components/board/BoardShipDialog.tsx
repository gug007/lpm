import { useEffect, useMemo, useState } from "react";
import { fixTabs, preferredFixOption, unattendedTabs } from "../../ciFix";
import type { ForgeWords } from "../../gitForge";
import { useShipOptions } from "../../hooks/useShipOptions";
import type { LaunchpadOption } from "../../launchpadAgentActions";
import { MERGE_METHOD_LABEL, pickMethod, savedMergeMethod } from "../../prMerge";
import type { ShipPlan } from "../../shipArm";
import { loadShipPick, saveShipPick, shipBlocks, type ShipPick } from "../../shipOptions";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { ShipAgentMenu } from "./ShipAgentMenu";
import { ShipSwitch } from "./ShipSwitch";

interface BoardShipDialogProps {
  open: boolean;
  projectName: string;
  projectLabel: string;
  words: ForgeWords;
  /** The agents installed where the project is, by name. */
  installed: Record<string, boolean>;
  onCancel: () => void;
  onConfirm: (plan: ShipPlan) => void;
}

/** What shipping a card will do, asked once: the pull request, and past it an
 *  agent on failing checks and the merge. Both start off, and stay as last
 *  left. */
export function BoardShipDialog({
  open,
  projectName,
  projectLabel,
  words,
  installed,
  onCancel,
  onConfirm,
}: BoardShipDialogProps) {
  const answer = useShipOptions(projectName, open, words.site);
  const [pick, setPick] = useState(loadShipPick);
  const [chosen, setChosen] = useState<LaunchpadOption | null>(null);
  // Every card has a window of its own, and the last choice may be another's.
  useEffect(() => {
    if (open) setPick(loadShipPick());
  }, [open]);
  const tabs = useMemo(() => (open ? unattendedTabs(fixTabs(projectName), installed) : []), [open, projectName, installed]);
  const agent = chosen ?? preferredFixOption(tabs);
  const blocks = shipBlocks(answer, agent);
  const options = answer.kind === "loaded" ? answer.options : null;

  const change = (next: Partial<ShipPick>) => {
    const all = { ...pick, ...next };
    setPick(all);
    saveShipPick(all);
  };

  const fixes = pick.fix && !blocks.fix;
  const merges = pick.merge && !blocks.merge;
  const further = fixes || merges;
  const method = pickMethod(options?.methods ?? [], savedMergeMethod());
  const name = agent?.label ?? "an agent";

  return (
    <ConfirmDialog
      open={open}
      title={further ? `Ship ${projectLabel}?` : `Open a ${words.noun}?`}
      body={
        <>
          <p>
            The changes in {projectLabel} will be committed and pushed, and a {words.noun} opened for them. AI writes
            the messages.
          </p>
          <div className="mt-4 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
            <ShipSwitch
              label={
                <>
                  Fix failing checks with {agent ? <ShipAgentMenu tabs={tabs} picked={agent} onPick={setChosen} /> : name}
                </>
              }
              name={`Fix failing checks with ${name}`}
              note={
                blocks.fix ??
                "Up to 3 rounds. It works in a new tab of this project, commits and pushes, and lpm sends it what still fails."
              }
              on={pick.fix}
              blocked={blocks.fix !== null}
              onChange={(fix) => change({ fix })}
            />
            <ShipSwitch
              label="Merge when the checks pass"
              name="Merge when the checks pass"
              note={
                blocks.merge ??
                `${MERGE_METHOD_LABEL[method]} into ${options?.base || "its base branch"}, then delete the branch on ${words.site}. A merge is hard to undo.`
              }
              on={pick.merge}
              blocked={blocks.merge !== null}
              onChange={(merge) => change({ merge })}
            />
          </div>
          {further && (
            <p className="mt-3 text-[12px] leading-snug">
              lpm tells you when it's {merges ? "merged" : "fixed"}, or when it's stuck and why. You can stop it from the
              card.
            </p>
          )}
        </>
      }
      confirmLabel={further ? "Ship it" : `Commit & open ${words.short}`}
      confirmDisabled={further && !options}
      widthClassName="w-[440px]"
      onCancel={onCancel}
      onConfirm={() => onConfirm({ fix: fixes ? agent : null, merge: merges ? { method } : null })}
    />
  );
}
