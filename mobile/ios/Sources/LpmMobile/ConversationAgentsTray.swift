import Foundation

/// One agent Claude sent off, as the list over the composer shows it.
struct TrayAgent: Identifiable, Equatable {
    enum State: Equatable { case working, back, failed, stopped }

    /// The call that sent it off.
    let id: String
    let tool: ConversationTool
    let at: Date?
    let state: State

    var name: String { tool.subject.isEmpty ? tool.verb : tool.subject }
}

/// The agent whose own chat shows over a tab's, as the composer needs it: who a
/// message goes to, and whether one can still reach it.
struct OpenAgent: Equatable {
    let id: String
    let name: String
    let working: Bool

    init(_ agent: TrayAgent) {
        id = agent.id
        name = agent.name
        working = agent.state == .working
    }
}

/// Which agents the list over the composer shows, and how (desktop `agentsTray.ts`).
enum ConversationAgentsTray {
    /// What a call sent to the background says until it's back.
    static let away = "in the background"
    /// The most agent lines shown before the ones back fold into "Show N more".
    static let lines = 5

    /// Still out: at work, or sent to the background and not back. A call left
    /// running by an agent that's no longer live isn't.
    static func isOut(_ tool: ConversationTool, live: Bool) -> Bool {
        guard let run = tool.agent, !run.ended else { return false }
        return tool.note == away || (tool.state == .running && live)
    }

    /// Shows as running on its card: out, and not failed.
    static func working(_ tool: ConversationTool, live: Bool) -> Bool {
        tool.state != .failed && isOut(tool, live: live)
    }

    static func agent(_ item: ConversationItem, live: Bool) -> TrayAgent? {
        guard let tool = item.tool, tool.agent != nil else { return nil }
        return TrayAgent(id: item.id, tool: tool, at: item.at, state: state(tool, live: live))
    }

    private static func state(_ tool: ConversationTool, live: Bool) -> TrayAgent.State {
        if isOut(tool, live: live) { return .working }
        if tool.state == .failed { return .failed }
        // Over by its own transcript, though its call hasn't come back yet.
        if tool.state == .running, live { return .back }
        return tool.agentState == .running ? .stopped : .back
    }

    /// The agent that sent it off has its report.
    static func hasReported(_ tool: ConversationTool) -> Bool { tool.state == .done && tool.note != away }

    /// The agent call `id` among `items`, out or not.
    static func find(_ items: [ConversationItem], _ id: String, live: Bool) -> TrayAgent? {
        items.first { $0.id == id }.flatMap { agent($0, live: live) }
    }

    /// Every agent sent off from the turn the earliest one still out was sent in;
    /// none once all are back.
    static func agents(_ items: [ConversationItem], live: Bool) -> [TrayAgent] {
        guard let first = items.firstIndex(where: { agent($0, live: live)?.state == .working }) else { return [] }
        var start = first
        while start > 0, !items[start].startsTurn { start -= 1 }
        return items[start...].compactMap { agent($0, live: live) }
    }

    /// The lines shown: all of them, or past `lines`, the ones at work and the one
    /// open first, then the ones back as room allows, in launch order.
    static func shown(_ agents: [TrayAgent], open: String?, all: Bool) -> [TrayAgent] {
        guard !all, agents.count > lines else { return agents }
        var kept = Set(agents.filter { $0.state == .working || $0.id == open }.map(\.id))
        for agent in agents where kept.count < lines { kept.insert(agent.id) }
        return agents.filter { kept.contains($0.id) }
    }

    /// When the first of them was sent: the list's time counts from it.
    static func since(_ agents: [TrayAgent]) -> Date? {
        agents.first { $0.at != nil }?.at
    }

    /// The kind most of the agents share, which their lines leave out: only one that
    /// differs says its kind.
    static func sharedKind(_ agents: [TrayAgent]) -> String? {
        var counts: [String: Int] = [:]
        var most: String?
        for agent in agents {
            guard let kind = agent.tool.agent?.kind, !kind.isEmpty else { continue }
            counts[kind, default: 0] += 1
            if most == nil || counts[kind]! > counts[most!]! { most = kind }
        }
        return most
    }

    /// "3 working, 1 back, 1 failed".
    static func tally(_ agents: [TrayAgent]) -> String {
        [(TrayAgent.State.working, "working"), (.back, "back"), (.failed, "failed"), (.stopped, "stopped")]
            .map { state, label in (agents.filter { $0.state == state }.count, label) }
            .filter { $0.0 > 0 }
            .map { "\($0.0) \($0.1)" }
            .joined(separator: ", ")
    }

    /// An agent's state as a step's mark.
    static func tone(_ state: TrayAgent.State) -> ConversationMark.Tone {
        switch state {
        case .working: .running
        case .back: .done
        case .failed: .failed
        case .stopped: .stopped
        }
    }

    /// What an agent's line says it's at: its newest step, or how it ended.
    static func step(_ agent: TrayAgent) -> String {
        switch agent.state {
        case .working:
            let now = agent.tool.agent?.now ?? ""
            return now.isEmpty ? "Starting" : now
        case .failed:
            return agent.tool.note.isEmpty ? "Failed" : "Failed · \(agent.tool.note)"
        case .back, .stopped:
            let how = agent.state == .stopped ? "Stopped" : "Back"
            return agent.tool.agent?.steps.map { "\(how) · \(conversationCount($0, "step", "steps"))" } ?? how
        }
    }

    /// What main, Claude itself, is at while its agents are out: its own step, else
    /// "Waiting on 3 agents". `asking` while it waits for an answer, to its own question or
    /// an agent's.
    static func mainStep(_ agents: [TrayAgent], busy: Bool, asking: Bool = false, activity: String?) -> String {
        if asking { return "Waiting for your answer" }
        if busy { return activity ?? "Working" }
        let n = agents.filter { $0.state == .working }.count
        return n > 0 ? "Waiting on \(conversationCount(n, "agent", "agents"))" : "All agents are back"
    }

    /// A message for an agent at work, as Claude gets it to pass on: Claude Code has
    /// no way in for one typed at the prompt unless the agent was named. One passed on
    /// before, back to be sent again, is asked for once.
    static func forwarded(to name: String, _ text: String) -> String {
        "Pass this message on to the \"\(name)\" agent with SendMessage, word for word:\n\n\(typed(text))"
    }

    /// The message as it was written, without what asks Claude to pass it on.
    static func typed(_ text: String) -> String {
        let asked = "^Pass this message on to the \".*\" agent with SendMessage, word for word:\n\n"
        return text.replacingOccurrences(of: asked, with: "", options: .regularExpression)
    }
}

extension ConversationTool {
    /// An agent's call as its card draws it: one in the background that went quiet was
    /// left running, though the call that sent it off came back at once.
    var agentState: State {
        note == ConversationAgentsTray.away && agent?.quiet == true ? .running : state
    }
}
