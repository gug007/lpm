import { Bot } from "lucide-react";
import { joined } from "../mcp/mcpText";
import { CommandSwitchRow } from "./CommandSwitchRow";

interface CommandAgentUseSwitchProps {
  name: string;
  checked: boolean;
  // Agents pick a skill by what its description says.
  described: boolean;
  // The values its prompt asks for when someone types its name.
  asks: string[];
  onChange: (checked: boolean) => void;
}

/** Whether agents may start the skill themselves, or only its name does. */
export function CommandAgentUseSwitch({ name, checked, described, asks, onChange }: CommandAgentUseSwitchProps) {
  const notes = checked
    ? [
        ...(described ? [] : [{ text: "Agents choose by the description, so say what the skill is for.", warns: true }]),
        ...(asks.length > 0 ? [{ text: `When an agent uses it on its own, it fills in ${joined.format(asks)} itself.` }] : []),
      ]
    : [];
  return (
    <CommandSwitchRow
      icon={Bot}
      label="Agents can use it on their own"
      hint={checked ? "On: they use it when a task fits its description." : `Off: it runs only when you type /${name || "name"}.`}
      checked={checked}
      onChange={onChange}
      notes={notes}
    />
  );
}
