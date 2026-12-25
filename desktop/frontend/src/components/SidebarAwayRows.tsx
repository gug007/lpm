import type { ReactNode } from "react";
import { stripMarker } from "../peer/markers";
import type { ProjectInfo } from "../types";
import { projectDisplayName } from "./ProjectNameDisplay";
import { deckLabel } from "./sidebarDeck";
import { SidebarAwayFolder } from "./SidebarAwayFolder";
import { SidebarAwayRow } from "./SidebarAwayRow";
import type { MirrorRow } from "./peerSections";
import type { PeerMemberRow, PeerRowItem } from "./peerSectionRows";

interface SidebarAwayRowsProps {
  rows: PeerRowItem[];
  machine: string;
  selected: string | null;
  // Copies synced here, which run whether that computer is on or not: each takes
  // the place of the project it came from.
  strays: MirrorRow[];
  renderStray: (stray: MirrorRow, indented: boolean) => ReactNode;
  rowId: (name: string) => string;
  // The lines a folder draws to its rows, as the live list has them.
  folderConnector: ReactNode;
  rowConnector: (isLast: boolean) => ReactNode;
  onSelect: (name: string) => void;
  onToggleDeck: (name: string) => void;
  onToggleFolder: (groupId: string) => void;
}

// What a computer listed last, while it is away: the same rows in the same
// places, dimmed, so nothing around them moves when it drops or comes back.
export function SidebarAwayRows({
  rows,
  machine,
  selected,
  strays,
  renderStray,
  rowId,
  folderConnector,
  rowConnector,
  onSelect,
  onToggleDeck,
  onToggleFolder,
}: SidebarAwayRowsProps) {
  const row = (project: ProjectInfo, indented: boolean, parent?: ProjectInfo, copies?: PeerMemberRow) => {
    const stray = strays.find((s) => s.follow.sourceRoot === stripMarker(project.root));
    if (stray) return renderStray(stray, indented);
    const name = projectDisplayName(project, parent);
    const deck = copies?.kind === "deck" ? copies : undefined;
    return (
      <SidebarAwayRow
        id={rowId(project.name)}
        name={name}
        machine={machine}
        indented={indented}
        selected={selected === project.name}
        deck={
          deck && {
            label: deckLabel(deck.children, name, deck.collapsed),
            collapsed: deck.collapsed,
            onToggle: () => onToggleDeck(project.name),
          }
        }
        onSelect={() => onSelect(project.name)}
      />
    );
  };

  const list = (members: PeerMemberRow[], inFolder: boolean) => {
    const shown = members.flatMap((member, i) =>
      member.kind === "project"
        ? [{ key: member.project.name, node: row(member.project, inFolder, undefined, members[i + 1]) }]
        : member.collapsed
          ? []
          : member.children.map((copy) => ({ key: copy.name, node: row(copy, inFolder, member.parent) })),
    );
    return shown.map(({ key, node }, i) => (
      <div key={key} className="relative">
        {inFolder && rowConnector(i === shown.length - 1)}
        {node}
      </div>
    ));
  };

  const holds = (members: PeerMemberRow[]) =>
    members.some((m) =>
      m.kind === "project" ? m.project.name === selected : m.children.some((c) => c.name === selected),
    );

  return (
    <>
      {rows.map((item, i) => {
        if (item.kind === "folder") {
          return (
            <div key={`folder-${item.group.id}`}>
              <div className="relative">
                {!item.collapsed && item.rows.length > 0 && folderConnector}
                <SidebarAwayFolder
                  name={item.group.name}
                  collapsed={item.collapsed}
                  holdsSelection={item.collapsed && holds(item.rows)}
                  onToggle={() => onToggleFolder(item.group.id)}
                />
              </div>
              {!item.collapsed && list(item.rows, true)}
            </div>
          );
        }
        if (item.kind === "deck") return null;
        const next = rows[i + 1];
        return (
          <div key={item.project.name}>
            {list(next?.kind === "deck" ? [item, next] : [item], false)}
          </div>
        );
      })}
    </>
  );
}
