import type { Ref } from "react";
import { MACHINE } from "../machineWords";
import { AboutField } from "./AboutField";
import { CopyMacSelect, type CopyTargetOption } from "./CopyMacSelect";
import { FIELD_CLASS, HELPER_TEXT, SECTION_LABEL } from "./ui/fields";

interface SingleCopyFieldsProps {
  label: string;
  onLabelChange: (value: string) => void;
  labelRef: Ref<HTMLInputElement>;
  about: string;
  onAboutChange: (value: string) => void;
  // The computers it can be made on, when there is more than one.
  targets?: CopyTargetOption[];
  target: string;
  onTargetChange: (name: string) => void;
  // It's made on another computer.
  remote: boolean;
  // "copy" or "worktree".
  item: string;
  // Its label and About are the picked issue's.
  issueNamed: boolean;
}

// The label and About of the one copy being made.
export function SingleCopyFields({
  label,
  onLabelChange,
  labelRef,
  about,
  onAboutChange,
  targets,
  target,
  onTargetChange,
  remote,
  item,
  issueNamed,
}: SingleCopyFieldsProps) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className={`${SECTION_LABEL} w-11 shrink-0`}>Label</span>
        <input
          value={label}
          onChange={(e) => onLabelChange(e.target.value)}
          ref={labelRef}
          aria-label="Label"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="Auto-named"
          className={`${FIELD_CLASS} h-9 flex-1 px-3`}
        />
        {targets && <CopyMacSelect options={targets} value={target} onChange={onTargetChange} />}
      </div>
      <div className="mt-2 flex items-start gap-3">
        <span className={`${SECTION_LABEL} w-11 shrink-0 pt-2`}>About</span>
        <div className="min-w-0 flex-1">
          <AboutField value={about} onChange={onAboutChange} ariaLabel="About" />
        </div>
      </div>
      <p className={`mt-2 ${HELPER_TEXT}`}>
        {issueNamed
          ? "Named after the issue, with its link in the About. Type over either to change it. The About's links show as icons beside the name in the sidebar."
          : `A label to recognize the ${item} by. It starts as the project's name and the ${item}'s id; type over it to call the ${item} something else. The About says what it's for, and its links show as icons beside the name in the sidebar.`}
        {targets &&
          remote &&
          ` The copy is created on the chosen ${MACHINE.noun}, from its own copy of the project.`}
      </p>
    </div>
  );
}
