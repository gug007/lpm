import SwiftUI

/// The project screen's open tabs, each with its swipe actions, long-press menu and,
/// while its agent waits, the question it asks, then New tab. Close takes effect at once and the screen offers Undo;
/// Fork into Copy, Close Other Tabs and closing a tab whose agent is mid-task only
/// ask for it, and the screen confirms.
struct ProjectTabsSection: View {
    @Environment(AppModel.self) private var model
    let project: String
    let terminals: [TerminalInfo]
    let agents: [String: ProjectAgentRow]
    let creating: Bool
    @Binding var renaming: TabRename?
    @Binding var forkingIntoCopy: TerminalInfo?
    @Binding var closingOthers: TerminalInfo?
    @Binding var closingBusy: TerminalInfo?
    @Binding var sharing: TerminalInfo?
    let onOpen: (TerminalInfo) -> Void
    // A tab this phone asked the Mac for, such as a fork, once it lands.
    let onSpawned: (TerminalInfo) -> Void
    let onNew: () -> Void
    let canOpen: Bool

    var body: some View {
        Section {
            // Keyed by the tab, not its terminal, so a tab that moves to a new one
            // keeps its row.
            ForEach(terminals, id: \.tabKey) { t in
                row(t)
                    .compactRow()
                    .swipeActions(edge: .leading, allowsFullSwipe: true) {
                        pinButton(t).tint(.orange)
                    }
                    // No full swipe: a stray swipe mustn't be enough to end a
                    // tab's process.
                    .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                        // Not a destructive role: the list removes the row itself,
                        // and Undo puts it back.
                        if t.closable {
                            Button {
                                close(t)
                            } label: {
                                Label("Close", systemImage: "xmark")
                            }
                            .tint(.red)
                        }
                        renameButton(t).tint(.gray)
                    }
            }
            .onMove(perform: move)
            if creating {
                TerminalRowSkeleton()
                    .compactRow()
            }
            Button(action: onNew) {
                HStack(spacing: 8) {
                    Image(systemName: "plus")
                    Text("New tab")
                }
            }
            .disabled(creating || !canOpen)
            .compactRow()
        } header: {
            SectionTitle(text: "Tabs")
        }
    }

    /// The tab, and while its agent waits, the question it asks.
    private func row(_ t: TerminalInfo) -> some View {
        WaitingAgentRow(project: project, agent: agents[t.id], sides: 0) { onOpen(t) } row: {
            TabRow(term: t, agent: agents[t.id], share: model.tabShares.share(for: t.id), onOpen: { onOpen(t) })
                .tabMenu(term: t, agent: agents[t.id]) {
                    ShowOnMacButton(term: t)
                    pinButton(t)
                    renameButton(t)
                    TabMenuExtras(term: t, onSpawned: onSpawned, forkingIntoCopy: $forkingIntoCopy)
                    TabClaudeAccountMenu(term: t, working: agents[t.id]?.state == .working,
                                         waiting: agents[t.id]?.state == .needsYou)
                    TabMoveToMenu(term: t)
                    ShareTabButton(term: t, sharing: $sharing)
                    KeepTabOpenButton(term: t)
                    if t.closable { closeButton(t) }
                    CloseOtherTabsButton(term: t, closingOthers: $closingOthers)
                }
        }
    }

    private func pinButton(_ t: TerminalInfo) -> some View {
        Button {
            model.pinTerminal(project, id: t.id)
        } label: {
            Label(t.pinned ? "Unpin" : "Pin", systemImage: t.pinned ? "pin.slash" : "pin")
        }
    }

    private func renameButton(_ t: TerminalInfo) -> some View {
        Button {
            renaming = TabRename(t)
        } label: {
            Label("Rename", systemImage: "pencil")
        }
    }

    private func closeButton(_ t: TerminalInfo) -> some View {
        Button(role: .destructive) { close(t) } label: {
            Label("Close", systemImage: "xmark")
        }
    }

    private func close(_ t: TerminalInfo) {
        Haptics.warning()
        if model.busyAgents(in: t) > 0 {
            closingBusy = t
            return
        }
        withAnimation { model.closeTerminal(project, id: t.id) }
    }

    private func move(from source: IndexSet, to destination: Int) {
        var order = terminals.map(\.id)
        order.move(fromOffsets: source, toOffset: destination)
        model.reorderTerminals(project, order: order)
    }
}

/// The Tabs section while its list isn't known yet: placeholder rows instead of
/// an empty list someone could take for "no tabs".
struct ProjectTabsLoadingSection: View {
    var body: some View {
        Section {
            ForEach(0..<3, id: \.self) { _ in
                TerminalRowSkeleton()
                    .compactRow()
            }
        } header: {
            SectionTitle(text: "Tabs")
        }
    }
}
