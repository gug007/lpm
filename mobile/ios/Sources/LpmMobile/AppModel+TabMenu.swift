import Foundation

/// A tab closed on this phone that can still be brought back, and where it sat.
struct PendingTabClose: Equatable {
    let tab: TerminalInfo
    let index: Int
}

/// An agent a conversation can continue in, named as the desktop's menu names it.
struct HandoffAgent: Hashable {
    let cli: String
    let name: String

    static let all = [
        HandoffAgent(cli: "claude", name: "Claude Code"),
        HandoffAgent(cli: "codex", name: "Codex"),
        HandoffAgent(cli: "gemini", name: "Gemini"),
        HandoffAgent(cli: "opencode", name: "OpenCode"),
    ]
}

/// The tab menu: closing with undo, or once its agent is done, forking a tab's conversation here or into a
/// copy of the project, giving a tab back its conversation title, and closing
/// every other tab — what the desktop's tab menu offers.
extension AppModel {
    static let undoCloseSeconds: TimeInterval = 5

    /// The Mac takes fork / title / close-others (`tabMenu`).
    var canUseTabMenu: Bool {
        client?.hostFeatures.contains(LpmClient.tabMenuFeature) == true
    }

    /// Close a tab. It leaves the list at once but reaches the Mac only once the
    /// undo window passes, so Undo has nothing to put back there.
    func closeTerminal(_ project: String, id: String) {
        finishPendingTabClose()
        guard let index = terminals[project]?.firstIndex(where: { $0.id == id }),
              let tab = terminals[project]?[index] else {
            hideClosingTerminal(project, id: id)
            sendClose(project, id: id)
            return
        }
        hideClosingTerminal(project, id: id)
        pendingTabClose = PendingTabClose(tab: tab, index: index)
        let work = DispatchWorkItem { [weak self] in self?.finishPendingTabClose() }
        pendingTabCloseWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.undoCloseSeconds, execute: work)
    }

    func undoTabClose() {
        guard let pending = takePendingTabClose() else { return }
        unhideClosingTerminal(pending.tab, at: pending.index)
        loadTerminals(pending.tab.project)
    }

    /// Send a close still waiting on its undo now.
    func finishPendingTabClose() {
        guard let pending = takePendingTabClose() else { return }
        sendClose(pending.tab.project, id: pending.tab.id)
    }

    /// The agents a close of the tab would end mid-task.
    func busyAgents(in term: TerminalInfo) -> Int {
        projects.first { $0.name == term.project }?.busyAgents(in: term.id) ?? 0
    }

    /// The Mac lets a tab's agent finish before it closes it (`closeWhenDone`).
    var canCloseWhenDone: Bool {
        client?.hostFeatures.contains(LpmClient.closeWhenDoneFeature) == true
    }

    /// Have the Mac close the tab once its agent is done. It stays listed until then.
    func closeTerminalWhenDone(_ term: TerminalInfo) {
        guard canCloseWhenDone else { return }
        client?.closeTerminal(project: term.project, id: term.id, whenDone: true)
        reloadTerminalsSoon(term.project)
    }

    func keepTerminalOpen(_ term: TerminalInfo) {
        guard canCloseWhenDone else { return }
        client?.keepTerminal(project: term.project, id: term.id)
        reloadTerminalsSoon(term.project)
    }

    /// Continue the tab's conversation in a new tab beside it, then open that tab.
    /// From a Claude conversation's entry `at`, the fork ends with that entry's turn.
    func forkTerminal(_ term: TerminalInfo, at: String? = nil, onSpawn: ((TerminalInfo) -> Void)? = nil) {
        guard canUseTabMenu, term.canFork else { return }
        spawnTerminal(term.project, verb: "Fork Session", onSpawn: onSpawn) {
            $0.forkTerminal(project: term.project, id: term.id, at: at)
        }
    }

    /// Ask about `words` of the conversation's entry `at` in a fork, where they wait
    /// quoted in the composer. Only Claude's conversation can be cut at an entry.
    func askAside(_ term: TerminalInfo, at: String, about words: String, onSpawn: @escaping (TerminalInfo) -> Void) {
        forkTerminal(term, at: term.cli == "claude" ? at : nil) { [weak self] fork in
            self?.composerStore(for: fork.id, project: fork.project, label: fork.label)
                .appendParagraph(quotedLines(words))
            onSpawn(fork)
        }
    }

    /// Continue the tab's conversation in a fresh copy of the project, which joins
    /// the projects list once the Mac has made it.
    func forkTerminalIntoCopy(_ term: TerminalInfo, at: String? = nil) {
        guard canUseTabMenu, term.canForkCopy else { return }
        client?.forkTerminalCopy(project: term.project, id: term.id, at: at)
    }

    /// The Mac continues a tab's conversation in another agent (`continueInAgent`).
    var canContinueInAgent: Bool {
        client?.hostFeatures.contains(LpmClient.continueInAgentFeature) == true
    }

    /// The agents a tab's conversation can continue in: every one but its own, in
    /// the order the desktop's Continue In lists them.
    func continueTargets(_ term: TerminalInfo) -> [HandoffAgent] {
        guard canContinueInAgent, term.canContinueIn else { return [] }
        return HandoffAgent.all.filter { $0.cli != term.cli }
    }

    /// Have the Mac save the tab's conversation to session memory and continue
    /// it in `agent`, in a new tab beside it, then open that tab.
    func continueInAgent(_ term: TerminalInfo, agent: HandoffAgent, onSpawn: ((TerminalInfo) -> Void)? = nil) {
        guard canContinueInAgent, term.canContinueIn else { return }
        spawnTerminal(term.project, verb: "Continue in \(agent.name)", onSpawn: onSpawn) {
            $0.continueInAgent(project: term.project, id: term.id, agent: agent.cli)
        }
    }

    /// Have the tab follow its conversation's title again instead of a name it
    /// was given.
    func useConversationTitle(_ term: TerminalInfo) {
        guard canUseTabMenu, term.canTitle else { return }
        client?.titleTerminal(project: term.project, id: term.id)
        reloadTerminalsSoon(term.project)
    }

    /// The Mac moves a tab to another of its projects (`moveTab`).
    var canMoveTabs: Bool {
        client?.hostFeatures.contains(LpmClient.moveTabFeature) == true
    }

    /// The projects a tab can move to: the Mac's others, on the Mac itself, as
    /// the desktop's Move To lists them.
    func moveDestinations(_ term: TerminalInfo) -> [Project] {
        guard let from = projects.first(where: { $0.name == term.project }), !from.isRemote else { return [] }
        return projects
            .filter { $0.name != term.project && !$0.isRemote }
            .sorted { $0.label.localizedCompare($1.label) == .orderedAscending }
    }

    /// Hand the tab to another project. It keeps running where it is; the Mac
    /// lists it there, with its agent, from now on.
    func moveTerminal(_ term: TerminalInfo, to project: Project) {
        guard canMoveTabs else { return }
        client?.moveTerminal(project: term.project, id: term.id, to: project.name)
        reloadTerminalsSoon(term.project)
        reloadTerminalsSoon(project.name)
    }

    /// The unpinned tabs Close Other Tabs would close.
    func otherClosableTerminals(_ term: TerminalInfo) -> [TerminalInfo] {
        (terminals[term.project] ?? []).filter { $0.id != term.id && !$0.pinned }
    }

    /// Close every other unpinned tab of the project, for good, as the desktop's
    /// Close Other Tabs does: at once, or `whenDone`, those with an agent mid-task
    /// once it is done.
    func closeOtherTerminals(keeping term: TerminalInfo, whenDone: Bool = false) {
        guard canUseTabMenu, !whenDone || canCloseWhenDone else { return }
        finishPendingTabClose()
        let others = otherClosableTerminals(term)
        guard !others.isEmpty else { return }
        for other in others where !whenDone || busyAgents(in: other) == 0 {
            hideClosingTerminal(term.project, id: other.id)
            awaitClosedTerminal(term.project, id: other.id)
        }
        client?.closeOtherTerminals(project: term.project, id: term.id, whenDone: whenDone)
        if whenDone { reloadTerminalsSoon(term.project) }
    }

    private func takePendingTabClose() -> PendingTabClose? {
        pendingTabCloseWork?.cancel()
        pendingTabCloseWork = nil
        defer { pendingTabClose = nil }
        return pendingTabClose
    }

    private func sendClose(_ project: String, id: String) {
        client?.closeTerminal(project: project, id: id)
        awaitClosedTerminal(project, id: id)
    }
}
