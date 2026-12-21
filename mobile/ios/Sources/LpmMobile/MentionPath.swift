import Foundation

/// A path after "@" as the agent reads one with a space in it (the desktop's
/// `mentionPath`): Claude Code takes `@my file.txt` as a file named "my" and
/// attaches nothing, so the path goes in quotes; Gemini CLI wants each space
/// escaped. Kept in step with Android's `mentionPath`.
func mentionPath(_ path: String, agent: String, windows: Bool = false) -> String {
    guard path.contains(where: \.isWhitespace) else { return path }
    if agent == "gemini", !windows {
        return path.replacingOccurrences(of: ##"[ \t()\[\]{};|*?$`'"#&<>!~\\]"##, with: "\\\\$0", options: .regularExpression)
    }
    return path.contains("\"") ? path : "\"\(path)\""
}
