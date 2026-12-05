import Foundation

/// What an agent asking for approval wants to do, as the step it waits on says
/// it: the desktop's conversation/ask.ts.
enum ConversationAsk {
    private static let wants = [
        "Editing": "edit",
        "Writing": "write",
        "Reading": "read",
        "Fetching": "fetch",
        "Searching": "search for",
        "Searching the web": "search the web for",
        "Using skill": "use",
    ]

    private static let questionVerb = "Asking"

    /// The live turn's newest call still running: the step the question is about.
    static func waitingStep(_ items: [ConversationItem]) -> ConversationItem? {
        for item in items.reversed() {
            if item.startsTurn { return nil }
            if item.tool?.state == .running { return item }
        }
        return nil
    }

    /// The step the question card shows whole: the waiting step, unless it's the
    /// agent's own question, which the card already reads off the screen.
    static func askedStep(_ items: [ConversationItem]) -> ConversationItem? {
        guard let step = waitingStep(items), step.tool?.verb != questionVerb else { return nil }
        return step
    }

    /// "Claude wants to edit deploy.yml", or nil when the step doesn't say what it
    /// wants approved.
    static func title(agent: String, tool: ConversationTool?) -> String? {
        guard let tool else { return nil }
        if tool.what == "run" { return "\(agent) wants to run a command" }
        guard let want = wants[tool.verb], !tool.subject.isEmpty else { return nil }
        return "\(agent) wants to \(want) \(tool.subject)"
    }

    /// An answer as the card words it: the "(Recommended)" an agent tags its pick
    /// with becomes a badge, and the CLI's "Type something." reads as the choice it is.
    static func optionText(_ option: AgentDialogOption) -> (label: String, recommended: Bool) {
        let label = option.label
        if option.typed, label.range(of: #"^type something\.?$"#, options: [.regularExpression, .caseInsensitive]) != nil {
            return ("Something else", false)
        }
        guard let tag = label.range(of: #"\s*\(recommended\)\s*$"#, options: [.regularExpression, .caseInsensitive]),
              tag.lowerBound > label.startIndex else { return (label, false) }
        return (String(label[..<tag.lowerBound]), true)
    }

    /// The lines a proposed diff adds and removes.
    static func counts(_ parts: [ConversationPart]) -> (added: Int, removed: Int)? {
        guard let diff = parts.first(where: { $0.style == .diff }) else { return nil }
        let lines = diff.text.split(separator: "\n", omittingEmptySubsequences: false)
        return (lines.filter { $0.hasPrefix("+") }.count, lines.filter { $0.hasPrefix("-") }.count)
    }
}
