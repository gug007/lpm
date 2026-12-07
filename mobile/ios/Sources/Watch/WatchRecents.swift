import Foundation

/// A Talk sentence said on this Watch, with the symbol of what it did.
struct TalkRecent: Codable, Hashable {
    let text: String
    let icon: String
}

/// What was said on this Watch lately, offered first next time: replies to a
/// finished turn, what a prompt was told instead, and Talk's sentences. An
/// answer to a question fits only that question, so none are kept.
enum WatchRecents {
    private static let keep = 3
    private static let talkKey = "recentTalk"

    static func answers(for kind: WatchKind) -> [String] {
        guard let key = key(kind) else { return [] }
        return UserDefaults.standard.stringArray(forKey: key) ?? []
    }

    static func noteAnswer(_ words: String, for kind: WatchKind) {
        guard let key = key(kind) else { return }
        let kept = [words] + answers(for: kind).filter { $0 != words }
        UserDefaults.standard.set(Array(kept.prefix(keep)), forKey: key)
    }

    static var talks: [TalkRecent] {
        guard let data = UserDefaults.standard.data(forKey: talkKey) else { return [] }
        return (try? JSONDecoder().decode([TalkRecent].self, from: data)) ?? []
    }

    static func noteTalk(_ text: String, icon: String) {
        let kept = [TalkRecent(text: text, icon: icon)] + talks.filter { $0.text != text }
        guard let data = try? JSONEncoder().encode(Array(kept.prefix(keep))) else { return }
        UserDefaults.standard.set(data, forKey: talkKey)
    }

    private static func key(_ kind: WatchKind) -> String? {
        switch kind {
        case .finished: return "recentReplies"
        case .permission: return "recentInstead"
        case .question: return nil
        }
    }
}
