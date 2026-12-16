import Foundation

/// A file's diff with some of the unchanged lines around its changes put back, as a
/// diff again, so they parse, color and take comments as its own lines do.
enum DiffExpansion {
    private struct Hunk {
        /// The first line it covers in each version of the file.
        var old: Int
        var new: Int
        var lines: [String]
        var context: String
        /// Only lines put back so far, none of the diff's own.
        var revealed = false

        var oldEnd: Int { old + lines.filter { !$0.hasPrefix("+") }.count }
        var newEnd: Int { new + lines.filter { !$0.hasPrefix("-") }.count }

        var text: String {
            func range(_ start: Int, _ end: Int) -> String { "\(end > start ? start : start - 1),\(end - start)" }
            let header = "@@ -\(range(old, oldEnd)) +\(range(new, newEnd)) @@"
            return ([context.isEmpty ? header : "\(header) \(context)"] + lines).joined(separator: "\n")
        }
    }

    /// `diff` with the lines `opened` (numbered as in the old file) back in, read from
    /// `file`, the new version's lines. Nil when the file isn't the one the diff is of.
    static func text(_ diff: String, file: [String], opened: [ClosedRange<Int>]) -> String? {
        let hunks = hunks(diff)
        guard !hunks.isEmpty, hunks.allSatisfy({ matches($0, file) }) else { return nil }
        let opened = opened.sorted { $0.lowerBound < $1.lowerBound }
        var out: [Hunk] = []
        var old = 1, new = 1
        for hunk in hunks {
            reveal(opened, from: old, to: hunk.old, shift: new - old, in: file, onto: &out)
            add(hunk, to: &out)
            (old, new) = (hunk.oldEnd, hunk.newEnd)
        }
        reveal(opened, from: old, to: file.count + 1 - (new - old), shift: new - old, in: file, onto: &out)
        return out.map(\.text).joined(separator: "\n")
    }

    /// A file's text as the lines a diff counts.
    static func lines(_ text: String) -> [String] {
        // "\r\n" is a single Character in Swift, so it has to go before the split.
        var lines = text.replacingOccurrences(of: "\r\n", with: "\n")
            .split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
        // What the newline ending the last line leaves behind isn't a line.
        if lines.last == "" { lines.removeLast() }
        return lines
    }

    private static func hunks(_ diff: String) -> [Hunk] {
        var out: [Hunk] = []
        let raw = lines(diff)
        for (i, line) in raw.enumerated() {
            if line.hasPrefix("@@") {
                let header = ParsedDiff.parseHunkHeader(line)
                out.append(Hunk(old: header.oldStart, new: header.newStart, lines: [], context: header.context))
            } else if !out.isEmpty, !line.hasPrefix("\\"), !ParsedDiff.isFileHeader(raw, i) {
                let own = line.hasPrefix("+") || line.hasPrefix("-") || line.hasPrefix(" ")
                out[out.count - 1].lines.append(own ? line : " " + line)
            }
        }
        // A side with no lines names the line before the hunk, not its first.
        return out.map { hunk in
            var hunk = hunk
            if hunk.oldEnd == hunk.old { hunk.old += 1 }
            if hunk.newEnd == hunk.new { hunk.new += 1 }
            return hunk
        }
    }

    private static func matches(_ hunk: Hunk, _ file: [String]) -> Bool {
        let lines = hunk.lines.filter { !$0.hasPrefix("-") }.map { $0.dropFirst() }
        let at = hunk.new - 1
        guard at >= 0, at + lines.count <= file.count else { return lines.isEmpty }
        return zip(lines, file[at...]).allSatisfy { $0 == $1 }
    }

    /// Puts back the lines in both `opened` and `from..<to`.
    private static func reveal(_ opened: [ClosedRange<Int>], from: Int, to: Int, shift: Int,
                               in file: [String], onto out: inout [Hunk]) {
        var from = from
        for range in opened {
            let first = max(range.lowerBound, from), end = min(range.upperBound + 1, to)
            guard first < end, first + shift >= 1, end + shift - 1 <= file.count else { continue }
            let lines = file[(first + shift - 1)..<(end + shift - 1)].map { " " + $0 }
            add(Hunk(old: first, new: first + shift, lines: lines, context: "", revealed: true), to: &out)
            from = end
        }
    }

    /// Adds `hunk`, joined to the one before when nothing is left between them.
    private static func add(_ hunk: Hunk, to out: inout [Hunk]) {
        guard var last = out.last, last.oldEnd == hunk.old, last.newEnd == hunk.new else {
            out.append(hunk)
            return
        }
        // Its function is named over the lines put back above it, unless it's in them.
        if last.revealed, !hunk.context.isEmpty, !last.lines.contains(where: { $0.contains(hunk.context) }) {
            last.context = hunk.context
        }
        last.lines += hunk.lines
        last.revealed = last.revealed && hunk.revealed
        out[out.count - 1] = last
    }
}
