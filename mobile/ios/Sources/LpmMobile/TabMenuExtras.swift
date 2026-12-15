import SwiftUI

/// The tab menu items a Mac offers when it takes them (`tabMenu`), each only for
/// a tab the desktop's own menu offers it for: the conversation title, a fork
/// here or in a copy of the project, and (`continueInAgent`) another agent to
/// continue the conversation in.
struct TabMenuExtras: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    let onSpawned: (TerminalInfo) -> Void
    @Binding var forkingIntoCopy: TerminalInfo?

    var body: some View {
        if model.canUseTabMenu {
            if term.canTitle {
                Button { model.useConversationTitle(term) } label: {
                    Label("Use Conversation Title", systemImage: "sparkles")
                }
            }
            if term.canFork {
                Button { model.forkTerminal(term, onSpawn: onSpawned) } label: {
                    Label("Fork Session", systemImage: "arrow.triangle.branch")
                }
            }
            if term.canForkCopy {
                Button { forkingIntoCopy = term } label: {
                    Label("Fork into Copy", systemImage: "plus.square.on.square")
                }
            }
        }
        let targets = model.continueTargets(term)
        if !targets.isEmpty {
            Menu {
                ForEach(targets, id: \.cli) { agent in
                    Button(agent.name) { model.continueInAgent(term, agent: agent, onSpawn: onSpawned) }
                }
            } label: {
                Label("Continue In", systemImage: "arrowshape.turn.up.right")
            }
        }
    }
}

/// Show on <computer>, first in the menu: lpm comes forward there with the tab
/// selected.
struct ShowOnMacButton: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo

    var body: some View {
        if let place = model.revealTabPlace {
            Section {
                Button { model.revealOnMac(term) } label: {
                    Label("Show on \(place)", systemImage: "desktopcomputer")
                }
            }
        }
    }
}

/// Share Tab…, after Move To as on the desktop, on a Mac that shares tabs.
struct ShareTabButton: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    @Binding var sharing: TerminalInfo?

    var body: some View {
        if model.tabShares.available {
            Button { sharing = term } label: {
                Label("Share Tab…", systemImage: "person.2")
            }
        }
    }
}

/// Close Other Tabs, below Close as on the desktop; only while there are other
/// unpinned tabs to close.
struct CloseOtherTabsButton: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    @Binding var closingOthers: TerminalInfo?

    var body: some View {
        if model.canUseTabMenu && !model.otherClosableTerminals(term).isEmpty {
            Button(role: .destructive) { closingOthers = term } label: {
                Label("Close Other Tabs", systemImage: "xmark.square")
            }
        }
    }
}

extension View {
    /// The two tab menu items that ask first, as the desktop's do: a fork into a
    /// new copy of the project, and closing the other tabs.
    /// `at`: the conversation entry a fork from a message ends with.
    func tabMenuConfirmations(forkingIntoCopy: Binding<TerminalInfo?>,
                              closingOthers: Binding<TerminalInfo?>, at: String? = nil) -> some View {
        modifier(TabMenuConfirmations(forkingIntoCopy: forkingIntoCopy, closingOthers: closingOthers, at: at))
    }
}

private struct TabMenuConfirmations: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var forkingIntoCopy: TerminalInfo?
    @Binding var closingOthers: TerminalInfo?
    let at: String?

    private var othersCount: Int { closingOthers.map { model.otherClosableTerminals($0).count } ?? 0 }
    private var othersNoun: String { othersCount == 1 ? "Tab" : "Tabs" }
    private var othersBusy: Int {
        closingOthers.map { model.otherClosableTerminals($0).reduce(0) { $0 + model.busyAgents(in: $1) } } ?? 0
    }
    private var busyNote: String {
        switch othersBusy {
        case 0: ""
        case 1: "An agent is still working. "
        default: "\(othersBusy) agents are still working. "
        }
    }

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Fork into a Copy",
                                isPresented: Binding(get: { forkingIntoCopy != nil },
                                                     set: { if !$0 { forkingIntoCopy = nil } }),
                                titleVisibility: .visible, presenting: forkingIntoCopy) { t in
                Button("Create Copy") {
                    Haptics.tap()
                    model.forkTerminalIntoCopy(t, at: at)
                }
                Button("Cancel", role: .cancel) {}
            } message: { t in
                Text("Create a copy of this project and continue the “\(t.title)” conversation there. The original keeps running here.")
            }
            .confirmationDialog("Close \(othersCount) Other \(othersNoun)?",
                                isPresented: Binding(get: { closingOthers != nil },
                                                     set: { if !$0 { closingOthers = nil } }),
                                titleVisibility: .visible, presenting: closingOthers) { t in
                if othersBusy > 0 && model.canCloseWhenDone {
                    Button("Close When Done") {
                        Haptics.tap()
                        withAnimation { model.closeOtherTerminals(keeping: t, whenDone: true) }
                    }
                }
                Button("Close \(othersCount) \(othersNoun)", role: .destructive) {
                    Haptics.warning()
                    withAnimation { model.closeOtherTerminals(keeping: t) }
                }
                Button("Cancel", role: .cancel) {}
            } message: { _ in
                Text(busyNote + "Whatever is running in them stops. Pinned tabs stay open.")
            }
    }
}
