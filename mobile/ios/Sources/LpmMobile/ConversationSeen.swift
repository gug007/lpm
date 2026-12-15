import Foundation

/// Where the reader got to in each agent tab's conversation, kept on the phone: a tab
/// opened again marks what came in since with a divider, and opens there.
@Observable @MainActor
final class ConversationSeen {
    /// The newest entry each tab's reader had on screen, the latest tab last.
    private var seen: [(terminal: String, entry: String)]
    /// The open screens' conversations as they opened: what had been seen, and the
    /// newest entry once the Mac sent the list.
    private var visits: [String: Visit] = [:]

    private struct Visit {
        let seen: String?
        var newest: String?
        var markedRead: String?
        var screens = 1
    }

    static let key = "conversation.seen"
    private static let kept = 200

    init() {
        let stored = UserDefaults.standard.array(forKey: Self.key) as? [[String]] ?? []
        seen = stored.compactMap { $0.count == 2 ? ($0[0], $0[1]) : nil }
    }

    private func entry(_ terminal: String) -> String? { seen.last { $0.terminal == terminal }?.entry }

    /// A screen showing the conversation came up; `end` when it goes.
    func begin(_ terminal: String) {
        if visits[terminal] != nil {
            visits[terminal]?.screens += 1
        } else {
            visits[terminal] = Visit(seen: entry(terminal))
        }
    }

    func end(_ terminal: String) {
        if visits[terminal]?.screens ?? 0 > 1 { visits[terminal]?.screens -= 1 } else { visits[terminal] = nil }
    }

    /// The Mac sent the list: what it had then is what the screen opened on, and what
    /// comes in later arrives with the reader watching.
    func arrived(_ terminal: String, newest: String?) {
        guard visits[terminal] != nil, visits[terminal]?.newest == nil, let newest else { return }
        visits[terminal]?.newest = newest
    }

    /// The reader has `entry` on screen. Kept only while a screen is open, so what it
    /// opened on is settled first.
    func mark(_ terminal: String, _ entry: String) {
        guard visits[terminal] != nil, self.entry(terminal) != entry else { return }
        seen.removeAll { $0.terminal == terminal }
        seen.append((terminal, entry))
        if seen.count > Self.kept { seen.removeFirst(seen.count - Self.kept) }
        UserDefaults.standard.set(seen.map { [$0.terminal, $0.entry] }, forKey: Self.key)
    }

    /// The reader marked the session read when `entry` was its last; nil once they took it back.
    func markRead(_ terminal: String, at entry: String?) {
        visits[terminal]?.markedRead = entry
    }

    /// The session's last entry is the one it was marked read at, since the screen opened.
    func wasMarkedRead(_ terminal: String, at entry: String?) -> Bool {
        guard let entry else { return false }
        return visits[terminal]?.markedRead == entry
    }

    /// The first entry that came in since the reader last looked, of those the screen
    /// opened on.
    func firstNew(_ terminal: String, in items: [ConversationItem]) -> String? {
        guard let visit = visits[terminal], let seen = visit.seen, let newest = visit.newest,
              let from = items.firstIndex(where: { $0.id == seen }),
              let to = items.firstIndex(where: { $0.id == newest }), from < to
        else { return nil }
        return items[from + 1].id
    }
}
