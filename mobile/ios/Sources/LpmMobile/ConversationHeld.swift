import Foundation

/// What holds Claude Code up, which only its screen says: a request it keeps trying
/// again, a plan's limit it waits out to go on by itself, or its conversation it sums up
/// to free up context. Read by the Mac (agent_screen_held.rs) and said with each frame while it lasts.
enum ConversationHeld: Equatable {
    /// A request failed, and goes out again at `next`.
    case retry(reason: String, next: Date, attempt: Int, of: Int)
    /// The turn goes on by itself `when` the limit resets: "at 4am", "shortly".
    case limit(when: String)
    /// The conversation is being summed up.
    case compact

    init?(_ o: [String: Any]?, now: Date = .now) {
        switch o?["kind"] as? String {
        case "retry":
            self = .retry(reason: o?["reason"] as? String ?? "",
                          next: now.addingTimeInterval(TimeInterval(o?["secs"] as? Int ?? 0)),
                          attempt: o?["attempt"] as? Int ?? 0, of: o?["of"] as? Int ?? 0)
        case "limit":
            guard let when = o?["when"] as? String, !when.isEmpty else { return nil }
            self = .limit(when: when)
        case "compact": self = .compact
        default: return nil
        }
    }

    /// "in 9s", or "now" once the time is up.
    static func countdown(to next: Date, now: Date) -> String {
        let secs = Int(next.timeIntervalSince(now).rounded())
        return secs > 0 ? "in \(formatDuration(secs))" : "now"
    }
}
