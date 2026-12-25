import Foundation

/// The lines the hook panel's folded output shows (the desktop's `hookPreview.ts`):
/// the ones that report something, each under its file's line, else the last few.
enum CommitHookPreview {
    struct Line: Equatable {
        let text: String
        /// Names the file the lines under it are about.
        var file = false
    }

    private static let shownFindings = 6

    // lint-staged's and listr's progress rows, and a hook manager's own exit line.
    private static let noise = regex(#"^\s*(\[(STARTED|COMPLETED|SKIPPED|SUCCESS|TITLE)\]|husky - |hint: )"#)
    private static let finding = regex(#"(?i)error|warning|✖|×|failed|\d+:\d+"#)
    // The check that failed and how much it found, which the headline above the
    // output already says.
    private static let said = regex(#"^\s*(\[FAILED\]|[✖×]\s.*(:|\[FAILED\])\s*$|[✖×]\s+(found )?\d+ problems?\b)|^\S.*\.{3,}.*Failed$|^Found \d+ errors?\b"#)
    // "  12:7  error  …": eslint's and stylelint's rows, under their file's line.
    private static let underFile = regex(#"^\s+\d+:\d+\s"#)
    private static let indented = regex(#"^\s+\S"#)
    private static let pathLike = regex(#"[\\/]|\.\w+$"#)

    /// `root` is the project's folder on the Mac, when it says; `files` the commit's,
    /// by their paths inside it.
    static func lines(_ output: String, root: String, files: [String]) -> [Line] {
        let lines = output.components(separatedBy: "\n")
        let shown = lines.map { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !matches($0, noise) }
        let fileOf = fileLines(in: lines)
        let fileLines = Set(fileOf.compactMap { $0 })
        let findings = lines.indices.filter {
            shown[$0] && !fileLines.contains($0) && matches(lines[$0], finding) && !matches(lines[$0], said)
        }
        guard !findings.isEmpty else {
            return lines.indices.filter { shown[$0] }.suffix(shownFindings).map { Line(text: lines[$0]) }
        }
        var current: Int?
        return findings.prefix(shownFindings).flatMap { at -> [Line] in
            let row = Line(text: lines[at])
            guard let above = fileOf[at], above != current else { return [row] }
            current = above
            let path = lines[above].trimmingCharacters(in: .whitespacesAndNewlines)
            return [Line(text: insideProject(path, root: root, files: files), file: true), row]
        }
    }

    /// For each line, the one above it naming the file it's about.
    private static func fileLines(in lines: [String]) -> [Int?] {
        var current: Int?
        return lines.enumerated().map { at, line in
            if matches(line, indented) { return matches(line, underFile) ? current : nil }
            current = matches(line, pathLike) && !matches(line, noise) && !matches(line, said) ? at : nil
            return nil
        }
    }

    /// `path` inside the project. Where the hook ran in a folder the Mac names another
    /// way, the commit's own files say which one it is.
    private static func insideProject(_ path: String, root: String, files: [String]) -> String {
        let slashed = path.replacingOccurrences(of: "\\", with: "/")
        let folder = root.replacingOccurrences(of: "\\", with: "/")
        let prefix = folder.hasSuffix("/") ? folder : folder + "/"
        // A Windows computer's folders read the same in any case.
        let windows = root.dropFirst().hasPrefix(":")
        if !root.isEmpty, slashed.range(of: prefix, options: windows ? [.anchored, .caseInsensitive] : .anchored) != nil {
            return String(slashed.dropFirst(prefix.count))
        }
        return files.first { slashed.hasSuffix("/" + $0) } ?? path
    }

    // Compiled once: a hook can print thousands of lines.
    private static func regex(_ pattern: String) -> NSRegularExpression { try! NSRegularExpression(pattern: pattern) }

    private static func matches(_ text: String, _ regex: NSRegularExpression) -> Bool {
        regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
    }
}
