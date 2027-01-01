import SwiftUI

/// A turn that stopped beside background shells: the agent sits idle until one of
/// them ends and wakes it, though its status still says running. Mirrors the
/// desktop's agentPause.ts.
struct AgentPause: Equatable {
    /// Millis: when the turn stopped.
    var since: Int
    /// What each shell is doing, in the agent's words.
    var shells: [String]

    static let label = "Paused"
    /// The status the Mac's notice about a long pause carries.
    static let status = "Paused"
    /// The desktop's violet: working's color, held still.
    static let tint = Color(light: "#6D28D9", dark: "#A78BFA")

    /// "1 shell", "2 shells" — the words Claude's own screen uses.
    var shellsLabel: String { shells.count == 1 ? "1 shell" : "\(shells.count) shells" }

    /// "and 2 more": the shells beside the one a chat names.
    var shellsMore: String? { shells.count > 1 ? "and \(shells.count - 1) more" : nil }

    /// That nobody has to start it again.
    var wakesLabel: String { "Goes on by itself when \(shells.count == 1 ? "it" : "one") ends" }
}

extension StatusEntry {
    var pause: AgentPause? {
        guard value == "Running", pausedAt > 0, !shells.isEmpty else { return nil }
        return AgentPause(since: pausedAt, shells: shells)
    }
}

extension ProjectAgentRow {
    /// The state's word, which a paused turn or a plan's limit replaces.
    var stateLabel: String { pause != nil ? AgentPause.label : limit != nil ? AgentLimit.label : state.label }
}

extension View {
    /// `agentTone` for a row: held still in violet while its turn is paused, and
    /// amber where only its plan ran out.
    @ViewBuilder
    func agentTone(_ agent: ProjectAgentRow?) -> some View {
        if let agent, agent.pause != nil, !agent.seen {
            foregroundStyle(AgentPause.tint)
        } else if let agent, agent.limit != nil, !agent.seen {
            foregroundStyle(AgentLimit.tint)
        } else {
            agentTone(agent?.state, seen: agent?.seen ?? false)
        }
    }
}

/// "1 shell" — what a paused agent waits on, in place of its row's mark.
struct AgentShellChip: View {
    let pause: AgentPause

    var body: some View {
        AgentRowChip(symbol: "pause.fill", text: pause.shellsLabel, tint: AgentPause.tint)
    }
}
