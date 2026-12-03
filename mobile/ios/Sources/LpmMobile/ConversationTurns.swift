import Foundation

/// What a finished turn came to, under its last entry: how long the agent worked and
/// the files it changed.
struct ConversationTurnEnd: Equatable {
    /// The turn's prompt.
    let turn: String
    let worked: TimeInterval?
    let changes: ConversationChanges?
}

/// The files a turn changed, added up from its edits.
struct ConversationChanges: Equatable {
    struct File: Equatable, Identifiable {
        let path: String
        let name: String
        var added: Int?
        var removed: Int?
        /// The turn made it.
        var created = false

        var id: String { path }
    }

    let files: [File]

    var added: Int { files.reduce(0) { $0 + ($1.added ?? 0) } }
    var removed: Int { files.reduce(0) { $0 + ($1.removed ?? 0) } }

    /// Only for more than one edit: a single one's line already says it all.
    init?(_ items: ArraySlice<ConversationItem>) {
        let edits = items.compactMap(\.tool).filter { $0.what == "edit" && $0.state == .done && !$0.path.isEmpty }
        guard edits.count > 1 else { return nil }
        var files: [File] = []
        for edit in edits {
            if let at = files.firstIndex(where: { $0.path == edit.path }) {
                files[at].added = Self.sum(files[at].added, edit.added)
                files[at].removed = Self.sum(files[at].removed, edit.removed)
            } else {
                let name = edit.subject.isEmpty ? (edit.path as NSString).lastPathComponent : edit.subject
                files.append(File(path: edit.path, name: name, added: edit.added, removed: edit.removed,
                                  created: edit.verb == "Created"))
            }
        }
        self.files = files
    }

    private static func sum(_ a: Int?, _ b: Int?) -> Int? {
        a == nil && b == nil ? nil : (a ?? 0) + (b ?? 0)
    }
}

extension ConversationRow {
    /// A prompt this long after what came before is a new sitting.
    static let gapAfter: TimeInterval = 3600

    /// The rows for `items`, oldest first:
    /// - neighbouring steps share one card, reads and searches among them folding
    ///   into one line, and a subagent gets a card of its own;
    /// - a finished turn's work, from its prompt to its answer, folds behind one
    ///   line, and the turn ends with the files it changed;
    /// - to-do updates draw as the list they leave: a finished turn's last one where
    ///   it happened, while the live turn's newest is pinned under the list (`livePlan`);
    /// - a finished turn's closing words are its reply, which stays out of the fold
    ///   and keeps its actions under it, drawn as one entry when written in pieces;
    /// - a day divider where the date changes, and a gap where a prompt comes over
    ///   an hour after what came before.
    /// The last turn counts as finished only once the agent isn't `live`. A run of
    /// steps breaks at `splitAt`, so the reader's "New" divider can go between two.
    static func rows(_ items: [ConversationItem], live: Bool = false, now: Date = .now,
                     splitAt: String? = nil, calendar: Calendar = .current) -> [ConversationRow] {
        var rows: [ConversationRow] = []
        var drawer = RowDrawer(calendar: calendar, today: calendar.startOfDay(for: now), splitAt: splitAt)
        let starts = items.indices.filter { $0 == 0 || items[$0].isPrompt }
        var lastAt: Date?
        for (n, start) in starts.enumerated() {
            let turn = Array(items[start..<(n + 1 < starts.count ? starts[n + 1] : items.count)])
            let finished = n < starts.count - 1 || !live
            let prompt = turn[0].isPrompt ? turn[0] : nil
            if let prompt, let at = prompt.at, let lastAt {
                let away = at.timeIntervalSince(lastAt)
                if away >= gapAfter, calendar.isDate(at, inSameDayAs: lastAt) {
                    rows.append(.gap(hours: Int(away / 3600), first: prompt.id))
                }
            }
            let plan = finished ? turn.last(where: \.isPlan)?.id : nil
            let reply = finished ? closingWords(turn) : nil
            let fold = prompt != nil && finished ? foldOf(turn) : nil
            if let prompt, let fold {
                let work = turn[1..<fold]
                rows += drawer.draw(turn[0..<1], plan: plan)
                let inner = drawer.draw(work, plan: plan)
                let worked = workedOf(turn[...])
                rows.append(.work(ConversationWork(turn: prompt.id, worked: worked, tally: work, rows: inner)))
                rows += drawer.draw(turn[fold...], plan: plan, reply: reply)
            } else {
                rows += drawer.draw(turn[...], plan: plan, reply: reply)
            }
            if finished, let end = turnEnd(turn[...], folded: fold != nil) { rows.append(.turnEnd(end)) }
            lastAt = turn.last { $0.at != nil }?.at ?? lastAt
        }
        return rows
    }

    /// A turn's closing words: the run of text that ends with its last.
    private static func closingWords(_ turn: [ConversationItem]) -> [ConversationItem]? {
        guard let last = turn.lastIndex(where: \.isText) else { return nil }
        var first = last
        while first > 0, turn[first - 1].isText { first -= 1 }
        return Array(turn[first...last])
    }

    /// Where a finished turn's answer starts: its work runs from the prompt to its
    /// closing words, the run of text that ends with its last, or to its last step
    /// when it ended without any. The agent often writes those words in more than
    /// one piece, the summary usually first. Only work with a step in it, and more
    /// than one entry, folds.
    private static func foldOf(_ turn: [ConversationItem]) -> Int? {
        var answer = turn.indices.last { $0 > 0 && turn[$0].isText }
        while let at = answer, at > 1, turn[at - 1].isText { answer = at - 1 }
        let end = answer ?? (turn.lastIndex { $0.tool != nil }.map { $0 + 1 } ?? 0)
        guard end > 1 else { return nil }
        let work = turn[1..<end]
        return work.count > 1 && work.contains { $0.tool.map { !$0.isThought } ?? false } ? end : nil
    }

    private static func workedOf(_ turn: ArraySlice<ConversationItem>) -> TimeInterval? {
        guard let start = turn.first?.at, let end = turn.last?.at else { return nil }
        let span = end.timeIntervalSince(start)
        return span >= 1 ? span : nil
    }

    private static func turnEnd(_ turn: ArraySlice<ConversationItem>, folded: Bool) -> ConversationTurnEnd? {
        guard let prompt = turn.first, prompt.isPrompt, turn.count > 1 else { return nil }
        let worked = folded ? nil : workedOf(turn)
        let changes = ConversationChanges(turn)
        guard worked != nil || changes != nil else { return nil }
        return ConversationTurnEnd(turn: prompt.id, worked: worked, changes: changes)
    }
}

/// The to-do list the live turn last left, pinned under the list while the agent
/// works on it: none once it's emptied.
func livePlan(_ items: [ConversationItem]) -> [ConversationTodo]? {
    for item in items.reversed() {
        if item.isPrompt { return nil }
        if let todos = item.tool?.todos { return todos.isEmpty ? nil : todos }
    }
    return nil
}

extension ConversationWork {
    init(turn: String, worked: TimeInterval?, tally work: ArraySlice<ConversationItem>, rows: [ConversationRow]) {
        let calls = work.compactMap(\.tool).filter { $0.todos == nil && !$0.isThought }
        let edited = Set(calls.filter { $0.what == "edit" && $0.state == .done && !$0.path.isEmpty }.map(\.path))
        let (failed, fixed) = Self.failures(work.filter { $0.tool != nil && $0.tool?.todos == nil })
        self.init(turn: turn, worked: worked, steps: calls.count, edited: edited.count,
                  ran: calls.filter { $0.what == "run" }.count, rows: rows, failed: failed, fixed: fixed)
    }

    /// A turn's failed calls: those still failed, and how many a later run of the
    /// same step put right, so a fixed failure doesn't read as an open one.
    private static func failures(_ calls: [ConversationItem]) -> ([ConversationItem], Int) {
        var failed: [ConversationItem] = []
        var fixed = 0
        for (i, item) in calls.enumerated() {
            guard let call = item.tool, call.state == .failed else { continue }
            let putRight = calls[(i + 1)...].contains { later in
                guard let tool = later.tool else { return false }
                return tool.state == .done && tool.what == call.what && tool.subject == call.subject
                    && tool.path == call.path
            }
            if putRight { fixed += 1 } else { failed.append(item) }
        }
        return (failed, fixed)
    }
}

private extension ConversationItem {
    var isText: Bool {
        if case .text = kind { return true }
        return false
    }

    var isPlan: Bool { tool?.todos != nil }
}

/// Draws a turn's parts in order, keeping where the last day started.
private struct RowDrawer {
    let calendar: Calendar
    let today: Date
    let splitAt: String?
    var lastDay: Date?

    /// Where a day starts: the first one only when it isn't today.
    private mutating func dayStarting(at item: ConversationItem) -> Date? {
        guard let at = item.at else { return nil }
        let day = calendar.startOfDay(for: at)
        let starts = day != lastDay && (lastDay != nil || day != today)
        lastDay = day
        return starts ? day : nil
    }

    mutating func draw(_ part: ArraySlice<ConversationItem>, plan: String?,
                       reply: [ConversationItem]? = nil) -> [ConversationRow] {
        var rows: [ConversationRow] = []
        let last = reply?.last
        let lead = reply?.dropLast() ?? []
        var run: [ConversationStep] = []
        var lookups: [ConversationItem] = []
        func settle() {
            if lookups.filter({ $0.tool?.isLookup == true }).count > 1 {
                run.append(.lookups(lookups))
            } else {
                run += lookups.map(ConversationStep.tool)
            }
            lookups = []
        }
        func flush() {
            settle()
            if !run.isEmpty { rows.append(.steps(run)) }
            run = []
        }
        for item in part {
            if item.id == splitAt { flush() }
            if let day = dayStarting(at: item) {
                flush()
                rows.append(.day(day, first: item.id))
            }
            guard let tool = item.tool else {
                flush()
                if item.id == last?.id {
                    rows.append(.reply(item, lead: Array(lead)))
                } else if !lead.contains(where: { $0.id == item.id }) {
                    rows.append(.item(item))
                }
                continue
            }
            if let todos = tool.todos {
                guard item.id == plan, !todos.isEmpty else { continue }
                flush()
                rows.append(.plan(id: item.id, todos: todos))
            } else if tool.agent != nil {
                flush()
                rows.append(.agent(item))
            } else if tool.isLookup || (tool.isThought && !lookups.isEmpty) {
                // A thought between reads stays in their run rather than breaking it up.
                lookups.append(item)
            } else {
                settle()
                run.append(.tool(item))
            }
        }
        flush()
        return rows
    }
}
