import { ShortcutLabel } from "@/components/shortcut-label";
import { KEYCAP } from "./reference-styles";

export function GuideKey({ mac }: { mac: string }) {
  return (
    <kbd className={KEYCAP}>
      <ShortcutLabel mac={mac} />
    </kbd>
  );
}
