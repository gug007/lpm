import Foundation

/// A comment left on a line of a project's changes, for the agent that made them.
struct ReviewComment: Identifiable, Equatable {
    let id: UUID
    let path: String
    let side: PrLineNote.Side
    /// Nil once a later change took the line away or made it read like another one.
    var line: Int?
    /// The line as it read then, so the agent finds it even if it moved.
    let code: String
    var body: String

    init(id: UUID = UUID(), path: String, side: PrLineNote.Side, line: Int?, code: String, body: String = "") {
        self.id = id
        self.path = path
        self.side = side
        self.line = line
        self.code = code
        self.body = body
    }

    /// A new comment on `line` of `path`'s diff; nil where a line has no number.
    init?(path: String, on line: DiffLine) {
        guard let spot = line.noteSpot else { return nil }
        self.init(path: path, side: spot.side, line: spot.line, code: line.text)
    }

    /// The comments on `line`, which draw under it.
    static func on(_ line: DiffLine, in comments: [ReviewComment]) -> [ReviewComment] {
        guard !comments.isEmpty, let spot = line.noteSpot else { return [] }
        return comments.filter { $0.line == spot.line && $0.side == spot.side }
    }
}

extension DiffLine {
    /// Where a note on the line goes: the new file's number for an added or unchanged
    /// line, the old file's for a removed one.
    var noteSpot: (side: PrLineNote.Side, line: Int)? {
        guard kind != .hunk else { return nil }
        let removed = kind == .removed
        return (removed ? oldNumber : newNumber).map { (removed ? .left : .right, $0) }
    }
}

// The message the agent gets, worded exactly as the desktop's reviewComments.ts.
extension ReviewComment {
    /// Every comment as one message, each under the line it's about.
    static func prompt(_ comments: [ReviewComment]) -> String {
        let written = sorted(comments.filter { !$0.words.isEmpty })
        let intro = written.count == 1
            ? "I reviewed your changes and left a comment. Please address it:"
            : "I reviewed your changes and left \(written.count) comments. Please address each one:"
        return ([intro] + written.map(\.block)).joined(separator: "\n\n")
    }

    /// In reading order: by file, then the old version's lines before the new one's.
    static func sorted(_ comments: [ReviewComment]) -> [ReviewComment] {
        comments.sorted { a, b in
            let files = a.path.caseInsensitiveCompare(b.path)
            if files != .orderedSame { return files == .orderedAscending }
            if a.path != b.path { return a.path < b.path }
            if a.side != b.side { return a.side == .left }
            return (a.line ?? 0) < (b.line ?? 0)
        }
    }

    private var words: String { body.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var block: String {
        let place = path + (line.map { ":\($0)" } ?? "") + (side == .left ? " (old version)" : "")
        var trimmed = code
        while trimmed.last?.isWhitespace == true { trimmed.removeLast() }
        return ([place] + (trimmed.isEmpty ? [] : ["> \(trimmed)"]) + [words]).joined(separator: "\n")
    }
}
