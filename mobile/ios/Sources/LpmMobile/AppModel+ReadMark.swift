import Foundation

/// What a session says of its finished agent.
enum SessionReadMark: Equatable {
    case unread
    /// Marked since the screen opened. `undo`: the Mac kept the agent, so it can be
    /// made unread again.
    case read(undo: Bool)
}

/// Reading a session leaves its agent unread here and on the Mac, so it isn't lost to
/// whoever carries on there: only Mark as Read, or the agent's next turn, clears it.
extension AppModel {
    /// The tab's agent once its turn ended, read or not.
    func finishedAgent(terminal id: String, project name: String) -> ProjectAgentRow? {
        guard let project = projects.first(where: { $0.name == name }) else { return nil }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        return projectAgentList(project, now: now, tabTitles: [:])
            .first { $0.terminalId == id }
            .flatMap { $0.state.isFinished ? $0 : nil }
    }

    func readMark(_ source: AnswerSource) -> SessionReadMark? {
        let agent = finishedAgent(terminal: source.terminal, project: source.project)
        if let agent, !agent.seen { return .unread }
        guard conversations.seen.wasMarkedRead(source.terminal, at: lastEntry(source.terminal)) else { return nil }
        return .read(undo: agent.map(canMarkAgentUnread) ?? false)
    }

    func markSessionRead(terminal: String, project: String) {
        Haptics.tap()
        conversations.seen.markRead(terminal, at: lastEntry(terminal))
        markTerminalSeen(project: project, paneId: terminal)
    }

    func markSessionUnread(terminal: String, project: String) {
        guard let agent = finishedAgent(terminal: terminal, project: project) else { return }
        conversations.seen.markRead(terminal, at: nil)
        markAgentUnread(agent, project: project)
    }

    private func lastEntry(_ terminal: String) -> String? { conversations.list(terminal).items.last?.id }
}
