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

/// Telling which prompts sent from here the agent has taken, as the desktop does (pending.ts).
extension ConversationList {
    /// Each prompt in `arrived` puts away the one that said its words, else, when what came
    /// before them is known (`inOrder`), the oldest still on its way, as an agent takes them
    /// in order. One that failed goes by its words alone, and only when none on its way has
    /// them: they're nowhere else.
    mutating func settle(_ arrived: [ConversationItem], inOrder: Bool) {
        for item in arrived where item.isPrompt && !sending.isEmpty {
            let waiting = sending.firstIndex { $0.onItsWay && item.says($0.text) }
            let same = waiting ?? sending.firstIndex { item.says($0.text) }
            if let at = same ?? (inOrder ? sending.firstIndex(where: \.onItsWay) : nil) { sending.remove(at: at) }
        }
    }

    /// The same for a whole list, which took the place of `before`. One sent again, as on a
    /// reconnect, still lacks what's queued: only the prompts new in it say what got there.
    mutating func settle(_ list: [ConversationItem], after before: [ConversationItem]) {
        guard !sending.isEmpty else { return }
        // A compaction at the end moves after the next prompt once that comes.
        let newest = before.last { item in
            if case .notice(_, .compacted?) = item.kind { return false }
            return true
        }
        let at = newest.flatMap { newest in list.firstIndex { $0.id == newest.id } }
        let known = Set(before.map(\.id))
        settle(list[(at.map { $0 + 1 } ?? 0)...].filter { !known.contains($0.id) },
               inOrder: at != nil || (loaded && newest == nil))
    }
}
