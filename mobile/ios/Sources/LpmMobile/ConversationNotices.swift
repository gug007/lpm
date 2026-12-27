import Foundation

/// What a notice says happened, so it's drawn by what it is rather than its words.
enum ConversationNoticeKind: String {
    case error, interrupted, compacted
    /// Work sent to the background is over, and the agent takes it up in a turn of its own.
    case background

    private static let older = ["Conversation compacted": Self.compacted, "Interrupted": .interrupted]

    /// From the Mac's `notice`, or its words from a Mac older than the kinds.
    init?(_ raw: String?, text: String) {
        guard let kind = raw.flatMap(Self.init(rawValue:)) ?? Self.older[text] else { return nil }
        self = kind
    }
}

enum ConversationNotices {
    /// What the last turn failed with. Nil when it didn't fail, or doesn't say.
    static func failure(_ items: [ConversationItem]) -> String? {
        for item in items.reversed() {
            if item.startsTurn { return nil }
            if case .notice(let text, .error?) = item.kind { return text }
        }
        return nil
    }

    /// The turn failed, which Codex reports nothing of: its tab reads as working a
    /// few seconds on, after the chat says the turn stopped.
    static func died(_ items: [ConversationItem], provider: String) -> Bool {
        guard provider == "codex", case .notice(_, .error?)? = items.last?.kind else { return false }
        return true
    }

    /// How long each stopped turn ran before it was stopped, by its notice: seconds
    /// from its prompt, where both say when. The desktop's conversation/notices.ts.
    static func stoppedAfter(_ items: [ConversationItem]) -> [String: Int] {
        var after: [String: Int] = [:]
        var asked: Date?
        for item in items {
            if item.startsTurn {
                asked = item.at
                continue
            }
            switch item.kind {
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
