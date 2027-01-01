import Foundation

/// The words that find a whole group of the "@" list's rows, as their tag does on the
/// desktop (mentionSearch.ts): "@logs" every service, "@issue" the open issues. Files
/// have none, as "@file" would list them all.
enum MentionWord: String {
    case logs, agents, issues, branches, notes, computers

    /// Fewer letters than this begin too many of the words.
    private static let minLetters = 2

    func matches(_ fragment: String) -> Bool {
        fragment.count >= Self.minLetters && rawValue.hasPrefix(fragment.lowercased())
    }
}

extension Array where Element: Identifiable {
    /// Those `named` by the fragment, then the rest when it's the rows' own word.
    func found(by fragment: String, word: MentionWord, named: (Element) -> Bool) -> [Element] {
        let hits = filter(named)
        guard word.matches(fragment) else { return hits }
        let ids = Set(hits.map(\.id))
        return hits + filter { !ids.contains($0.id) }
    }
}
