import Foundation

/// A message the reader pinned, as the Mac running the chat keeps it: how it starts
/// and goes on, since one far back isn't loaded with the conversation.
struct ConversationPin: Identifiable, Equatable {
    /// The entry's.
    let id: String
    let at: Date?
    let label: String
    let preview: String

    init(id: String, at: Date? = nil, label: String, preview: String = "") {
        self.id = id
        self.at = at
        self.label = label
        self.preview = preview
    }

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.init(id: id, at: (o["at"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) },
                  label: o["label"] as? String ?? "", preview: o["preview"] as? String ?? "")
    }

    static func list(_ value: Any?) -> [ConversationPin]? {
        (value as? [[String: Any]])?.compactMap(ConversationPin.init)
    }

    /// When its message was written: its time today, else its day too.
    var when: String? { at.map { conversationWhen($0) } }
}

/// A pin and where its message is in the conversation.
struct PlacedPin: Identifiable, Equatable {
    let pin: ConversationPin
    /// The row its message is in; nil while it isn't loaded.
    var row: String?
    /// Its message is folded into that row with a finished turn's work.
    var folded = false

    var id: String { pin.id }

    /// The pins in the conversation's order: the ones further back than what's loaded,
    /// then the rest where their messages are. A pin whose message should be there and
    /// isn't was rewound away, and is left out: one from after `since`, when the oldest
    /// entry loaded was written, or any once everything is loaded.
    static func place(_ pins: [ConversationPin], in rows: [ConversationRow], more: Bool,
                      since: Date? = nil) -> [PlacedPin] {
        guard !pins.isEmpty else { return [] }
        var left = pins
        var placed: [PlacedPin] = []
        func take(_ id: String, _ row: String, _ folded: Bool) {
            guard let at = left.firstIndex(where: { $0.id == id }) else { return }
            placed.append(PlacedPin(pin: left.remove(at: at), row: row, folded: folded))
        }
        func look(_ row: ConversationRow, _ id: String, _ folded: Bool) {
            switch row {
            case .item(let item):
                take(item.id, id, folded)
            case .reply(let item, let lead, _):
                for piece in lead { take(piece.id, id, folded) }
                take(item.id, id, folded)
            case .work(let work):
                for inner in work.rows { look(inner, id, true) }
            default:
                break
            }
        }
        for row in rows {
            if left.isEmpty { break }
            look(row, row.id, false)
        }
        guard more else { return placed }
        let unloaded = left.filter { ($0.at ?? .distantPast) <= since ?? .distantFuture }
        return unloaded.map { PlacedPin(pin: $0) } + placed
    }

    /// Which pin the bar shows: the last one that starts above the top of the screen, so
    /// going to it shows the one before next. With none above, the last of all, which
    /// brings the reader round again. `top` is the row at the top of the screen, and
    /// `above` the pinned messages on screen that start over it.
    static func shown(_ placed: [PlacedPin], rows: [ConversationRow], top: String?, above: Set<String>) -> Int? {
        guard !placed.isEmpty else { return nil }
        guard let top, let at = rows.firstIndex(where: { $0.id == top }) else { return placed.count - 1 }
        let passed = Set(rows[..<at].map(\.id))
        return placed.lastIndex { pin in
            guard let row = pin.row else { return true }
            return row == top ? above.contains(pin.id) : passed.contains(row)
        } ?? placed.count - 1
    }
}
