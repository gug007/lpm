import SwiftUI

/// A plan's limit an agent's turn stopped at, which its row shows in place of a
/// problem. Mirrors the desktop's agentLimit.ts.
struct AgentLimit: Equatable {
    /// Whose limit it is and which: "Main login hit its weekly limit".
    let headline: String
    /// Unix seconds; 0 when nothing says when it resets.
    let resetsAt: Int

    static let label = "Limit"
    static let tint = ActionTint("amber")?.text ?? .orange

    init(headline: String, resetsAt: Int) {
        self.headline = headline
        self.resetsAt = resetsAt
    }

    /// Nil for an account put on hold, which isn't a limit.
    init?(_ stop: LimitStop?) {
        guard let stop, stop.kind != "hold" else { return nil }
        self.init(headline: stop.headline, resetsAt: stop.resetsAt)
    }

    /// `now` is unix millis.
    func isOver(now: Double) -> Bool { resetsAt > 0 && Double(resetsAt) * 1000 <= now }

    /// "Limit · 2h 40m": how long until it resets, then that the agent can go on.
    func words(now: Double) -> String {
        if isOver(now: now) { return "Can go on" }
        let left = resetShort(resetsAt, now: now)
        return left.isEmpty ? Self.label : "\(Self.label) · \(left)"
    }
}

/// In place of a stopped agent's mark and clock when its plan ran out.
struct AgentLimitChip: View {
    let limit: AgentLimit

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            let now = context.date.timeIntervalSince1970 * 1000
            AgentRowChip(symbol: "hourglass", text: limit.words(now: now),
                         tint: limit.isOver(now: now) ? .green : AgentLimit.tint)
        }
    }
}
