import { WrapText } from "lucide-react";
import { ToolbarToggle } from "./ToolbarToggle";

interface WrapToggleProps {
  on: boolean;
  onChange: (on: boolean) => void;
}

export function WrapToggle({ on, onChange }: WrapToggleProps) {
  return (
    <ToolbarToggle
      label="Wrap"
      hint="Wrap long lines"
      icon={<WrapText size={13} strokeWidth={1.9} />}
      on={on}
      onChange={onChange}
    />
  );
}
