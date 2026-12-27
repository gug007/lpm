import Foundation

/// A diff without the lines that only moved sideways, for "Hide Whitespace": a removed
/// and an added line that differ only in the spaces around them become one unchanged
/// line, and a hunk left with no change goes.
enum DiffWhitespace {
    static let hiddenKey = "gitReview.hideWhitespace"
    static let onlyWhitespace = "Only whitespace changed"

    /// Past this many lines a run of changes is left as it is: matching them costs more
    /// than hiding them helps.
    private static let longestRun = 2_000

    /// Nil when `diff` has no such lines. A hunk among the lines `opened` (numbered as in
    /// the old file) stays, as they were asked for.
    static func hidden(_ diff: String, opened: [ClosedRange<Int>] = []) -> String? {
        let raw = DiffExpansion.lines(diff)
        var out: [String] = []
        var found = false
        var i = 0
        while i < raw.count {
            guard raw[i].hasPrefix("@@") else {
                out.append(raw[i])
                i += 1
                continue
            }
            let header = raw[i]
            var body: [String] = []
            i += 1
            while i < raw.count, !raw[i].hasPrefix("@@") {
                if !raw[i].hasPrefix("\\"), !ParsedDiff.isFileHeader(raw, i) { body.append(raw[i]) }
                i += 1
            }
            guard let quiet = hiding(body) else {
                out += [header] + body
                continue
            }
            found = true
            if quiet.contains(where: changes) || shows(header, body, opened) { out += [header] + quiet }
        }
        return found ? out.joined(separator: "\n") : nil
    }

    private static func changes(_ line: String) -> Bool { line.hasPrefix("+") || line.hasPrefix("-") }

    private static func shows(_ header: String, _ body: [String], _ opened: [ClosedRange<Int>]) -> Bool {
        let start = ParsedDiff.parseHunkHeader(header).oldStart
        let end = start + body.filter { !$0.hasPrefix("+") }.count
        return opened.contains { $0.lowerBound < end && $0.upperBound >= start }
    }

    /// A hunk's lines with its whitespace changes gone; nil when it has none.
    private static func hiding(_ body: [String]) -> [String]? {
        var out: [String] = []
        var found = false
        var i = 0
        while i < body.count {
            guard changes(body[i]) else {
                out.append(body[i])
                i += 1
                continue
            }
            var removed: [String] = []
            var added: [String] = []
            while i < body.count, changes(body[i]) {
                if body[i].hasPrefix("-") { removed.append(body[i]) } else { added.append(body[i]) }
                i += 1
            }
            let pairs = pairs(removed, added)
            found = found || !pairs.isEmpty
            var (r, a) = (0, 0)
            for pair in pairs {
                out += removed[r..<pair.removed] + added[a..<pair.added]
                out.append(" " + added[pair.added].dropFirst())
                (r, a) = (pair.removed + 1, pair.added + 1)
            }
            out += removed[r...] + added[a...]
        }
        return found ? out : nil
    }

    /// The removed and added lines that are the same but for the spaces around them, in order.
    private static func pairs(_ removed: [String], _ added: [String]) -> [(removed: Int, added: Int)] {
        guard !removed.isEmpty, !added.isEmpty, removed.count + added.count <= longestRun else { return [] }
        func trimmed(_ lines: [String]) -> [String] {
            lines.map { $0.dropFirst().trimmingCharacters(in: .whitespaces) }
        }
        let (old, new) = (trimmed(removed), trimmed(added))
        guard !Set(old).isDisjoint(with: new) else { return [] }
        let diff = new.difference(from: old)
        let gone = Set(diff.removals.map(\.offset)), came = Set(diff.insertions.map(\.offset))
        let kept = zip(old.indices.filter { !gone.contains($0) }, new.indices.filter { !came.contains($0) })
        return kept.map { (removed: $0, added: $1) }
    }
}

private extension CollectionDifference.Change {
    var offset: Int {
        switch self {
        case .insert(let offset, _, _), .remove(let offset, _, _): offset
        }
    }
}
