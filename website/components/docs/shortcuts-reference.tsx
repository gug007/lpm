import { Section } from "@/components/config/section";
import { ShortcutsTable } from "./shortcuts-table";

// The keys come from the app's own source through
// scripts/import-shortcuts.mjs, so this page and Settings say the same thing.
export function ShortcutsReference() {
  return (
    <Section
      title="Keyboard shortcuts"
      description="Every built-in shortcut in lpm, and the defaults of the ones you can change, for macOS, Windows and Linux. Press ⌘/ in lpm (Ctrl+/ on Windows and Linux) to see the same list there."
    >
      <ShortcutsTable />
    </Section>
  );
}
