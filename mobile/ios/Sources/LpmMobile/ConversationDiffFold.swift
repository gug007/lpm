import Foundation

/// One row of a unified diff, with both sides' line numbers (the desktop's
/// components/diffRows.ts).
enum ConversationDiffRow: Equatable {
    enum Change { case add, del, ctx }

    /// Where a hunk starts: its first line, and the code it sits in.
    case hunk(line: Int, section: String)
    /// A line outside any hunk.
    case note(String)
    case code(Change, text: String, old: Int?, new: Int?)

    /// "⋯ line 38 · export function CheckoutForm".
    static func hunkLabel(line: Int, section: String) -> String {
        section.isEmpty ? "⋯ line \(line)" : "⋯ line \(line) · \(section)"
    }

    private static let header = try? NSRegularExpression(pattern: #"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$"#)

    private static let metaPrefixes = [
        "diff --git", "index ", "new file mode", "old mode", "new mode", "deleted file mode",
        "similarity index", "rename from", "rename to", "--- ", "+++ ",
    ]

    /// A unified diff as rows. A hunk is read for as many lines as its header
    /// counts, so a context line that lost its leading space still lands on the
    /// right numbers.
    static func parse(_ diff: String) -> [ConversationDiffRow] {
        var rows: [ConversationDiffRow] = []
        var old = 0, new = 0, oldLeft = 0, newLeft = 0
        for line in diff.components(separatedBy: "\n") {
            let ns = line as NSString
            if let match = header?.firstMatch(in: line, range: NSRange(location: 0, length: ns.length)) {
                let group = { (n: Int) -> String? in
                    let range = match.range(at: n)
                    return range.location == NSNotFound ? nil : ns.substring(with: range)
                }
                old = Int(group(1) ?? "") ?? 0
                oldLeft = group(2).flatMap { Int($0) } ?? 1
                new = Int(group(3) ?? "") ?? 0
                newLeft = group(4).flatMap { Int($0) } ?? 1
                rows.append(.hunk(line: new != 0 ? new : old,
                                  section: (group(5) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)))
                continue
            }
            if oldLeft <= 0 && newLeft <= 0 {
                if !line.isEmpty, !metaPrefixes.contains(where: line.hasPrefix) { rows.append(.note(line)) }
                continue
            }
            if line.hasPrefix("\\") { continue }
            let text = String(line.dropFirst())
            if line.hasPrefix("+") {
                rows.append(.code(.add, text: text, old: nil, new: new))
                new += 1
                newLeft -= 1
            } else if line.hasPrefix("-") {
                rows.append(.code(.del, text: text, old: old, new: nil))
                old += 1
                oldLeft -= 1
            } else {
                rows.append(.code(.ctx, text: text, old: old, new: new))
                old += 1
                new += 1
                oldLeft -= 1
                newLeft -= 1
            }
        }
        return rows
    }

    var isCode: Bool {
        if case .code = self { return true }
        return false
    }

    func isCode(_ change: Change) -> Bool {
        if case .code(let kind, _, _, _) = self { return kind == change }
        return false
    }
}

/// A diff row as drawn: on its own, or among unchanged lines folded until asked for.
enum ConversationDiffEntry: Equatable, Identifiable {
    struct Line: Equatable {
        let row: ConversationDiffRow
        /// Its place among the diff's rows.
        let index: Int
    }

    case row(Line)
    case fold(id: Int, lines: [Line])

    var id: String {
        switch self {
        case .row(let line): return "row:\(line.index)"
        case .fold(let id, _): return "fold:\(id)"
        }
    }
}

/// How a step's diff folds and marks its changes (the desktop's conversation/diffFold.ts).
enum ConversationDiffFold {
    /// How many unchanged lines stay beside a change.
    static let keep = 1
    /// Fewer unchanged lines than this aren't worth a fold of their own.
    static let minFold = 2

    /// The rows with the unchanged lines away from any change folded into one
    /// "⋯ 6 unchanged lines" entry: a line stays on each side of a change, and a
    /// hunk's edges keep theirs next to the change only.
    static func fold(_ rows: [ConversationDiffRow]) -> [ConversationDiffEntry] {
        var out: [ConversationDiffEntry] = []
        var run: [ConversationDiffEntry.Line] = []
        var folds = 0
        func settle(before: Bool, after: Bool) {
            let head = before ? keep : 0
            let tail = after ? keep : 0
            if run.count - head - tail < minFold {
                out += run.map(ConversationDiffEntry.row)
            } else {
                out += run[..<head].map(ConversationDiffEntry.row)
                out.append(.fold(id: folds, lines: Array(run[head..<(run.count - tail)])))
                folds += 1
                out += run[(run.count - tail)...].map(ConversationDiffEntry.row)
            }
            run = []
        }
        func isCode(at index: Int) -> Bool { rows.indices.contains(index) && rows[index].isCode }
        for (index, row) in rows.enumerated() {
            if row.isCode(.ctx) {
                run.append(.init(row: row, index: index))
                continue
            }
            settle(before: isCode(at: index - run.count - 1), after: row.isCode)
            out.append(.row(.init(row: row, index: index)))
        }
        settle(before: isCode(at: rows.count - run.count - 1), after: false)
        return out
    }

    private static let token = try? NSRegularExpression(pattern: #"[A-Za-z0-9_]+|\s+|[^A-Za-z0-9_\s]"#)

    private static func tokens(_ line: String) -> [String] {
        let ns = line as NSString
        return token?.matches(in: line, range: NSRange(location: 0, length: ns.length))
            .map { ns.substring(with: $0.range) } ?? []
    }

    /// Where a removed line and the line that took its place differ, word by word:
    /// what's left once their common start and end are taken off, as UTF-16 offsets
    /// into each. Nothing when the lines share nothing, which reads better as two
    /// whole changed lines.
    static func changedSpans(_ removed: String, _ added: String) -> (removed: Range<Int>, added: Range<Int>)? {
        let a = tokens(removed)
        let b = tokens(added)
        var start = 0
        while start < a.count, start < b.count, a[start] == b[start] { start += 1 }
        var end = 0
        while end < a.count - start, end < b.count - start, a[a.count - 1 - end] == b[b.count - 1 - end] { end += 1 }
        if start == 0 && end == 0 { return nil }
        if start + end == a.count && start + end == b.count { return nil }
        let at = { (tokens: [String], n: Int) in tokens[..<n].reduce(0) { $0 + $1.utf16.count } }
        return (at(a, start)..<at(a, a.count - end), at(b, start)..<at(b, b.count - end))
    }

    /// For each changed row that has a partner (the nth line removed and the nth
    /// added in one block of changes), the span of it that changed, by its index.
    static func wordChanges(_ rows: [ConversationDiffRow]) -> [Int: Range<Int>] {
        var spans: [Int: Range<Int>] = [:]
        var i = 0
        while i < rows.count {
            var dels: [Int] = []
            var adds: [Int] = []
            while i < rows.count, rows[i].isCode(.del) { dels.append(i); i += 1 }
            while i < rows.count, rows[i].isCode(.add) { adds.append(i); i += 1 }
            if dels.isEmpty && adds.isEmpty {
                i += 1
                continue
            }
            for n in 0..<min(dels.count, adds.count) {
                guard case .code(_, let removed, _, _) = rows[dels[n]], case .code(_, let added, _, _) = rows[adds[n]],
                      let changed = changedSpans(removed, added) else { continue }
                spans[dels[n]] = changed.removed
                spans[adds[n]] = changed.added
            }
        }
        return spans
    }
}
