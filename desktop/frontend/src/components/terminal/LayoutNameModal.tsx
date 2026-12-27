import type { SavedLayout, SavedLayoutNode } from "../../savedLayouts";
import { replaceLayout, saveLayout } from "../../hooks/useSavedLayouts";
import { RenameModal } from "../RenameModal";

export type LayoutNaming = { kind: "save" } | { kind: "rename"; layout: SavedLayout };

interface LayoutNameModalProps {
  projectName: string;
  naming: LayoutNaming | null;
  capture: () => SavedLayoutNode | null;
  onClose: () => void;
}

export function LayoutNameModal({ projectName, naming, capture, onClose }: LayoutNameModalProps) {
  return (
    <RenameModal
      open={naming !== null}
      title={naming?.kind === "rename" ? "Rename layout" : "Save layout"}
      description={
        naming?.kind === "rename"
          ? undefined
          : "Saves these panes and what runs in each. Opening it starts them fresh: actions run again and agents start new conversations."
      }
      initialValue={naming?.kind === "rename" ? naming.layout.name : ""}
      placeholder="Agents and server"
      submitLabel={() => (naming?.kind === "rename" ? "Rename" : "Save")}
      onClose={() => onClose()}
      onSubmit={(value) => {
        const name = value.trim();
        if (!name || !naming) return;
        if (naming.kind === "rename") {
          replaceLayout(projectName, { ...naming.layout, name });
        } else {
          const root = capture();
          if (root) saveLayout(projectName, name, root);
        }
        onClose();
      }}
    />
  );
}
