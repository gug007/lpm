import Foundation

/// Where an agent tab's chat and a fork of it part (PROTOCOL.md `ForkMark`), as the
/// desktop draws it (src/conversation/forkMarks.ts): in the fork, before its first
/// turn of its own; in the chat it was forked from, after the turn it was cut at.
struct ConversationForkMark: Hashable, Identifiable {
    enum Kind: String { case from, into }

    let id: String
    let kind: Kind
    /// The other chat's name.
    let label: String
    /// When the fork was made.
    let at: Date
    /// For `into`: the entry whose turn the fork ends with; nil when it took the whole chat.
    let cut: String?
    /// The other chat's tab, while it's open.
    let tab: String?

    init(id: String, kind: Kind, label: String, at: Date, cut: String? = nil, tab: String? = nil) {
        self.id = id
        self.kind = kind
        self.label = label
        self.at = at
        self.cut = cut
        self.tab = tab
    }

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty,
              let kind = (o["kind"] as? String).flatMap(Kind.init(rawValue:)),
              let ms = o["at"] as? Double else { return nil }
        self.init(id: id, kind: kind, label: o["label"] as? String ?? "",
                  at: Date(timeIntervalSince1970: ms / 1000),
                  cut: (o["cut"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                  tab: (o["tab"] as? String).flatMap { $0.isEmpty ? nil : $0 })
    }

    static func list(_ value: Any?) -> [ConversationForkMark] {
        (value as? [[String: Any]] ?? []).compactMap(ConversationForkMark.init)
    }

    /// When the fork was made: its time today, else its day too.
    func when(now: Date = .now, calendar: Calendar = .current) -> String {
        conversationWhen(at, now: now, calendar: calendar)
    }
}

/// A moment in a chat: its time today, else its day too.
func conversationWhen(_ at: Date, now: Date = .now, calendar: Calendar = .current) -> String {
    let time = at.formatted(date: .omitted, time: .shortened)
    if calendar.isDate(at, inSameDayAs: now) { return time }
    if let yesterday = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(at, inSameDayAs: yesterday) {
        return "Yesterday \(time)"
    }
    let thisYear = calendar.isDate(at, equalTo: now, toGranularity: .year)
    let day = thisYear
        ? at.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
        : at.formatted(.dateTime.month(.abbreviated).day().year())
    return "\(day) \(time)"
}

/// Hands each mark to the first turn after the split: a fork's own first turn, or
/// the one after the turn it was cut at. A mark whose cut isn't among the turns
/// read so far belongs further back, where it can't be drawn.
struct ConversationForkPlacer {
    private var pending: [ConversationForkMark]
    private var seen: Set<String> = []

    init(_ marks: [ConversationForkMark]) { pending = marks }

    mutating func before(_ turn: [ConversationItem]) -> [ConversationForkMark] {
        guard !pending.isEmpty else { return [] }
        let at = turn.first.flatMap { $0.startsTurn ? $0.at : nil }
        let due = pending.filter { mark in
            if let cut = mark.cut { return seen.contains(cut) }
            guard let at else { return false }
            return at > mark.at
        }
        if !due.isEmpty { pending.removeAll { due.contains($0) } }
        seen.formUnion(turn.map(\.id))
        return due
    }

    func rest() -> [ConversationForkMark] {
        pending.filter { $0.cut.map(seen.contains) ?? true }
    }
}
