import Foundation

/// What a notice says happened, so it's drawn by what it is rather than its words.
enum ConversationNoticeKind: String {
    case error, interrupted, compacted

    private static let older = ["Conversation compacted": Self.compacted, "Interrupted": .interrupted]

    /// From the Mac's `notice`, or its words from a Mac older than the kinds.
    init?(_ raw: String?, text: String) {
        guard let kind = raw.flatMap(Self.init(rawValue:)) ?? Self.older[text] else { return nil }
        self = kind
    }
}

enum ConversationNotices {
    /// How long each stopped turn ran before it was stopped, by its notice: seconds
    /// from its prompt, where both say when. The desktop's conversation/notices.ts.
    static func stoppedAfter(_ items: [ConversationItem]) -> [String: Int] {
        var after: [String: Int] = [:]
        var asked: Date?
        for item in items {
            switch item.kind {
            case .prompt, .teammate: asked = item.at
            case .notice(_, .interrupted?):
                if let asked, let at = item.at {
                    after[item.id] = max(0, Int(at.timeIntervalSince(asked).rounded()))
                }
            default: break
            }
        }
        return after
    }
}
