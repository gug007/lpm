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
                files.append(File(path: edit.path, name: name, added: edit.added, removed: edit.removed))
            }
        }
        self.files = files
    }

    private static func sum(_ a: Int?, _ b: Int?) -> Int? {
        a == nil && b == nil ? nil : (a ?? 0) + (b ?? 0)
    }
}

extension ConversationRow {
    /// The rows for `items`, oldest first. The last turn counts as finished only once
    /// the agent isn't `live`.
    static func rows(_ items: [ConversationItem], live: Bool = false) -> [ConversationRow] {
        var rows: [ConversationRow] = []
        var run: [ConversationItem] = []
        var turn = items.startIndex
        var lastDay: Date?
        let calendar = Calendar.current
        func flush() {
            if run.count > 1 { rows.append(.lookups(run)) } else { rows += run.map(ConversationRow.item) }
            run = []
        }
        func close(_ end: Int) {
            if let finished = turnEnd(items[turn..<end]) { rows.append(.turnEnd(finished)) }
        }
        for (index, item) in items.enumerated() {
            if item.isPrompt, index > turn {
                flush()
                close(index)
                turn = index
            }
            if let at = item.at {
                let day = calendar.startOfDay(for: at)
                // The first day shown only when it isn't today.
                if day != lastDay, lastDay != nil || !calendar.isDateInToday(at) {
                    flush()
                    rows.append(.day(day, first: item.id))
                }
                lastDay = day
            }
            if item.tool?.isLookup == true {
                run.append(item)
            } else {
                flush()
                rows.append(.item(item))
            }
        }
        flush()
        if !live { close(items.endIndex) }
        return rows
    }

    private static func turnEnd(_ items: ArraySlice<ConversationItem>) -> ConversationTurnEnd? {
        guard let prompt = items.first, prompt.isPrompt, items.count > 1 else { return nil }
        let worked = prompt.at.flatMap { start in
            items.last?.at.map { $0.timeIntervalSince(start) }
        }.flatMap { $0 >= 1 ? $0 : nil }
        let changes = ConversationChanges(items)
        guard worked != nil || changes != nil else { return nil }
        return ConversationTurnEnd(turn: prompt.id, worked: worked, changes: changes)
    }
}

