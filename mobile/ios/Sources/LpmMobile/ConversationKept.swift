/// What the phone holds of a conversation from before the list its watch sent: entries
/// scrolled back to, or from before the watch started over. Told of them, the Mac sends
/// the ones that changed since and keeps them current (PROTOCOL.md, An agent's conversation).
struct ConversationKept: Equatable {
    /// The first entry the phone holds.
    let from: String
    /// The one the Mac keeps the list current from until then.
    let before: String
    /// The Mac's marks of the entries from `from` up to `before`.
    let marks: [String]
}

extension ConversationList {
    /// Nil when the Mac keeps all of it current, or marks no entries: an older one.
    var kept: ConversationKept? {
        guard let start, let end = items.firstIndex(where: { $0.id == start }), end > 0 else { return nil }
        let marks = items[..<end].compactMap(\.mark)
        return marks.isEmpty ? nil : ConversationKept(from: items[0].id, before: start, marks: marks)
    }
}
