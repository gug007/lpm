import Foundation

/// What a finished turn came to, under its last entry: how long the agent worked, the
/// files it changed, and undoing it.
struct ConversationTurnEnd: Equatable {
    /// The turn's prompt.
    let turn: String
    let worked: TimeInterval?
    let changes: ConversationChanges?
    /// lpm saved the files before the turn, so it can be undone.
    var undo: TurnUndo? = nil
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
        /// What the turn did to it was undone.
        var undone = false
        /// The turn's edits of it, oldest first, whose diffs open under its row.
        var edits: [ConversationItem] = []

        var id: String { path }
    }

    let files: [File]

    var added: Int { files.reduce(0) { $0 + ($1.added ?? 0) } }
    var removed: Int { files.reduce(0) { $0 + ($1.removed ?? 0) } }

    /// By default only for more than one edit: a single one's line already says it all.
    init?(_ items: ArraySlice<ConversationItem>, least: Int = 2) {
        let edits = items.compactMap { item in
            item.tool.flatMap { $0.what == "edit" && $0.state == .done && !$0.path.isEmpty ? (item, $0) : nil }
        }
        guard edits.count >= least else { return nil }
        let undone = items.first?.undoneFiles ?? []
        var files: [File] = []
        for (item, edit) in edits {
            if let at = files.firstIndex(where: { $0.path == edit.path }) {
                files[at].added = Self.sum(files[at].added, edit.added)
                files[at].removed = Self.sum(files[at].removed, edit.removed)
                files[at].edits.append(item)
            } else {
                let name = edit.subject.isEmpty ? (edit.path as NSString).lastPathComponent : edit.subject
                files.append(File(path: edit.path, name: name, added: edit.added, removed: edit.removed,
                                  created: edit.verb == "Created", undone: undone.contains(edit.path),
                                  edits: [item]))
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
    ///   into one line, and commands too once they're over, the way the terminal
    ///   shows them, while a subagent gets a card of its own, or a line on one card
    ///   with the others sent off with it;
    /// - a finished turn's work, from its prompt to its answer, folds behind one
    ///   line, its neighbouring edits as one; a turn with no reply ends with the
    ///   files it changed, which a reply's own line says otherwise;
    /// - a turn with no such fold, the live one, folds each run of steps the agent
    ///   has written past behind a line of its own (`markOver`);
    /// - to-do updates draw as the list they leave: a finished turn's last one where
    ///   it happened, while the live turn's newest is pinned under the list (`livePlan`);
    /// - a plan put up for approval is a document of its own, kept out of the fold,
    ///   under its prompt;
    /// - a finished turn's closing words are its reply, which stays out of the fold
    ///   and keeps its actions under it, drawn as one entry when written in pieces;
    /// - a turn the reader stopped says, at the stop, the to-dos it had done, the
    ///   files it had edited and what was next;
    /// - a failed call that a later run of the same step in its turn put right is
    ///   retried, the live turn's too, so it reads the same everywhere, and one
    ///   another step worked after is one the agent got past;
    /// - an edit says its folder when its turn edited another file of the same name;
    /// - a day divider where the date changes, and a gap where a prompt comes over
    ///   an hour after what came before.
    /// - a rule where this chat and a fork of it part (`ConversationForkPlacer`).
    /// The last turn counts as finished only once the agent isn't `live`, and one in
    /// `unfolded`, by its first entry, not even then. A run of steps breaks at `splitAt`, so the reader's "New" divider can go between two.
    static func rows(_ items: [ConversationItem], live: Bool = false, now: Date = .now,
                     splitAt: String? = nil, forks: [ConversationForkMark] = [],
                     unfolded: Set<String> = [], calendar: Calendar = .current) -> [ConversationRow] {
        var rows: [ConversationRow] = []
        var drawer = RowDrawer(calendar: calendar, today: calendar.startOfDay(for: now), splitAt: splitAt)
        var forked = ConversationForkPlacer(forks)
        let starts = items.indices.filter { $0 == 0 || items[$0].startsTurn }
        var lastAt: Date?
        for (n, start) in starts.enumerated() {
            let turn = markSharedNames(markFailures(Array(items[start..<(n + 1 < starts.count ? starts[n + 1] : items.count)])))
            let finished = (n < starts.count - 1 || !live) && !unfolded.contains(turn[0].id)
            let prompt = turn[0].startsTurn ? turn[0] : nil
            rows += forked.before(turn).map(ConversationRow.fork)
            if let prompt, let at = prompt.at, let lastAt {
                let away = at.timeIntervalSince(lastAt)
                if away >= gapAfter, calendar.isDate(at, inSameDayAs: lastAt) {
                    rows.append(.gap(hours: Int(away / 3600), first: prompt.id))
                }
            }
            let plan = finished ? turn.last(where: \.isPlan)?.id : nil
            let reply = finished ? closingWords(turn) : nil
            let recap = finished ? ConversationStopRecap(turn) : nil
            // A prompt sent while a step runs starts a turn of its own: the step went on
            // into it, so its start is no end to time the turn before by.
            let ranOn = n < starts.count - 1 && turn.last?.tool != nil
            let worked = prompt != nil && !ranOn ? workedOf(turn[...]) : nil
            let fold = prompt != nil && finished ? foldOf(turn) : nil
            // A stopped turn's recap says the files it changed, so its reply's line needn't.
            let meta = reply.flatMap {
                ConversationReplyMeta(prompt: prompt, reply: $0, items: turn, worked: worked,
                                      files: recap == nil, workLine: fold != nil)
            }
            if let prompt, let fold {
                let proposals = turn[1..<fold].filter { $0.tool?.plan != nil }
                let work = ArraySlice(turn[1..<fold].filter { $0.tool?.plan == nil })
                rows += drawer.draw(turn[0..<1], plan: plan)
                rows += proposals.map(ConversationRow.proposal)
                let inner = drawer.draw(work, plan: plan, work: true)
                rows.append(.work(ConversationWork(turn: prompt.id, worked: worked, tally: work, rows: inner)))
                rows += drawer.draw(turn[fold...], plan: plan, reply: reply, meta: meta)
            } else {
                rows += markOver(drawer.draw(turn[...], plan: plan, reply: reply, meta: meta))
            }
            if let recap, let at = rows.lastIndex(where: { $0.id == recap.notice.id }) {
                rows[at] = .stopped(recap.notice, recap: recap)
            }
            if finished, reply == nil, recap == nil, let end = turnEnd(turn[...], worked: fold == nil ? worked : nil) {
                rows.append(.turnEnd(end))
            }
            lastAt = turn.last { $0.at != nil }?.at ?? lastAt
        }
        rows += forked.rest().map(ConversationRow.fork)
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

    private static func turnEnd(_ turn: ArraySlice<ConversationItem>, worked: TimeInterval?) -> ConversationTurnEnd? {
        guard let prompt = turn.first, prompt.startsTurn, turn.count > 1 else { return nil }
        let changes = ConversationChanges(turn)
        let undo = TurnUndo(prompt, paths: ConversationRewind.editedPaths(turn, changes))
        // The stop it ends on says how long it took.
        var worked = worked
        if case .notice(_, .interrupted?)? = turn.last?.kind { worked = nil }
        guard worked != nil || changes != nil || undo != nil else { return nil }
        return ConversationTurnEnd(turn: prompt.id, worked: worked, changes: changes, undo: undo)
    }
}

/// The to-do list the live turn last left, pinned under the list while the agent
/// works on it: none once it's emptied.
func livePlan(_ items: [ConversationItem]) -> [ConversationTodo]? {
    for item in items.reversed() {
        if item.startsTurn { return nil }
        if let todos = item.tool?.todos { return todos.isEmpty ? nil : todos }
    }
    return nil
}

private extension ConversationItem {
    var isPlan: Bool { tool?.todos != nil }
}

/// The run of calls drawn as one line once it holds more than one that a thought
/// doesn't join: reads and searches, commands that are over (one still running keeps
/// its own line, with its clock and what it prints), or a finished turn's edits.
private enum Batch {
    case lookups, commands, edits

    /// A thought between reads or commands stays in their run rather than breaking it up.
    static func of(_ tool: ConversationTool, open: Batch?, work: Bool) -> Batch? {
        if tool.isLookup { return .lookups }
        if tool.isCommand { return .commands }
        if work, tool.what == "edit", tool.state == .done { return .edits }
        return tool.isThought && open != .edits ? open : nil
    }

    func step(_ items: [ConversationItem]) -> ConversationStep {
        switch self {
        case .lookups: .lookups(items)
        case .commands: .commands(items)
        case .edits: .edits(items)
        }
    }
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

    /// `work` is a finished turn's work, whose neighbouring edits draw as one line.
    mutating func draw(_ part: ArraySlice<ConversationItem>, plan: String?, work: Bool = false,
                       reply: [ConversationItem]? = nil, meta: ConversationReplyMeta? = nil) -> [ConversationRow] {
        var rows: [ConversationRow] = []
        let last = reply?.last
        let lead = reply?.dropLast() ?? []
        var run: [ConversationStep] = []
        var batch: (kind: Batch, items: [ConversationItem])?
        // The subagents sent off since an entry of any other kind.
        var agents: [ConversationItem] = []
        func settle() {
            guard let (kind, items) = batch else { return }
            if items.lazy.filter({ $0.tool?.isThought == false }).count > 1 {
                run.append(kind.step(items))
            } else {
                run += items.map(ConversationStep.tool)
            }
            batch = nil
        }
        func flush() {
            settle()
            if !run.isEmpty { rows.append(.steps(run)) }
            run = []
        }
        for item in part {
            if item.id == splitAt { flush() }
            let day = dayStarting(at: item)
            if let day {
                flush()
                rows.append(.day(day, first: item.id))
            }
            let sentWith = day == nil && item.id != splitAt ? agents : []
            agents = []
            guard let tool = item.tool else {
                flush()
                if item.id == last?.id {
                    rows.append(.reply(item, lead: Array(lead), meta: meta))
                } else if !lead.contains(where: { $0.id == item.id }) {
                    rows.append(.item(item))
                }
                continue
            }
            if tool.plan != nil {
                flush()
                rows.append(.proposal(item))
            } else if let todos = tool.todos {
                guard item.id == plan, !todos.isEmpty else { continue }
                flush()
                rows.append(.plan(id: item.id, todos: todos))
            } else if tool.agent != nil {
                flush()
                agents = sentWith + [item]
                if !sentWith.isEmpty { rows.removeLast() }
                rows.append(agents.count > 1 ? .agents(agents) : .agent(item))
            } else {
                let kind = Batch.of(tool, open: batch?.kind, work: work)
                if kind != batch?.kind { settle() }
                if let kind {
                    if batch == nil { batch = (kind, []) }
                    batch?.items.append(item)
                } else {
                    run.append(.tool(item))
                }
            }
        }
        flush()
        return rows
    }
}
