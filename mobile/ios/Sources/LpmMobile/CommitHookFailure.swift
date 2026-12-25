import Foundation

/// A commit a git hook stopped, as the Mac read it (PROTOCOL.md, `gitCommit`'s
/// `hookFailure`): the desktop's `HookFailure`, with what its panel says.
struct CommitHookFailure: Equatable {
    /// The hook's name as git calls it: "pre-commit", "commit-msg".
    let hook: String
    /// What it found in a few words, when its output says.
    let summary: String?
    /// What it printed, without colours.
    let output: String
    /// The picked files the hook rewrote (a formatter) and left unstaged.
    let changed: [String]
    /// The project's folder on the Mac, which the paths it printed start with; empty
    /// from a Mac that doesn't say.
    let root: String
    /// The lines the folded output shows (the desktop's `outputPreview`).
    private(set) var preview: [CommitHookPreview.Line]
    let lineCount: Int

    init?(_ o: [String: Any]?) {
        guard let o, let hook = o["hook"] as? String, !hook.isEmpty else { return nil }
        self.hook = hook
        summary = (o["summary"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        output = o["output"] as? String ?? ""
        changed = o["changed"] as? [String] ?? []
        root = o["root"] as? String ?? ""
        lineCount = output.isEmpty ? 0 : output.components(separatedBy: "\n").count
        preview = CommitHookPreview.lines(output, root: root, files: [])
    }

    /// Reads the output against the commit's files, by which its preview names them.
    func about(_ files: [String]) -> CommitHookFailure {
        var failure = self
        failure.preview = CommitHookPreview.lines(output, root: root, files: files)
        return failure
    }

    var headline: String { "The \(hook) hook stopped this commit" }

    /// The Try Again button: after a formatter hook, the files it fixed go in too.
    var retryLabel: String {
        switch changed.count {
        case 0: "Try Again"
        case 1: "Add the File It Changed and Commit"
        default: "Add the \(changed.count) Files It Changed and Commit"
        }
    }

    /// "It rewrote prettier.ts and left the change out of the commit."
    var changedText: String? {
        guard !changed.isEmpty else { return nil }
        let files = changed.count == 1 ? changed[0] : "\(changed.count) files"
        return "It rewrote \(files) and left \(changed.count == 1 ? "the change" : "the changes") out of the commit."
    }

    private static let promptFiles = 30
    private static let promptLines = 120

    /// What an agent asked to fix the hook's findings is told: the commit it
    /// stopped, what it printed, and to commit again with the hook running (the
    /// desktop's `commitHookPrompt`).
    func prompt(_ commit: PendingCommit) -> String {
        let partial = commit.picks.filter(\.leavesSome).map(\.path)
        let subject = commit.message.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: "\n", omittingEmptySubsequences: false).first.map(String.init) ?? ""
        let found = summary.map { " It found: \($0)." } ?? ""
        let printed = output.split(separator: "\n", omittingEmptySubsequences: false)
            .suffix(Self.promptLines).joined(separator: "\n")
        var lines = [
            "I tried to commit with the message \"\(subject)\", and the \(hook) hook stopped it.\(found) What it printed:",
            "",
            "```",
            printed,
            "```",
            "",
            partial.isEmpty
                ? "Fix what it found, then commit the same files again with the same message. Let the hook run: don't skip it with --no-verify."
                : "Fix what it found and leave the changes uncommitted, so I can commit again.",
        ]
        if !commit.paths.isEmpty { lines += ["", "Files in the commit:"] + Self.fileList(commit.paths) }
        if !partial.isEmpty {
            lines += ["", "Only some of the changes in these were in the commit; the rest are for later:"] + Self.fileList(partial)
        }
        return lines.joined(separator: "\n")
    }

    private static func fileList(_ files: [String]) -> [String] {
        var shown = files.prefix(promptFiles).map { "- \($0)" }
        if files.count > promptFiles { shown.append("- and \(files.count - promptFiles) more") }
        return shown
    }
}
