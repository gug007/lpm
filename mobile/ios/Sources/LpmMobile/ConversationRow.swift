import Foundation

/// The conversation as it's drawn (`ConversationRow.rows`), as the desktop's
/// Conversation view draws it (src/conversation/rows.ts).
enum ConversationRow: Identifiable, Equatable {
    /// A prompt, an answer or a notice.
    case item(ConversationItem)
    /// A finished turn's closing words, which keep their actions under them: one
    /// entry when written in pieces, `lead` the pieces before `item`, and `meta`
    /// what the turn ran on and took.
    case reply(ConversationItem, lead: [ConversationItem], meta: ConversationReplyMeta? = nil)
    /// Neighbouring calls on one card; `over` once the agent has written past them in a
    /// turn still going, when they fold behind one line.
    case steps([ConversationStep], over: Bool = false)
    /// A subagent's call, on a card of its own.
    case agent(ConversationItem)
    /// Subagents sent off together, one after another with nothing between.
    case agents([ConversationItem])
    /// A plan the agent put up for approval, as a document of its own.
    case proposal(ConversationItem)
    /// The to-do list a to-do update left, by the update's id.
    case plan(id: String, todos: [ConversationTodo])
    /// A finished turn's work, behind one line.
    case work(ConversationWork)
    /// Where a day starts, above the entry `first`.
    case day(Date, first: String)
    /// Above a prompt sent `hours` after what came before it, the same day.
    case gap(hours: Int, first: String)
    case turnEnd(ConversationTurnEnd)
    /// A stop that ended its turn, and where the turn had got to.
    case stopped(ConversationItem, recap: ConversationStopRecap)
    /// Where this chat and a fork of it part.
    case fork(ConversationForkMark)

    var id: String {
        switch self {
        case .item(let item), .reply(let item, _, _), .agent(let item), .proposal(let item), .stopped(let item, _):
            return item.id
        case .agents(let items): return "agents:" + (items.first?.id ?? "")
        case .plan(let id, _): return id
        case .steps(let steps, _): return "steps:" + (steps.first?.firstCall?.id ?? "")
        case .work(let work): return "work:" + work.turn
        case .day(_, let first): return "day:" + first
        case .gap(_, let first): return "gap:" + first
        case .turnEnd(let end): return "turnEnd:" + end.turn
        case .fork(let mark): return "fork:" + mark.id
        }
    }

    /// The row of the reply the last turn ended on.
    static func lastReply(_ rows: [ConversationRow]) -> String? {
        for row in rows.reversed() {
            switch row {
            case .reply: return row.id
            case .item(let item) where item.startsTurn: return nil
            default: continue
            }
        }
        return nil
    }

    /// Whether entry `id` is in this row, folded away or not.
    func holds(_ id: String) -> Bool {
        switch self {
        case .item(let item), .agent(let item), .proposal(let item), .stopped(let item, _): return item.id == id
        case .reply(let item, let lead, _): return item.id == id || lead.contains { $0.id == id }
        case .agents(let items): return items.contains { $0.id == id }
        case .plan(let plan, _): return plan == id
        case .steps(let steps, _): return steps.contains { $0.calls.contains { $0.id == id } }
        case .work(let work): return work.rows.contains { $0.holds(id) }
        case .day, .gap, .turnEnd, .fork: return false
        }
    }
}

/// One line of a run of steps: a call, neighbouring reads and searches as one,
/// neighbouring commands that are over as one, or in a finished turn's work,
/// neighbouring edits as one.
enum ConversationStep: Identifiable, Equatable {
    case tool(ConversationItem)
    case lookups([ConversationItem])
    case commands([ConversationItem])
    case edits([ConversationItem])

    var id: String {
        switch self {
        case .tool(let item): return item.id
        case .lookups(let items): return "lookups:" + (items.first?.id ?? "")
        case .commands(let items): return "commands:" + (items.first?.id ?? "")
        case .edits(let items): return "edits:" + (items.first?.id ?? "")
        }
    }

    var calls: [ConversationItem] {
        switch self {
        case .tool(let item): return [item]
        case .lookups(let items), .commands(let items), .edits(let items): return items
        }
    }

    var firstCall: ConversationItem? { calls.first }
}

/// A finished turn's work, between its prompt and its answer, and what it came to
/// by kind of step (`parts`).
struct ConversationWork: Equatable {
    /// The turn's prompt.
    let turn: String
    let worked: TimeInterval?
    /// What the work did, a part a kind in the order a turn usually goes, leaving out
    /// what's none: "1 agent", "read 3", "searched 1", "edited 5", "ran 2", "2 more".
    let parts: [ConversationWorkPart]
    var rows: [ConversationRow]
    /// Calls still failed when the turn ended, shown without opening it.
    var failed: [ConversationItem] = []
    /// Failed calls a later run of the same step put right: retried.
    var fixed = 0
    /// Calls the work made, thoughts aside.
    var steps = 0

    /// Whether none of the calls worked: one failure among calls that did is told by
    /// its red count, not by the line's mark.
    var allFailed: Bool { !failed.isEmpty && failed.count == steps }

    /// "1 failed", while a call is.
    var failedLabel: String? { failed.isEmpty ? nil : "\(failed.count) failed" }
    /// "1 retried": failures a later run of the same step put right.
    var fixedLabel: String? { fixed == 0 ? nil : "\(fixed) retried" }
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

/// "Ran 6 commands".
func commandsLabel(_ items: [ConversationItem]) -> String {
    "Ran \(conversationCount(items.filter { $0.tool?.what == "run" }.count, "command", "commands"))"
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
        case .teammate(let messages): words = messages.map { "\($0.name): \($0.gist)" }.joined(separator: " · ")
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
