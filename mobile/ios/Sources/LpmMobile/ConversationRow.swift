import Foundation

/// The conversation as it's drawn (`ConversationRow.rows`), as the desktop's
/// Conversation view draws it (src/conversation/rows.ts).
enum ConversationRow: Identifiable, Equatable {
    /// A prompt, an answer or a notice.
    case item(ConversationItem)
    /// A finished turn's closing words, which keep their actions under them: one
    /// entry when written in pieces, `lead` the pieces before `item`.
    case reply(ConversationItem, lead: [ConversationItem])
    /// Neighbouring calls on one card.
    case steps([ConversationStep])
    /// A subagent's call, on a card of its own.
    case agent(ConversationItem)
    /// The to-do list a to-do update left, by the update's id.
    case plan(id: String, todos: [ConversationTodo])
    /// A finished turn's work, behind one line.
    case work(ConversationWork)
    /// Where a day starts, above the entry `first`.
    case day(Date, first: String)
    /// Above a prompt sent `hours` after what came before it, the same day.
    case gap(hours: Int, first: String)
    case turnEnd(ConversationTurnEnd)

    var id: String {
        switch self {
        case .item(let item), .reply(let item, _), .agent(let item): return item.id
        case .plan(let id, _): return id
        case .steps(let steps): return "steps:" + (steps.first?.firstCall?.id ?? "")
        case .work(let work): return "work:" + work.turn
        case .day(_, let first): return "day:" + first
        case .gap(_, let first): return "gap:" + first
        case .turnEnd(let end): return "turnEnd:" + end.turn
        }
    }

    /// Whether entry `id` is in this row, folded away or not.
    func holds(_ id: String) -> Bool {
        switch self {
        case .item(let item), .agent(let item): return item.id == id
        case .reply(let item, let lead): return item.id == id || lead.contains { $0.id == id }
        case .plan(let plan, _): return plan == id
        case .steps(let steps): return steps.contains { $0.calls.contains { $0.id == id } }
        case .work(let work): return work.rows.contains { $0.holds(id) }
        case .day, .gap, .turnEnd: return false
        }
    }
}

/// One line of a run of steps: a call, or neighbouring reads and searches as one.
enum ConversationStep: Identifiable, Equatable {
    case tool(ConversationItem)
    case lookups([ConversationItem])

    var id: String {
        switch self {
        case .tool(let item): return item.id
        case .lookups(let items): return "lookups:" + (items.first?.id ?? "")
        }
    }

    var calls: [ConversationItem] {
        switch self {
        case .tool(let item): return [item]
        case .lookups(let items): return items
        }
    }

    var firstCall: ConversationItem? { calls.first }
}

/// A finished turn's work, between its prompt and its answer.
struct ConversationWork: Equatable {
    /// The turn's prompt.
    let turn: String
    let worked: TimeInterval?
    let steps: Int
    /// Files edited.
    let edited: Int
    /// Commands run.
    let ran: Int
    let rows: [ConversationRow]
    /// Calls still failed when the turn ended, shown without opening it.
    var failed: [ConversationItem] = []
    /// Failed calls a later run of the same step put right.
    var fixed = 0

    /// "1 failed", while a call is.
    var failedLabel: String? { failed.isEmpty ? nil : "\(failed.count) failed" }
    /// "1 failed, then passed": failures a later run of the same step put right.
    var fixedLabel: String? { fixed == 0 ? nil : "\(fixed) failed, then passed" }
}

/// "14 steps, edited 3 files, ran 4 commands".
func workLabel(steps: Int, edited: Int, ran: Int) -> String {
    [
        conversationCount(steps, "step", "steps"),
        edited > 0 ? "edited \(conversationCount(edited, "file", "files"))" : nil,
        ran > 0 ? "ran \(conversationCount(ran, "command", "commands"))" : nil,
    ]
    .compactMap { $0 }
    .joined(separator: ", ")
}

/// "An hour later", "3 hours later".
func gapLabel(hours: Int) -> String {
    hours == 1 ? "An hour later" : "\(hours) hours later"
}

/// "Read 3 files", "Searched twice", "Read 2 files, searched once" — or what the
/// last call is at while the agent is still going.
func lookupsLabel(_ items: [ConversationItem], live: Bool) -> String {
    let calls = items.compactMap(\.tool).filter(\.isLookup)
    if live, let last = calls.last, last.state == .running {
        return last.what == "read" ? "Reading…" : "Searching…"
    }
    let reads = calls.filter { $0.what == "read" }.count
    let searches = calls.count - reads
    let times = searches == 1 ? "once" : searches == 2 ? "twice" : "\(searches) times"
    if reads == 0 { return "Searched \(times)" }
    let read = "Read \(conversationCount(reads, "file", "files"))"
    return searches == 0 ? read : "\(read), searched \(times)"
}

func conversationCount(_ n: Int, _ one: String, _ many: String) -> String {
    "\(n.formatted()) \(n == 1 ? one : many)"
}

extension ConversationItem {
    /// The entry in a few words, for the button back to the end: a prompt's or an
    /// answer's first line, a call's verb and subject, a notice.
    var preview: String {
        let words: String
        switch kind {
        case .prompt(let text, _), .notice(let text, _): words = Self.firstLine(text)
        case .text(let text): words = MarkdownText.plainText(Self.firstLine(text))
        case .tool(let tool): words = tool.subject.isEmpty ? tool.verb : "\(tool.verb) \(tool.subject)"
        }
        let line = words.trimmingCharacters(in: .whitespaces)
        guard line.count > Self.previewLength else { return line }
        return line.prefix(Self.previewLength - 1).trimmingCharacters(in: .whitespaces) + "…"
    }

    private static let previewLength = 40

    private static func firstLine(_ text: String) -> String {
        text.split(whereSeparator: \.isNewline).first { !$0.allSatisfy(\.isWhitespace) }.map(String.init) ?? ""
    }
}
