import Foundation

/// One change of a file: a run of added and removed lines, and the unchanged ones
/// around it.
struct CommitChange: Equatable {
    /// The line of the last commit's version it starts at, and the line of the file.
    let oldStart: Int
    let newStart: Int
    var removed: [String] = []
    var added: [String] = []
    var before: [String] = []
    var after: [String] = []

    /// The change alone as a diff, to show it like any other.
    var diff: String {
        let around = before.count + after.count
        let header = "@@ -\(oldStart - before.count),\(removed.count + around) "
            + "+\(newStart - before.count),\(added.count + around) @@"
        let lines = before.map { " " + $0 } + removed.map { "-" + $0 } + added.map { "+" + $0 } + after.map { " " + $0 }
        return ([header] + lines).joined(separator: "\n")
    }
}

/// A changed file as its separate changes (`gitFileParts`), the desktop commit
/// window's ticks.
struct CommitFileChanges: Equatable {
    /// The two versions the changes are between, which a commit hands back.
    let stamp: String
    let changes: [CommitChange]
    /// Its permissions changed too, which go in only with all of its changes.
    let modeChanged: Bool

    private static let context = 2

    /// Nil for a file that only goes in whole, and for a diff that doesn't split the
    /// way the Mac split it: the ticks go by number.
    init?(_ o: [String: Any]?) {
        guard let o, let stamp = o["stamp"] as? String, let diff = o["diff"] as? String else { return nil }
        self.stamp = stamp
        modeChanged = o["modeChanged"] as? Bool ?? false
        changes = Self.changes(in: diff)
        guard changes.count == o["parts"] as? Int else { return nil }
    }

    /// Reads bytes, as a Swift string takes "\r\n" for one character.
    static func changes(in diff: String) -> [CommitChange] {
        var found: [CommitChange] = []
        var (oldNo, oldLeft, newNo, newLeft) = (0, 0, 0, 0)
        // Whether the last line was changed too, and the unchanged ones up to here.
        var open = false
        var unchanged: [String] = []
        // Unchanged lines since the hunk's last change; nil before its first.
        var since: Int?
        for line in diff.utf8.split(separator: UInt8(ascii: "\n"), omittingEmptySubsequences: false) {
            if oldLeft <= 0, newLeft <= 0 {
                guard let hunk = header(String(decoding: line, as: UTF8.self)) else { continue }
                (oldNo, oldLeft, newNo, newLeft) = hunk
                (open, unchanged, since) = (false, [], nil)
                continue
            }
            let text = String(decoding: line.dropFirst(), as: UTF8.self)
            let mark = line.first
            if mark == UInt8(ascii: "\\") { continue }
            guard mark == UInt8(ascii: "+") || mark == UInt8(ascii: "-") else {
                if let passed = since {
                    if passed < context { found[found.count - 1].after.append(text) }
                    since = passed + 1
                }
                open = false
                unchanged.append(text)
                (oldNo, oldLeft, newNo, newLeft) = (oldNo + 1, oldLeft - 1, newNo + 1, newLeft - 1)
                continue
            }
            if !open {
                found.append(CommitChange(oldStart: oldNo, newStart: newNo, before: unchanged.suffix(context)))
                (open, unchanged, since) = (true, [], 0)
            }
            if mark == UInt8(ascii: "+") {
                found[found.count - 1].added.append(text)
                (newNo, newLeft) = (newNo + 1, newLeft - 1)
            } else {
                found[found.count - 1].removed.append(text)
                (oldNo, oldLeft) = (oldNo + 1, oldLeft - 1)
            }
        }
        return found
    }

    /// `@@ -12,6 +14,8 @@` as (12, 6, 14, 8).
    static func header(_ line: String) -> (Int, Int, Int, Int)? {
        guard line.hasPrefix("@@ -") else { return nil }
        let words = line.split(separator: " ", maxSplits: 3)
        guard words.count > 2 else { return nil }
        func side(_ word: Substring) -> (Int, Int)? {
            let numbers = word.dropFirst().split(separator: ",")
            guard let at = numbers.first.flatMap({ Int($0) }) else { return nil }
            return (at, numbers.count > 1 ? Int(numbers[1]) ?? 0 : 1)
        }
        guard let old = side(words[1]), let new = side(words[2]) else { return nil }
        return (old.0, old.1, new.0, new.1)
    }
}
