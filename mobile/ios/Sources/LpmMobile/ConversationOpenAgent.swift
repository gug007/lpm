import SwiftUI

/// Shows the own chat of the subagent a call sent off, by the call's id, over the
/// tab's. The same for as long as the tab is, so the cards reading it aren't drawn again.
struct OpenConversationAgent: Equatable {
    let terminal: String
    let open: (String) -> Void

    func callAsFunction(_ id: String) { open(id) }

    static func == (a: Self, b: Self) -> Bool { a.terminal == b.terminal }
}

extension EnvironmentValues {
    /// Nil where the Mac can't read an agent's own chat.
    @Entry var openConversationAgent: OpenConversationAgent? = nil
    /// The agents on the list over the composer, by call: their cards in the chat would
    /// only repeat it, so they fold to their headings.
    @Entry var listedConversationAgents: Set<String> = []
}
