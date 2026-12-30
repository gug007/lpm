import { EyeOff } from "lucide-react";
import { CommandSwitchRow } from "./CommandSwitchRow";

interface CommandGitSwitchProps {
  checked: boolean;
  note: string | null;
  onChange: (checked: boolean) => void;
}

// A project skill normally travels with its code; this one travels by sync. Sits
// above the prompt, which takes up the slack, so it's in view at any window height.
export function CommandGitSwitch({ checked, note, onChange }: CommandGitSwitchProps) {
  return (
    <CommandSwitchRow
      icon={EyeOff}
      label="Keep out of Git"
      hint="Never committed. Syncs to your connected computers."
      checked={checked}
      onChange={onChange}
      notes={note ? [{ text: note, warns: true }] : []}
    />
  );
}
