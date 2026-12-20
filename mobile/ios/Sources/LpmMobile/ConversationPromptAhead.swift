import Foundation

/// The phone can have a new prompt a moment before the agent's status tells of the
/// turn it starts. Until that status changes, the prompt is taken as waiting on its
/// answer rather than left as the turn before it ended. Not the prompt the
/// conversation opened on, which may never have been answered, nor a slash command:
/// Claude runs some itself (/effort, /model) and starts no turn, so no status ever
/// moves for them.
final class ConversationPromptAhead {
    /// The newest entry once the list first came in: "" when it came in empty.
    private var openedOn: String?
    private var heard: (prompt: String, told: String?)?

    func read(_ items: [ConversationItem], loaded: Bool, agent: ProjectAgentRow?) -> Bool {
        guard loaded else { return false }
        guard let openedOn else {
            openedOn = items.last?.id ?? ""
            return false
        }
        guard let last = items.last, let text = last.prompt, last.id != openedOn,
              PromptPieces.leadingCommand(text) == nil else { return false }
        let told = agent.map { "\($0.state):\($0.since ?? -1):\($0.until ?? -1)" }
        if heard?.prompt != last.id { heard = (last.id, told) }
        guard let agent, agent.state != .working else { return false }
        return heard?.told == told
    }
}
