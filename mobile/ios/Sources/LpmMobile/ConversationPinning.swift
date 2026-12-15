import SwiftUI

/// What a chat's messages know of its pins: which are pinned, the one a pin just led
/// to, and how to pin one. Read by the marks and buttons alone, so a pin doesn't draw
/// the messages themselves again.
@Observable @MainActor
final class ConversationPinning {
    struct Arrival: Hashable {
        let id: String
        private let visit = UUID()

        init(_ id: String) { self.id = id }
    }

    /// The messages pinned, by entry; nil where pins can't be kept.
    var pinned: Set<String>?
    var arrived: Arrival?
    /// The pin whose message is being loaded back to.
    var finding: String?
    /// The pinned messages on screen that start above its top.
    private(set) var above: Set<String> = []
    /// Pins a message by its entry, time and words, or unpins one that is.
    @ObservationIgnored var toggle: (_ id: String, _ at: Date?, _ text: String) -> Void = { _, _, _ in }

    /// The one of a message's entries that's pinned: a reply pinned while it was being
    /// written goes by the piece of it that was there then.
    func held(_ ids: [String]) -> String? { ids.first { pinned?.contains($0) == true } }

    func place(_ id: String, above isAbove: Bool) {
        guard above.contains(id) != isAbove else { return }
        if isAbove { above.insert(id) } else { above.remove(id) }
    }
}

/// A message the reader can pin: its entry and, for a reply written in pieces, the
/// entries before it.
struct PinnableMessage: Equatable {
    let ids: [String]
    let at: Date?
    let text: String

    init?(_ item: ConversationItem, lead: [ConversationItem] = []) {
        let words = (lead + [item]).compactMap(\.words).joined(separator: "\n\n")
        guard !words.allSatisfy(\.isWhitespace) else { return nil }
        ids = [item.id] + lead.map(\.id)
        at = item.at
        text = words
    }

    @MainActor
    func toggle(_ pinning: ConversationPinning) {
        pinning.toggle(pinning.held(ids) ?? ids[0], at, text)
    }
}

private extension ConversationItem {
    var words: String? {
        switch kind {
        case .prompt(let text, _), .text(let text): return text
        default: return nil
        }
    }
}

/// Pin or Unpin in a message's menu; nothing where pins can't be kept.
struct ConversationPinMenuButton: View {
    @Environment(ConversationPinning.self) private var pinning: ConversationPinning?
    let message: PinnableMessage?

    var body: some View {
        if let pinning, pinning.pinned != nil, let message {
            let pinned = pinning.held(message.ids) != nil
            Button { message.toggle(pinning) } label: {
                Label(pinned ? "Unpin" : "Pin", systemImage: pinned ? "pin.slash" : "pin")
            }
        }
    }
}
