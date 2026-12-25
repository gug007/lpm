import Foundation

extension AgentDialog {
    private static let shellTitle = /^(?:Bash|PowerShell) command$/

    /// What the question is about, whole: the command or the change itself, `what`,
    /// and what the agent says over it, `why`. Claude Code titles a command and
    /// describes it on the next line; Codex marks it with "$". The desktop's
    /// agentDialogAbout.ts.
    var about: (why: [String], what: [String]) {
        let lines = details + more
        let marked = lines.firstIndex { $0.hasPrefix("$ ") }
        let titled = lines.first.map { $0.wholeMatch(of: Self.shellTitle) != nil } ?? false
        let at = marked ?? (titled ? min(2, lines.count - 1) : 0)
        return (Array(lines[..<at]), Array(lines[at...]))
    }
}
