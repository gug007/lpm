import { Pilcrow } from "lucide-react";
import { useDiffWhitespace } from "./diffWhitespace";
import { ToolbarToggle } from "./ToolbarToggle";

export function WhitespaceToggle() {
  const hidden = useDiffWhitespace((s) => s.hidden);
  const setHidden = useDiffWhitespace((s) => s.setHidden);
  return (
    <ToolbarToggle
      label="Hide whitespace"
      hint="Leave out lines that only moved sideways"
      icon={<Pilcrow size={13} strokeWidth={1.9} />}
      on={hidden}
      onChange={setHidden}
    />
  );
}
