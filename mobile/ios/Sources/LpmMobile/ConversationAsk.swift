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

    /// The calls a question may be about: the live turn's still running, oldest
    /// first, but a sub-agent's, whose questions are about calls of its own.
    static func askedSteps(_ items: [ConversationItem]) -> [ConversationItem] {
        items.reversed().prefix { !$0.startsTurn }
            .filter { $0.tool?.state == .running && $0.tool?.agent == nil }
            .reversed()
    }

    /// The live turn's entries without the question the agent waits on, which its card
    /// and the working line before it say: the step comes back with the answer.
    static func withoutQuestion(_ items: [ConversationItem]) -> [ConversationItem] {
        let asking = Set(askedSteps(items).filter { $0.tool?.verb == questionVerb }.map(\.id))
        return asking.isEmpty ? items : items.filter { !asking.contains($0.id) }
    }

    /// The step the question card shows whole: the call `dialog` names — of several
    /// at once, the first it asks about — or the only one running. Not the agent's
    /// own question, which the card already reads off the screen, nor for a notice,
    /// which asks about none.
    static func stepAsked(_ steps: [ConversationItem], _ dialog: AgentDialog) -> ConversationItem? {
        guard !dialog.notice else { return nil }
        let said = squeeze(([dialog.question] + dialog.details + dialog.more).joined())
        let asking = steps.filter { $0.tool?.verb != questionVerb }
        let named = asking.first { step in
            guard let tool = step.tool else { return false }
            return [tool.command, tool.subject, (tool.path as NSString).lastPathComponent].contains { name in
                let key = String(squeeze(name).prefix(namedChars))
                return key.count > 2 && said.contains(key)
            }
        }
        return named ?? (steps.count == 1 ? asking.first : nil)
    }

    /// How much of a long command the screen is sure to show.
    private static let namedChars = 60

    private static func squeeze(_ text: String) -> String { text.filter { !$0.isWhitespace } }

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
