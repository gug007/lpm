import Foundation

/// A plan the agent put up for approval: where it stands, whether it's long enough
/// to show its start first, and what it comes to in a line. The desktop's src/conversation/proposal.ts.
enum ConversationProposal {
    enum State: Equatable {
        case waiting, approved, declined

        var label: String {
            switch self {
            case .waiting: return "Waiting for your approval"
            case .approved: return "Approved"
            case .declined: return "Not approved"
            }
        }
    }

    /// Plans longer than this many lines show their start, and open whole on asking.
    static let heldLines = 6

    /// Waiting on the reader while the agent's turn is still on, approved once the
    /// agent went ahead with it, and otherwise turned down or left behind.
    static func state(_ tool: ConversationTool, live: Bool) -> State {
        if tool.state == .done { return .approved }
        return tool.state == .running && live ? .waiting : .declined
    }

    static func held(_ plan: String) -> Bool {
        plan.split(separator: "\n", omittingEmptySubsequences: false).count > heldLines
    }

    /// A plan in a line, once it's been answered: what it's called, and how many steps
    /// it lists when its steps are one numbered list.
    static func gist(_ plan: String) -> (title: String, steps: Int) {
        var title = ""
        var steps = 0
        var counted = true
        var fenced = false
        for line in plan.split(separator: "\n").map(String.init) {
            if match(line, #"^\s*(```|~~~)"#) != nil {
                fenced.toggle()
                continue
            }
            if fenced { continue }
            if title.isEmpty { title = name(line) }
            guard let number = match(line, #"^\d+(?=[.)]\s+\S)"#) else { continue }
            steps += 1
            if Int(line[number]) != steps { counted = false }
        }
        return (title, counted && steps > 1 ? steps : 0)
    }

    private static let plan = "^((proposed|implementation) )?plan"

    /// The words of a line that can name the plan: not one that only says it is one.
    private static func name(_ line: String) -> String {
        let marker = match(line, #"^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)"#)
        let words = MarkdownText.plainText(String(line[(marker?.upperBound ?? line.startIndex)...]))
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard words.contains(where: { $0.isLetter || $0.isNumber }), match(words, plan + ":?$") == nil else { return "" }
        let lead = match(words, plan + #"\s*[:–—-]\s*"#)
        return String(words[(lead?.upperBound ?? words.startIndex)...])
    }

    private static func match(_ text: String, _ pattern: String) -> Range<String.Index>? {
        text.range(of: pattern, options: [.regularExpression, .caseInsensitive])
    }
}
