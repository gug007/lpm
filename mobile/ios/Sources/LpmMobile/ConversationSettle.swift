import Foundation

/// A path to a picture on the Mac as attaching one writes it: bare, or in quotes.
private let attachedPicture: String = {
    let root = #"(?:/|\\\\|[a-z]:[/\\])"#
    let end = #"\.(?:png|jpe?g|gif|webp|bmp|tiff?|heic|heif|svg)"#
    return #"(?i)(?<!\S)(?:'\#(root)[^'\n]*?\#(end)'|"\#(root)(?:\\.|[^"\\\n])*?\#(end)"|\#(root)\S*?\#(end))(?!\S)"#
}()

/// A prompt's words, the same as sent and as the agent writes them down: it lifts the
/// pictures out of them, spaces them its own way, and puts a space after a command's "!".
func sentWords(_ text: String) -> String {
    let words = text.replacingOccurrences(of: attachedPicture, with: " ", options: .regularExpression)
        .split(whereSeparator: \.isWhitespace).joined(separator: " ")
    return words.hasPrefix("! ") ? "!" + words.dropFirst(2) : words
}

/// How far behind the phone's clock the Mac's may be.
private let clockSkew: TimeInterval = 60

/// Where a chat was when its prompts were last settled, kept while what came in between
/// that and the list isn't read yet: a prompt can have landed there.
struct ConversationGap: Equatable {
    let newest: String?
    let known: Set<String>
    let loaded: Bool

    init(_ list: ConversationList) {
        newest = Self.newestSettled(list.items)
        known = Set(list.items.map(\.id))
        loaded = list.loaded
    }

    /// The newest entry that stays where it is: a compaction at the end moves after the next
    /// prompt once that comes.
    static func newestSettled(_ items: [ConversationItem]) -> String? {
        items.last { item in
            if case .notice(_, .compacted?) = item.kind { return false }
            return true
        }?.id
    }
}

/// Telling which prompts sent from here the agent has taken, as the desktop does (pending.ts).
extension ConversationList {
    /// The prompts to show as on their way: one the list has already doesn't wait for the rest
    /// to be read.
    var stillSending: [PendingPrompt] {
        guard let gap else { return sending }
        var shown = self
        shown.settle(items.filter { !gap.known.contains($0.id) }, inOrder: false)
        return shown.sending
    }

    /// Each prompt in `arrived` puts away the one that said its words, else, when what came
    /// before them is known (`inOrder`), the oldest still on its way, as an agent takes them
    /// in order. One that failed goes by its words alone, and only when none on its way has
    /// them: they're nowhere else. None is an entry from before it was sent.
    mutating func settle(_ arrived: [ConversationItem], inOrder: Bool) {
        guard !sending.isEmpty else { return }
        let places = Dictionary(arrived.enumerated().map { ($1.id, $0) }) { $1 }
        for (at, item) in arrived.enumerated() where item.isPrompt {
            let can = { (prompt: PendingPrompt) in prompt.after.flatMap { places[$0] }.map { $0 < at } ?? true }
            let match = sending.firstIndex { $0.onItsWay && can($0) && item.says($0.text) }
                ?? sending.firstIndex { can($0) && item.says($0.text) }
                ?? (inOrder ? sending.firstIndex { $0.onItsWay && can($0) } : nil)
            if let match { sending.remove(at: match) }
        }
    }

    /// The same for the whole list, which goes on from `gap`, unless there are entries between
    /// them to read. One sent again, as on a reconnect, still lacks what's queued: only the
    /// prompts new in it say what got there.
    mutating func settle(after gap: ConversationGap) {
        let reaches = sending.isEmpty || !more || items.contains(where: predatesSent(after: gap))
        self.gap = reaches ? nil : gap
        if reaches { settle(items, after: gap) }
    }

    /// The same once `earlier` was read, the entries from before `first`; false when the list
    /// no longer goes on from there.
    mutating func settle(reading earlier: [ConversationItem], before first: String) -> Bool {
        guard let gap else { return true }
        guard let at = items.firstIndex(where: { $0.id == first }) else { return false }
        let since = earlier.lastIndex(where: predatesSent(after: gap)) ?? 0
        self.gap = nil
        settle(earlier[since...] + items[at...], after: gap)
        return true
    }

    /// Tells the entries from before what was sent from here, or that it was settled by.
    func predatesSent(after gap: ConversationGap) -> (ConversationItem) -> Bool {
        let oldest = sending.first
        let sent = oldest?.at.addingTimeInterval(-clockSkew) ?? .distantPast
        return { item in item.id == gap.newest || item.id == oldest?.after || item.at.map { $0 < sent } == true }
    }

    private mutating func settle(_ list: some Collection<ConversationItem>, after gap: ConversationGap) {
        let list = Array(list), oldest = sending.first?.after
        let at = list.lastIndex { $0.id == gap.newest || $0.id == oldest }
        settle(list[(at.map { $0 + 1 } ?? 0)...].filter { !gap.known.contains($0.id) },
               inOrder: at != nil || (gap.loaded && gap.newest == nil))
    }
}
