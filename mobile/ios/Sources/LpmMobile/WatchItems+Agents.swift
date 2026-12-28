import Foundation
import UserNotifications

/// The Watch's list past the notifications: an agent that still waits after its
/// notification was cleared, or that never had one, stays until it's answered.
extension WatchItems {
    private static let agentPrefix = "agent:"

    /// `noted`, the items the notifications make, without those whose agent has moved on
    /// since, and with the waiting agents they leave out.
    static func items(_ shown: [Shown], categories: Set<UNNotificationCategory>, agents: WatchAgents) -> [WatchItem] {
        let standing = shown.filter { !$0.isOver(agents) }
        let noted = items(standing, categories: categories)
        let listed = Set(noted.map(\.id))
        let named = standing.filter { listed.contains($0.id) }
        let others = agents.waiting.filter { agent in !named.contains { $0.isAbout(agent) } }
        return ordered(noted + others.map(item))
    }

    static func ordered(_ items: [WatchItem]) -> [WatchItem] {
        items.sorted { a, b in a.kind.blocks != b.kind.blocks ? a.kind.blocks : a.date > b.date }
    }

    static func id(_ agent: WatchAgents.Agent) -> String {
        agentPrefix + WatchAgents.identity(agent.macId, agent.row.project, agent.row.key)
    }

    static func isAgent(_ id: String) -> Bool { id.hasPrefix(agentPrefix) }

    private static func item(_ agent: WatchAgents.Agent) -> WatchItem {
        // Refused once, what was read is no longer what the agent asks.
        let ask = agent.row.ask.flatMap { $0.options.isEmpty ? nil : $0 }
        let buttons = ask?.watchButtons ?? []
        let kind = kind(of: buttons.map(\.id))
        let details = ask?.details.split(separator: "\n").map(String.init) ?? []
        return WatchItem(id: id(agent), kind: kind, title: agent.project, from: agent.row.title,
                         headline: ask.flatMap { $0.question.isEmpty ? nil : $0.question } ?? "Waiting for you",
                         details: details, code: kind == .permission ? code(in: details) : nil,
                         date: Date(millis: agent.row.since ?? agent.asOf), buttons: buttons,
                         asOf: Date(millis: agent.asOf), demo: agent.macId == DemoServer.serverId ? true : nil,
                         asked: ask.map(asked))
    }

    static func asked(_ ask: AgentWidgetAsk) -> WatchQuestion { WatchQuestion(dialog: ask.id, ts: ask.ts) }
}

private extension WatchItems.Shown {
    private func string(_ key: String) -> String { content.userInfo[key] as? String ?? "" }

    /// An automation's question has a status key of its own, which no agent reports.
    private var isAgent: Bool { string("target") != "automation" && !string("statusKey").isEmpty }

    func isAbout(_ agent: WatchAgents.Agent) -> Bool {
        isAgent && string("project") == agent.row.project && string("statusKey") == agent.row.key
            && PushPayload.serverIdsMatch(string("serverId"), agent.macId)
    }

    func isOver(_ agents: WatchAgents) -> Bool {
        guard isAgent else { return false }
        let at = content.userInfo["ts"] as? Int ?? Int(date.timeIntervalSince1970 * 1000)
        return agents.movedOn(macId: string("serverId"), project: string("project"), key: string("statusKey"),
                              blocks: string("status") == "Waiting", at: at)
    }
}

extension AgentWidgetAsk {
    /// The buttons the wait's notification would have: the box for words first on a
    /// permission prompt, as `AgentAlertDialog.category` puts it, and last on a question.
    var watchButtons: [WatchButton] {
        let allows = options.contains { $0.action == .allow }
        let presses = options.map { option in
            WatchButton(id: option.action == .allow || option.action == .deny
                            ? option.action.identifier : option.action.identifier(option: option.key),
                        title: option.label, written: false, destructive: option.action == .deny, placeholder: "")
        }
        guard let input else { return presses }
        let box = WatchButton(id: AgentAnswerAction.input.identifier(option: input.key), title: input.title,
                              written: true, destructive: false,
                              placeholder: allows ? "What to do instead…" : "Answer…",
                              suggestions: allows ? WatchSuggestions.instead : [])
        return allows ? [box] + presses : presses + [box]
    }
}

extension AgentAnswer {
    /// A press on the Watch for an agent whose notification is gone. Nil for a button the
    /// agent's question doesn't have, or a written one without words.
    init?(_ agent: WatchAgents.Agent, action identifier: String, text: String?) {
        guard let ask = agent.row.ask, let terminal = agent.row.terminalId,
              let button = ask.watchButtons.first(where: { $0.id == identifier }),
              let action = AgentAnswerAction(identifier: identifier) else { return nil }
        if button.written, text?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true { return nil }
        let key = action == .allow
            ? ask.options.first { $0.action == .allow }?.key : AgentAnswerAction.option(in: identifier)
        serverId = agent.macId
        project = agent.row.project
        projectLabel = agent.project
        self.terminal = agent.row.title
        terminalId = terminal
        self.key = agent.row.key
        ts = ask.ts
        self.action = action
        self.text = button.written ? text : nil
        dialog = ask.id
        option = action == .deny ? nil : key
    }
}
