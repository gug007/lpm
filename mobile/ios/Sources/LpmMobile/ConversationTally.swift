import Foundation

/// One kind of step a finished turn's work line counts: "read 3", with its icon
/// (the desktop's conversation/workTally.ts).
struct ConversationWorkPart: Equatable, Identifiable {
    /// In the order a turn usually goes.
    enum Kind: CaseIterable {
        case agents, read, searched, edited, ran, other

        /// The desktop's lucide Bot, FileText, Search, Pencil, SquareTerminal and Ellipsis.
        var icon: String {
            switch self {
            case .agents: return "cpu"
            case .read: return "doc.text"
            case .searched: return "magnifyingglass"
            case .edited: return "pencil"
            case .ran: return "terminal"
            case .other: return "ellipsis"
            }
        }

        func text(_ n: Int) -> String {
            switch self {
            case .agents: return n == 1 ? "1 agent" : "\(n) agents"
            case .read: return "read \(n)"
            case .searched: return "searched \(n)"
            case .edited: return "edited \(n)"
            case .ran: return "ran \(n)"
            case .other: return "\(n) more"
            }
        }
    }

    let kind: Kind
    let text: String

    var id: Kind { kind }

    /// Nil for none of `kind`.
    init?(_ kind: Kind, _ n: Int) {
        guard n > 0 else { return nil }
        self.kind = kind
        text = kind.text(n)
    }
}

extension ConversationWork {
    /// What `work` came to, by kind of step: a subagent counts as an agent rather than
    /// as what kind of call it is, and edits count the files they changed.
    init(turn: String, worked: TimeInterval?, tally work: ArraySlice<ConversationItem>, rows: [ConversationRow]) {
        let calls = work.compactMap(\.tool).filter { $0.todos == nil && !$0.isThought }
        let edited = Set(calls.filter { $0.what == "edit" && $0.state == .done && !$0.path.isEmpty }.map(\.path))
        let of = { (what: String) in calls.filter { $0.what == what && $0.agent == nil }.count }
        let parts = [
            ConversationWorkPart(.agents, calls.filter { $0.agent != nil }.count),
            ConversationWorkPart(.read, of("read")),
            ConversationWorkPart(.searched, of("search")),
            ConversationWorkPart(.edited, edited.count),
            ConversationWorkPart(.ran, of("run")),
            ConversationWorkPart(.other, of("other")),
        ].compactMap { $0 }
        self.init(turn: turn, worked: worked, parts: parts, rows: rows, failures: ConversationFailures(calls),
                  steps: calls.count)
    }
}

/// A turn's items, each failed call marked `retried` when a later run of the same step
/// put it right, so it draws as tried again rather than as a failure, or `gotPast` when
/// another step worked after it (the desktop's markFailures).
func markFailures(_ turn: [ConversationItem]) -> [ConversationItem] {
    func stillFailed(_ call: ConversationTool) -> Bool { call.state == .failed && !call.retried }
    guard turn.contains(where: { $0.tool.map(stillFailed) == true }) else { return turn }
    var items = turn
    var workedLater: Set<[String]> = []
    for i in turn.indices.reversed() {
        guard let call = turn[i].tool else { continue }
        let step = [call.what, call.subject, call.path]
        if call.state == .done, call.todos == nil, !call.isThought {
            workedLater.insert(step)
        } else if stillFailed(call), !workedLater.isEmpty {
            items[i] = turn[i].marked(workedLater.contains(step) ? \.retried : \.gotPast)
        }
    }
    return items
}

/// How many of a run of calls failed, as its line says it.
struct ConversationFailures: Equatable {
    /// Calls still failed.
    var failed = 0
    /// Failed calls a later run of the same step put right: retried.
    var fixed = 0
    /// Nothing worked after one still failed: the one to look at, so it's told in red.
    var stuck = false

    init(_ calls: [ConversationTool]) {
        let open = calls.filter { $0.state == .failed && !$0.retried }
        failed = open.count
        fixed = calls.filter(\.retried).count
        stuck = open.contains { !$0.gotPast }
    }

    /// "1 failed", while a call is.
    var failedLabel: String? { failed == 0 ? nil : "\(failed) failed" }
    /// "1 retried".
    var fixedLabel: String? { fixed == 0 ? nil : "\(fixed) retried" }
}

/// Edits made one after another in a finished turn, added up for their one line:
/// "Edited 3 files" +24 −2.
struct ConversationEditsSum: Equatable {
    /// Files by path; an edit without one counts on its own.
    let files: Int
    let added: Int
    let removed: Int

    init(_ items: [ConversationItem]) {
        let calls = items.compactMap { item in item.tool.map { (item.id, $0) } }
        files = Set(calls.map { id, call in call.path.isEmpty ? id : call.path }).count
        added = calls.reduce(0) { $0 + ($1.1.added ?? 0) }
        removed = calls.reduce(0) { $0 + ($1.1.removed ?? 0) }
    }

    var label: String { "Edited \(conversationCount(files, "file", "files"))" }
}

/// Subagents sent off together: how many still work, failed or were stopped
/// ("2 running", "1 failed, 1 stopped"), or "all done".
func agentsStatus(_ items: [ConversationItem], live: Bool) -> String {
    let tones = items.compactMap(\.tool).map { ConversationMark.tone(state: $0.agentState, running: ConversationAgentsTray.working($0, live: live)) }
    let status: [String] = [ConversationMark.Tone.running, .failed, .stopped].compactMap { tone in
        let n = tones.filter { $0 == tone }.count
        return n > 0 ? "\(n) \(tone.word.lowercased())" : nil
    }
    return status.isEmpty ? "all done" : status.joined(separator: ", ")
}
