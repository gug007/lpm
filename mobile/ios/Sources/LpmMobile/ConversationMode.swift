import Foundation

/// A permission mode an agent can be in or start in: "Plan First". `value` is empty for
/// the agent's own default.
struct AgentModeOption: Identifiable, Equatable {
    let value: String
    let label: String

    var id: String { value }

    init(_ o: [String: Any]) {
        value = o["value"] as? String ?? ""
        label = o["label"] as? String ?? value
    }
}

/// The permission mode Claude Code is in, which the Mac reads off its screen
/// (agent_screen_mode.rs) and says with each frame while it can tell.
struct ConversationMode: Equatable {
    let now: AgentModeOption
    /// The ones to switch to, none where the Mac only shows it.
    let choices: [AgentModeOption]

    init?(_ o: [String: Any]?) {
        guard let o, let value = o["value"] as? String, !value.isEmpty else { return nil }
        now = AgentModeOption(o)
        choices = (o["choices"] as? [[String: Any]] ?? []).map(AgentModeOption.init)
    }
}

extension AgentModeOption {
    var symbol: String {
        switch value {
        case "plan": return "checklist"
        case "acceptEdits": return "pencil"
        case "default": return "hand.raised"
        case "auto": return "wand.and.stars"
        default: return "exclamationmark.shield"
        }
    }
}
