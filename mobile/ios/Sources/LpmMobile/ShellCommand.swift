import Foundation

/// What a shell block in Markdown gives a new terminal to run, as the desktop's
/// code blocks read it (`codeRun.ts`).
enum ShellCommand {
    private static let languages: Set<String> = [
        "sh", "bash", "zsh", "shell", "console", "shell-session", "shellsession", "terminal",
    ]

    static func isShell(_ language: String) -> Bool { languages.contains(language.lowercased()) }

    /// What Run in Terminal types for a block, or nothing where it isn't offered: a
    /// shell block, or one of plain text that reads as commands and isn't a file's.
    static func offered(_ code: String, language: String, file: CodeFile?) -> String {
        let runs = isShell(language)
            || (file == nil && MarkdownBlock.isPlainText(language) && PlainCommands.reads(code))
        return runs ? commands(code) : ""
    }

    /// The commands a block holds. A session shown with "$ " prompts gives the
    /// lines after them, and the lines that continue one, but not their output.
    static func commands(_ code: String) -> String {
        let lines = code.components(separatedBy: "\n")
        guard lines.contains(where: { prompted($0) != nil }) else { return trimmed(code) }
        var kept: [String] = []
        var continued = false
        for line in lines {
            let command = prompted(line)
            guard command != nil || continued else { continue }
            let next = command ?? line
            kept.append(next)
            continued = next.trimmingCharacters(in: .whitespaces).hasSuffix("\\")
        }
        return trimmed(kept.joined(separator: "\n"))
    }

    private static func prompted(_ line: String) -> String? {
        let start = line.drop { $0 == " " || $0 == "\t" }
        guard start.hasPrefix("$ ") else { return nil }
        return String(start.dropFirst(2))
    }

    private static func trimmed(_ text: String) -> String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
}
