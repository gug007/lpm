import Foundation

/// Which sessions a query finds, by the desktop Memory page's rule: every word
/// somewhere in the title, the id or the text.
enum MemorySearch {
    /// Below this the whole list is on screen at once, so a field saves nothing.
    static let from = 4

    /// How much of a line fits in a row, and how far into it a word is still in sight.
    private static let rowChars = 100
    private static let before = 48

    static func words(_ query: String) -> [String] {
        query.lowercased().split(whereSeparator: \.isWhitespace).map(String.init)
    }

    static func matches(_ session: MemorySession, _ words: [String]) -> Bool {
        let all = "\(session.title)\n\(session.name)\n\(session.content)".lowercased()
        return words.allSatisfy(all.contains)
    }

    /// The sessions found, in the list's order: those the Mac found in their whole
    /// text (`hits`, once it answered) and those whose title, id or preview, all the
    /// phone holds, says every word.
    static func rows(_ sessions: [MemorySession], query: String, hits: [MemorySearchHit]?) -> [MemorySearchRow] {
        let words = words(query)
        guard !words.isEmpty else { return sessions.map { MemorySearchRow(session: $0, found: "") } }
        let lines = Dictionary((hits ?? []).map { ($0.name, $0.line) }, uniquingKeysWith: { first, _ in first })
        return sessions.compactMap { session in
            guard lines[session.name] != nil || matches(session, words) else { return nil }
            let shown = "\(session.title)\n\(memorySubtitle(session).prefix(rowChars))"
            return MemorySearchRow(session: session,
                                   found: found(session, line: lines[session.name] ?? "", shown: shown, words))
        }
    }

    /// The line that says the words the row doesn't show, or the id that does.
    private static func found(_ session: MemorySession, line: String, shown: String, _ words: [String]) -> String {
        let shown = shown.lowercased()
        let missing = words.filter { !shown.contains($0) }
        guard !missing.isEmpty else { return "" }
        var best = "", most = 0
        for line in [line] + session.content.components(separatedBy: "\n") {
            let low = line.lowercased()
            let held = missing.filter(low.contains).count
            if held > most { (best, most) = (line, held) }
        }
        guard most > 0 else { return missing.contains(where: session.name.contains) ? session.name : "" }
        return clip(best.replacingOccurrences(of: #"^\s*(?:[#>*+-]+|\d+\.)\s+|\*\*|`"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces), missing)
    }

    /// A long line from near its first word on, so the row shows the word.
    private static func clip(_ line: String, _ words: [String]) -> String {
        let first = words.compactMap { line.range(of: $0, options: .caseInsensitive)?.lowerBound }.min()
        guard let first, line.distance(from: line.startIndex, to: first) > before else { return line }
        let near = line.index(first, offsetBy: -before / 2)
        let start = line[..<near].lastIndex(of: " ").map { line.index(after: $0) } ?? near
        return "…\(line[start...])"
    }
}

/// A session of the Memory list, with the line a search found it by when neither
/// its title nor its goal shows the words.
struct MemorySearchRow: Identifiable {
    let session: MemorySession
    let found: String

    var id: String { session.name }
}

/// A session the Mac found. `line` is where its text says the words its title doesn't.
struct MemorySearchHit: Equatable {
    let name: String
    let line: String

    init(name: String, line: String) {
        self.name = name
        self.line = line
    }

    init(_ o: [String: Any]) {
        self.init(name: o["name"] as? String ?? "", line: o["line"] as? String ?? "")
    }
}

extension Wire {
    static func memorySearch(project: String, query: String) -> String {
        json(["t": "memorySearch", "project": project, "query": query])
    }
}
