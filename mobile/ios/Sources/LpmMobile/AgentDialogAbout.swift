import Foundation

extension AgentDialog {
    static let shellTitle = /^(?:Bash|PowerShell) command$/
    private static let reason = /^Reason:\s+/
    private static let runsHere = /Environment:\s+local/

    /// What the question is about, whole: the command or the change itself, `what`,
    /// and what the agent says over it, `why`. Claude Code titles a command and
    /// describes it on the next line; Codex marks it with "$". The desktop's
    /// agentDialogAbout.ts.
    var about: (why: [String], what: [String]) {
        let lines = details + more
        let marked = lines.firstIndex { $0.hasPrefix("$ ") }
        let titled = lines.first.map { $0.wholeMatch(of: Self.shellTitle) != nil } ?? false
        let at = marked ?? (titled ? min(2, lines.count - 1) : 0)
        return (lines[..<at].filter { $0.wholeMatch(of: Self.shellTitle) == nil }, Array(lines[at...]))
    }

    /// What the agent says a command it wants to run is for, under where it would run when
    /// that isn't on the Mac itself; nil when it says neither.
    var commandPurpose: String? {
        let why = about.why
        let titled = details.first.map { $0.wholeMatch(of: Self.shellTitle) != nil } ?? false
        let from = why.firstIndex { $0.prefixMatch(of: Self.reason) != nil } ?? (titled ? 0 : why.count)
        let purpose = why[from...].joined(separator: " ").replacing(Self.reason, with: "", maxReplacements: 1)
        let said = (why[..<from].filter { $0.wholeMatch(of: Self.runsHere) == nil } + [purpose]).filter { !$0.isEmpty }
        return said.isEmpty ? nil : said.joined(separator: "\n")
    }
}
