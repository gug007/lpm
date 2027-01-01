import SwiftUI

/// What in a command deserves a second look before it runs: the desktop's `findRisk`
/// (commandDetect.ts), whose test keeps the two lists the same.
struct CommandRisk {
    let reason: String
    /// The part of the command that does it.
    let range: Range<String.Index>

    private static let risks: [(reason: String, test: NSRegularExpression)] = [
        ("Deletes files", #"(?:^|[;&|(\n]\s*|\b(?:sudo|xargs)\s+)rm\s"#),
        ("Discards changes", #"\bgit\s+(?:clean\s+-\w*f|reset\s+--hard|checkout\s+(?:--\s+)?\.(?:\s|$)|restore\s+\.(?:\s|$))"#),
        ("Rewrites history on the remote", #"\bgit\s+push\b.*\s(?:--force(?:-with-lease)?|-f)\b"#),
        ("Deletes a branch", #"\bgit\s+branch\s+-D\b"#),
        ("Runs a downloaded script", #"\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b"#),
        ("Runs as administrator", #"\bsudo\b"#),
        ("Erases a disk", #"\b(?:dd|mkfs(?:\.\w+)?|shred)\s|\bdiskutil\s+erase"#),
        ("Changes permissions", #"\bchmod\s+(?:-R\s+)?777\b|\bchown\s+-R\b"#),
        ("Stops processes", #"\b(?:kill(?:all)?\s+-9|pkill)\b"#),
        ("Deletes data", #"(?i)\b(?:drop|truncate)\s+(?:table|database)\b"#),
        ("Deletes resources", #"\b(?:docker\s+(?:system\s+prune|volume\s+rm|rm\s+-f)|kubectl\s+delete|terraform\s+destroy)\b"#),
        ("Publishes a package", #"\b(?:npm|pnpm|yarn|cargo|gem)\s+publish\b"#),
    ].map { ($0, try! NSRegularExpression(pattern: $1)) }

    private static let lead = CharacterSet(charactersIn: " \t\n;&|(")

    init?(_ command: String) {
        let all = NSRange(command.startIndex..., in: command)
        for (reason, test) in Self.risks {
            guard let hit = test.firstMatch(in: command, range: all),
                  var range = Range(hit.range, in: command) else { continue }
            while let first = command[range].unicodeScalars.first, Self.lead.contains(first) {
                range = command.index(after: range.lowerBound)..<range.upperBound
            }
            while let last = command[range].last, last.isWhitespace {
                range = range.lowerBound..<command.index(before: range.upperBound)
            }
            self.reason = reason
            self.range = range
            return
        }
        return nil
    }

    /// `command` with the part that can't be undone in amber.
    static func tinted(_ command: String) -> AttributedString {
        var text = AttributedString(command)
        if let risk = CommandRisk(command), let range = Range(risk.range, in: text) {
            text[range].foregroundColor = .orange
        }
        return text
    }
}

/// Over the answers to a command that deserves a second look: why.
struct CommandRiskLine: View {
    let risk: CommandRisk

    var body: some View {
        Label(risk.reason, systemImage: "exclamationmark.triangle")
            .font(.footnote)
            .foregroundStyle(.orange)
            .fixedSize(horizontal: false, vertical: true)
    }
}
