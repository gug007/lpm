import SwiftUI

/// How full an agent's context window is after its newest reply (PROTOCOL.md,
/// ConversationUsage): `used` tokens of a `window`, the whole percent `left`, and
/// what the session has cost where Claude Code's status line says.
struct ConversationUsage: Equatable {
    let used: Int
    let window: Int
    let left: Int
    /// US dollars.
    let cost: Double?

    /// Under this much left the meter turns amber: the agent compacts soon.
    static let low = 20

    var isLow: Bool { left < Self.low }
    /// How much of the window is used, 0…1.
    var usedFraction: Double { Double(min(100, max(0, 100 - left))) / 100 }
    /// "61k of 200k tokens".
    var tokens: String { "\(tokenCount(used)) of \(tokenCount(window)) tokens" }

    init(used: Int, window: Int, left: Int, cost: Double? = nil) {
        self.used = used
        self.window = window
        self.left = left
        self.cost = cost
    }

    init?(_ o: [String: Any]) {
        guard let used = (o["used"] as? NSNumber)?.intValue, let window = (o["window"] as? NSNumber)?.intValue,
              let left = (o["left"] as? NSNumber)?.intValue else { return nil }
        self.init(used: used, window: window, left: left, cost: (o["cost"] as? NSNumber)?.doubleValue)
    }

    private static let amber = ActionTint("amber")

    /// `normal`, or amber once little is left: its accent for a ring or bar, its
    /// `text` shade for words.
    func tint(_ normal: Color, text: Bool = false) -> Color {
        guard isLow else { return normal }
        return (text ? Self.amber?.text : Self.amber?.accent) ?? .orange
    }
}

/// The model and level that answered a prompt, and the tokens its replies used,
/// added up as the turn goes (PROTOCOL.md, TurnStats).
struct ConversationTurnStats: Equatable {
    /// As the transcript names it: "claude-fable-5-2", "gpt-6.1-sol".
    let model: String
    let effort: String
    let tokens: UsageTokens?
    /// A Claude turn on fast mode.
    let fast: Bool

    init(_ o: [String: Any]) {
        model = o["model"] as? String ?? ""
        effort = o["effort"] as? String ?? ""
        tokens = (o["tokens"] as? [String: Any]).map(UsageTokens.init)
        fast = o["fast"] as? Bool ?? false
    }
}

/// A conversation's context meter: how full its agent's window is, and which agent
/// it is, for the card that says the rest.
struct ConversationMeter: Equatable {
    let usage: ConversationUsage
    /// "claude" or "codex": OpenCode says no window.
    let provider: String
    /// The Codex account the conversation's tab runs as, when the Mac says.
    var codexAccount: String?

    /// The agent as the card names it.
    var agent: String { providerMeta(provider).short }

    /// How much of the plan's week the agent's account has used: a Codex tab's own
    /// account, else the freshest reading of `snapshot` for the agent.
    func weeklyUsed(_ snapshot: LimitsSnapshot?) -> Double? {
        let reading = snapshot.flatMap { snapshot in
            if provider == "codex", let codexAccount {
                return snapshot.entries[limitsKey(provider, account: codexAccount)]
            }
            return latestEntry(snapshot.entries.values, provider: provider)
        }
        guard let used = reading?.weekly?.usedPercent, used.isFinite else { return nil }
        return used
    }
}

/// "18k tokens".
func tokensLabel(_ n: Int) -> String { "\(tokenCount(n)) tokens" }

/// "950", "1.8k", "61k", "1.2M".
func tokenCount(_ n: Int) -> String {
    if n < 1000 { return "\(n)" }
    if n < 1_000_000 { return String(format: n < 10_000 ? "%.1fk" : "%.0fk", Double(n) / 1000) }
    return String(format: "%.1fM", Double(n) / 1_000_000)
}

/// A turn's or a session's cost: "$0.42", or "<$0.01" for less than a cent.
func formatCost(_ usd: Double) -> String {
    usd < 0.005 ? "<$0.01" : String(format: "$%.2f", usd)
}
