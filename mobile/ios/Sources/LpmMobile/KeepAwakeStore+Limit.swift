import Foundation

/// Keep awake started from a limit bar for what continues at the reset, and put back as it
/// was when that is canceled.
extension KeepAwakeStore {
    /// How far the end can move and still be the one the bar set.
    private static let moved: TimeInterval = 2 * 60

    /// Keeps the Mac awake until `id` goes out at `at`.
    func hold(_ id: String, until at: Date, now: Date = .now) {
        guard let state else { return }
        let minutes = LimitAwake.minutes(until: at, now: now)
        held[id] = .init(mode: state.mode, endsAt: endsAt, agentsAfter: state.agentsAfter,
                         until: now.addingTimeInterval(Double(minutes) * 60))
        set(.timed, minutes: minutes)
    }

    /// `id` won't go out: back to what it was, unless it was changed since or something
    /// else, `waiting` for these unix millis, still needs it.
    func release(_ id: String, waiting: [Double], now: Date = .now) {
        guard let before = held.removeValue(forKey: id) else { return }
        let needed = waiting.contains { ms in
            let at = Date(timeIntervalSince1970: ms / 1000)
            return at > now && at <= before.until
        }
        guard !needed, state?.mode == .timed, let endsAt,
              abs(endsAt.timeIntervalSince(before.until)) <= Self.moved else { return }
        guard before.mode == .timed else { return set(before.mode) }
        let left = Int(((before.endsAt ?? now).timeIntervalSince(now) / 60).rounded(.up))
        if left > 0 { set(.timed, minutes: left) } else { set(before.agentsAfter ? .agents : .off) }
    }
}
