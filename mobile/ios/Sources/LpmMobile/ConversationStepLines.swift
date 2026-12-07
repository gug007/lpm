import SwiftUI

/// A line of a run of steps in the compact chat: a step, and the thought that came
/// with it, shown at the line's end rather than on a line of its own. The desktop's
/// conversation/stepLines.ts.
struct StepLine: Identifiable, Equatable {
    let step: ConversationStep
    var thought: ConversationItem?

    var id: String { step.id }
}

/// A thought joins the step it led to, or the one before it when it's last in the
/// run; one with no step to join, or one after another, keeps its line, and so does
/// one with words, for its first sentence to show beside its time.
func stepLines(_ steps: [ConversationStep]) -> [StepLine] {
    var lines: [StepLine] = []
    var i = 0
    while i < steps.count {
        let step = steps[i]
        if case .tool(let thought) = step, step.isThought, thoughtGist(thought.tool?.thinking ?? "") == nil {
            let next = i + 1 < steps.count ? steps[i + 1] : nil
            if let next, !next.isThought {
                lines.append(StepLine(step: next, thought: thought))
                i += 2
                continue
            }
            if next == nil, let before = lines.last, before.thought == nil, !before.step.isThought {
                lines[lines.count - 1].thought = thought
                i += 1
                continue
            }
        }
        lines.append(StepLine(step: step))
        i += 1
    }
    return lines
}

/// How long a thought took, from its "Thought for 24s"; none when it was too short to say.
func thoughtTime(_ verb: String) -> String? {
    let lead = "Thought for "
    guard verb.hasPrefix(lead), verb.count > lead.count else { return nil }
    return String(verb.dropFirst(lead.count))
}

/// Rows of the conversation's list are this far apart.
let conversationRowGap: CGFloat = 14

/// Steps right under the words that said they'd take them, which the compact chat keeps close.
func hugsWords(_ above: ConversationRow?, _ row: ConversationRow) -> Bool {
    guard case .steps = row, let above else { return false }
    switch above {
    case .item(let item):
        if case .text = item.kind { return true }
        return false
    case .reply:
        return true
    default:
        return false
    }
}

/// A prompt that starts a new turn, under the last one's end rather than a day or gap line.
func opensNextTurn(_ above: ConversationRow?, _ row: ConversationRow) -> Bool {
    guard case .item(let item) = row, case .prompt = item.kind, let above else { return false }
    switch above {
    case .day, .gap: return false
    default: return true
    }
}

/// The room above a row in the conversation's list.
func spaceAbove(_ above: ConversationRow?, _ row: ConversationRow, compact: Bool) -> CGFloat {
    if opensNextTurn(above, row) { return 28 }
    return compact && hugsWords(above, row) ? 2 : conversationRowGap
}

extension View {
    /// Puts a row of the conversation's list `space` under the one above it, in a
    /// stack that sets them `conversationRowGap` apart.
    func spaced(_ space: CGFloat) -> some View {
        padding(.top, space - conversationRowGap)
    }
}

private extension ConversationStep {
    var isThought: Bool {
        if case .tool(let item) = self { return item.tool?.isThought == true }
        return false
    }
}
