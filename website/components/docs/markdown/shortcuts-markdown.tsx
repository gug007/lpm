import shortcuts from "@/lib/shortcuts-reference.json";
import type { ShortcutEntry } from "../shortcut-rows";
import { CHANGEABLE_SHORTCUTS } from "../shortcuts-copy";
import { ShortcutsMarkdownTable } from "./shortcuts-markdown-table";

// The shortcuts page as the Markdown carries it: every system's keys at once,
// where the page shows one system at a time.
export function ShortcutsMarkdown() {
  return (
    <>
      {shortcuts.groups.map((group) => (
        <section key={group.id}>
          <h2>{group.title}</h2>
          <ShortcutsMarkdownTable entries={group.shortcuts as ShortcutEntry[]} />
        </section>
      ))}
      <h2>{CHANGEABLE_SHORTCUTS.title}</h2>
      <p>{CHANGEABLE_SHORTCUTS.note}</p>
      <ShortcutsMarkdownTable entries={shortcuts.changeable as ShortcutEntry[]} />
    </>
  );
}
