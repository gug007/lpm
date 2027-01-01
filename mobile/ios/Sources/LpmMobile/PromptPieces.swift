import Foundation

/// A mention in a sent prompt, as the desktop's composer chipped it: a block the
/// "@" menu captured (logs, output, changes, a commit, a pull request, an issue)
/// or a file or folder.
struct PromptChip: Equatable {
    enum Kind: Equatable { case terminal, service, diff, commit, pr, issue, note, file, folder }
    /// The composer's chip families: places indigo, git orange, output teal, the rest sky.
    enum Hue { case place, git, output, sky }

    let kind: Kind
    let label: String
    let detail: String?
    /// What went to the agent in its place.
    let sent: String

    var hue: Hue {
        switch kind {
        case .terminal, .service: return .output
        case .diff, .commit, .pr, .issue: return .git
        case .folder: return .place
        case .file, .note: return .sky
        }
    }

    var symbol: String {
        switch kind {
        case .terminal: return "terminal"
        case .service: return "scroll"
        case .diff: return "plusminus"
        case .commit: return "smallcircle.filled.circle"
        case .pr: return "arrow.triangle.pull"
        case .issue: return "circle.circle"
        case .note: return "note"
        case .file: return "doc"
        case .folder: return "folder"
        }
    }

    /// The card's name for it.
    var noun: String {
        switch kind {
        case .terminal: return "Terminal output"
        case .service: return "Service logs"
        case .diff: return "Changes"
        case .commit: return "Commit"
        case .pr: return "Pull request"
        case .issue: return "Issue"
        case .note: return "Note"
        case .file: return "File"
        case .folder: return "Folder"
        }
    }
}

/// A sent prompt read back into what it was made of, as the desktop reads it
/// (promptPieces.ts): the words, a slash command leading them, fenced code, lines
/// quoted from a reply, and the mentions the composer showed as chips.
enum PromptPiece: Equatable {
    case text(String)
    case command(String)
    /// A file or folder mentioned with "@", in the words.
    case mention(PromptChip)
    case code(language: String, code: String)
    case quote(String)
    /// A captured block, on its own line.
    case block(PromptChip)

    var isBlock: Bool {
        switch self {
        case .code, .quote, .block: return true
        default: return false
        }
    }
}

enum PromptPieces {
    /// The slash command `text` opens with, such as "/review".
    static func leadingCommand(_ text: String) -> Substring? {
        guard let m = text.prefixMatch(of: #/\/[A-Za-z][\w:.\-]*/#),
              m.range.upperBound == text.endIndex || text[m.range.upperBound].isWhitespace else { return nil }
        return m.output
    }

    static func of(_ text: String) -> [PromptPiece] {
        let lines = text.components(separatedBy: "\n")
        var pieces: [PromptPiece] = []
        var run: [String] = []
        func flush() {
            guard !run.isEmpty else { return }
            pieces += words(run)
            run = []
        }
        var i = 0
        while i < lines.count {
            if let (prefix, chip, end) = block(lines, at: i) {
                run.append(prefix)
                flush()
                pieces.append(.block(chip))
                i = end + 1
                continue
            }
            if let (code, end) = fenced(lines, at: i) {
                flush()
                pieces.append(code)
                i = end + 1
                continue
            }
            run.append(lines[i])
            i += 1
        }
        flush()
        if case .text(let first)? = pieces.first, text.hasPrefix(first), let name = leadingCommand(first) {
            let rest = String(first[name.endIndex...])
            pieces.replaceSubrange(0..<1, with: [.command(String(name))] + (rest.isEmpty ? [] : [.text(rest)]))
        }
        return tidy(pieces.flatMap(mentions))
    }

    /// The start of a prompt too long for the list, with the fence it was cut inside
    /// closed, so it's drawn as that block until the rest is read; nil when it was cut in
    /// the words.
    static func closeCut(_ text: String) -> String? {
        let start = text.dropLast()
        var open: String?
        for line in start.split(separator: "\n", omittingEmptySubsequences: false).map(String.init) {
            if let mark = open {
                if closes(line, mark) { open = nil }
            } else {
                open = fence(line)?.mark
            }
        }
        return open.map { "\(start)\n\($0)" }
    }

    // MARK: Blocks

    /// A "<heading>:" line over a fence the "@" menu wrote, and the line its fence
    /// closes on. Words before the heading on its line stay words.
    private static func block(_ lines: [String], at i: Int) -> (String, PromptChip, Int)? {
        guard i + 1 < lines.count, lines[i].hasSuffix(":"),
              let open = lines[i + 1].wholeMatch(of: #/(`{3,})[\w-]*/#) else { return nil }
        let fence = String(open.output.1)
        guard let close = lines.indices.first(where: { $0 > i + 1 && lines[$0] == fence }) else { return nil }
        let body = lines[(i + 2)..<close].joined(separator: "\n")
        let line = lines[i].dropLast()
        guard let (start, chip) = heading(line, body: body) else { return nil }
        let sent = lines[i...close].joined(separator: "\n").dropFirst(line[..<start].count)
        let made = PromptChip(kind: chip.kind, label: chip.label, detail: chip.detail, sent: String(sent))
        return (String(line[..<start]), made, close)
    }

    private static func heading(_ line: Substring, body: String) -> (String.Index, PromptChip)? {
        func chip(_ kind: PromptChip.Kind, _ label: String, _ detail: String?) -> PromptChip {
            PromptChip(kind: kind, label: label, detail: detail, sent: "")
        }
        if let m = line.firstMatch(of: #/terminal output$/#) {
            return (m.range.lowerBound, chip(.terminal, "terminal", plural(lineCount(body), "line")))
        }
        if let m = line.firstMatch(of: #/Last terminal command \(exit code (-?\d+)\)$/#) {
            return (m.range.lowerBound, commandChip(body, exitCode: String(m.output.1)))
        }
        if let m = line.firstMatch(of: #/(\S+) service logs$/#) {
            return (m.range.lowerBound, chip(.service, String(m.output.1), "logs · \(plural(lineCount(body), "line"))"))
        }
        if let m = line.firstMatch(of: #/Uncommitted changes \((\d+) files?\)$/#) {
            return (m.range.lowerBound, chip(.diff, "Uncommitted changes", plural(Int(m.output.1) ?? 0, "file")))
        }
        if let m = line.firstMatch(of: #/Changes on this branch since \S+ \((\d+) files?\)$/#) {
            return (m.range.lowerBound, chip(.diff, "Changes on this branch", plural(Int(m.output.1) ?? 0, "file")))
        }
        if let m = line.firstMatch(of: #/Commit ([0-9a-f]{7,40})$/#) {
            return (m.range.lowerBound, chip(.commit, String(m.output.1.prefix(7)), commitSubject(body)))
        }
        if let m = line.firstMatch(of: #/Pull request \#(\d+)$/#) {
            let thread = Thread(body)
            return (m.range.lowerBound, chip(.pr, "#\(m.output.1)", thread.comments > 0 ? plural(thread.comments, "comment") : thread.title))
        }
        if let m = line.firstMatch(of: #/Issue \#(\d+)$/#) {
            return (m.range.lowerBound, chip(.issue, "#\(m.output.1)", Thread(body).title))
        }
        if let m = line.firstMatch(of: #/Project note$/#) {
            return (m.range.lowerBound, chip(.note, MentionNote.name(body), nil))
        }
        return nil
    }

    /// Fenced code, closed by a fence of its own kind; an unclosed fence is words.
    private static func fenced(_ lines: [String], at i: Int) -> (PromptPiece, Int)? {
        guard let (mark, info) = fence(lines[i]),
              let close = lines.indices.first(where: { $0 > i && closes(lines[$0], mark) }) else { return nil }
        let language = info.trimmingCharacters(in: .whitespaces).split(separator: " ").first.map(String.init) ?? ""
        return (.code(language: language, code: lines[(i + 1)..<close].joined(separator: "\n")), close)
    }

    private static func fence(_ line: String) -> (mark: String, info: String)? {
        guard let open = line.wholeMatch(of: #/ {0,3}(`{3,}|~{3,})([^`]*)/#) else { return nil }
        return (String(open.output.1), String(open.output.2))
    }

    private static func closes(_ line: String, _ mark: String) -> Bool {
        let rest = line.drop { $0 == " " }
        guard line.count - rest.count <= 3 else { return false }
        let run = rest.prefix { $0 == mark.first }
        return run.count >= mark.count && rest.dropFirst(run.count).allSatisfy(\.isWhitespace)
    }

    // MARK: Words

    /// Words between the other pieces: runs of quoted lines come apart from the rest.
    private static func words(_ lines: [String]) -> [PromptPiece] {
        var out: [PromptPiece] = []
        var run: [String] = []
        var quoting = false
        func flush() {
            guard !run.isEmpty else { return }
            let joined = run.joined(separator: "\n")
            out.append(quoting ? .quote(joined) : .text(joined))
            run = []
        }
        for line in lines {
            let quoted = line.prefixMatch(of: #/ {0,3}>/#) != nil
            if quoted != quoting {
                flush()
                quoting = quoted
            }
            run.append(quoted ? String(line.replacing(#/^ {0,3}> ?/#, with: "", maxReplacements: 1)) : line)
        }
        flush()
        return out
    }

    /// "@/a/path" standing alone in the words, as a chip.
    private static func mentions(_ piece: PromptPiece) -> [PromptPiece] {
        guard case .text(let text) = piece else { return [piece] }
        var out: [PromptPiece] = []
        var at = text.startIndex
        for m in text.matches(of: #/@(\/[^\s]+)/#) {
            let start = m.range.lowerBound
            guard start == text.startIndex || text[text.index(before: start)].isWhitespace || text[text.index(before: start)] == "(" else { continue }
            var path = String(m.output.1)
            while let last = path.last, ".,;:!?)".contains(last) { path.removeLast() }
            let end = text.index(start, offsetBy: path.count + 1)
            if at < start { out.append(.text(String(text[at..<start]))) }
            let trimmed = path.hasSuffix("/") ? String(path.dropLast()) : path
            let name = (trimmed as NSString).lastPathComponent
            let isFile = !path.hasSuffix("/") && !(name as NSString).pathExtension.isEmpty
            out.append(.mention(PromptChip(kind: isFile ? .file : .folder, label: name.isEmpty ? path : name, detail: nil,
                                           sent: String(text[start..<end]))))
            at = end
        }
        if at < text.endIndex { out.append(.text(String(text[at...]))) }
        return out.isEmpty ? [piece] : out
    }

    /// Blank lines beside a block are the block's own margin.
    private static func tidy(_ pieces: [PromptPiece]) -> [PromptPiece] {
        pieces.indices.compactMap { i in
            guard case .text(var text) = pieces[i] else { return pieces[i] }
            if i > 0, pieces[i - 1].isBlock { text = String(text.drop { $0 == "\n" }) }
            if i < pieces.count - 1, pieces[i + 1].isBlock {
                while text.last == "\n" { text.removeLast() }
            }
            return text.isEmpty ? nil : .text(text)
        }
    }

    // MARK: What a block says

    private static func lineCount(_ text: String) -> Int {
        text.isEmpty ? 0 : text.components(separatedBy: "\n").count
    }

    private static func plural(_ n: Int, _ noun: String) -> String {
        n == 1 ? "1 \(noun)" : "\(n) \(noun)s"
    }

    /// A command's block opens with the command itself, as a prompt shows it. Ctrl-C ends one
    /// with 130.
    private static func commandChip(_ body: String, exitCode: String) -> PromptChip {
        let line = body.components(separatedBy: "\n")[0]
        let command = line.hasPrefix("$ ") ? String(line.dropFirst(2)) : line
        let outcome = exitCode == "0" ? "" : exitCode == "130" ? "stopped" : "failed"
        return PromptChip(kind: .terminal, label: command.count > 48 ? command.prefix(47) + "…" : command,
                          detail: [outcome, plural(lineCount(body), "line")].filter { !$0.isEmpty }.joined(separator: " · "),
                          sent: "")
    }

    /// GitShowCommit's "commit <sha>\nAuthor: …\nDate: …\n\n<message>…", its message's first line.
    private static func commitSubject(_ body: String) -> String {
        let lines = body.components(separatedBy: "\n")
        guard let blank = lines.indices.first(where: { $0 > 0 && lines[$0].isEmpty }) else { return "" }
        let message = lines[(blank + 1)...].prefix { line in
            !(line.hasPrefix("diff --git") || line.firstMatch(of: #/^ \S.* \| /#) != nil)
        }
        return message.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            .components(separatedBy: "\n").first ?? ""
    }

    /// A pull request's or issue's "#N title\nurl\n\nbody\n\nDiscussion:\n- …".
    private struct Thread {
        let title: String
        let comments: Int

        init(_ body: String) {
            let lines = body.components(separatedBy: "\n")
            title = lines.first.flatMap { $0.wholeMatch(of: #/\#\d+ (.*)/#) }.map { String($0.output.1) } ?? ""
            if let split = lines.firstIndex(where: { $0 == "Discussion:" || $0 == "Comments:" }) {
                comments = lines[(split + 1)...].filter { $0.hasPrefix("- ") }.count
            } else {
                comments = 0
            }
        }
    }
}
