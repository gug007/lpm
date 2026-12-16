import Foundation

/// Finding a noted line again after a push changed a pull request's files, or an
/// agent changed a file under review, so a note stays on the code it's about and
/// never lands on another line.
enum PrNotePlacing {
    private struct Line {
        let number: Int
        let text: String
    }

    /// `note`, written on `old`'s files, on the same code in `new`'s. Nil when that
    /// code is gone, or is there more than once and nothing tells which it was.
    static func place(_ note: PrLineNote, from old: [PrFile], to new: [PrFile]) -> PrLineNote? {
        guard let before = old.first(where: { $0.path == note.path }),
              let after = new.first(where: { $0.path == note.path }) else { return nil }
        guard let line = line(note.line, note.side, from: before.diff, to: after.diff) else { return nil }
        return PrLineNote(path: note.path, line: line, side: note.side, body: note.body)
    }

    /// Where line `number` of `old` is in `new`, two diffs of one file; nil as `place`.
    static func line(_ number: Int, _ side: PrLineNote.Side, from old: String, to new: String) -> Int? {
        if old == new { return number }
        let was = lines(old, side)
        let now = lines(new, side)
        guard let at = was.firstIndex(where: { $0.number == number }) else { return nil }
        let same = now.indices.filter { now[$0].text == was[at].text }
        let besideTheSame = same.filter { i in
            [-1, 1].contains { step in
                was.indices.contains(at + step) && now.indices.contains(i + step)
                    && was[at + step].text == now[i + step].text
            }
        }
        let telling = was[at].text.contains { $0.isLetter || $0.isNumber }
        guard let found = only(besideTheSame) ?? (telling ? only(same) : nil) else { return nil }
        return now[found].number
    }

    private static func only(_ found: [Int]) -> Int? { found.count == 1 ? found[0] : nil }

    /// The lines a note can be on at `side`: the removed ones by their old number,
    /// or the rest by their new one.
    private static func lines(_ diff: String, _ side: PrLineNote.Side) -> [Line] {
        var out: [Line] = []
        var old = 0, new = 0
        for raw in diff.replacingOccurrences(of: "\r\n", with: "\n")
            .split(separator: "\n", omittingEmptySubsequences: false) {
            if raw.hasPrefix("@@") {
                (old, new) = starts(raw)
                continue
            }
            let text = String(raw.dropFirst())
            switch raw.first {
            case "-":
                if side == .left { out.append(Line(number: old, text: text)) }
                old += 1
            case "+", " ":
                if side == .right { out.append(Line(number: new, text: text)) }
                new += 1
                if raw.first == " " { old += 1 }
            default: continue
            }
        }
        return out
    }

    /// 12 and 14 out of `@@ -12,6 +14,8 @@ context`.
    private static func starts(_ header: Substring) -> (old: Int, new: Int) {
        let parts = header.split(separator: " ")
        func start(_ sign: Character) -> Int {
            parts.first { $0.first == sign }
                .flatMap { Int($0.dropFirst().prefix { $0 != "," }) } ?? 0
        }
        return (start("-"), start("+"))
    }
}

extension PrLineNote {
    /// The note as part of a review's summary, once its line is gone.
    var inSummary: String { "`\(path)` line \(line): \(body.trimmingCharacters(in: .whitespacesAndNewlines))" }
}
