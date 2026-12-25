/// Which longer period has usage when the one on the Stats screen has none, found by
/// asking the Mac for one period after another (the desktop's `periodWithUsage`).
/// Each step returns the period to ask for next, if any.
struct EarlierUsage: Equatable {
    enum Answer: Equatable {
        /// Not known yet, or the Mac couldn't say.
        case unknown
        /// The whole history is empty.
        case never
        /// The shortest longer period with usage: its days, 0 = all time.
        case period(Int)
    }

    static let periods = [1, 7, 30, 0]

    private(set) var answer = Answer.unknown
    private var days: Int?
    private var machine: String?
    private var asked: Int?

    /// The screen's own numbers arrived. An empty period asks again each time, the last
    /// answer standing until the next.
    mutating func shown(_ stats: AgentStats) -> Int? {
        guard stats.totals.totalTokens == 0 else {
            self = EarlierUsage()
            return nil
        }
        if stats.days != days || stats.machine != machine { answer = .unknown }
        days = stats.days
        machine = stats.machine
        return ask(after: stats.days)
    }

    /// Another period's numbers arrived.
    mutating func received(_ stats: AgentStats) -> Int? {
        guard stats.days == asked, stats.machine == machine else { return nil }
        if stats.totals.totalTokens > 0 {
            asked = nil
            answer = .period(stats.days)
            return nil
        }
        return ask(after: stats.days)
    }

    /// The Mac couldn't answer, or nobody is looking any more.
    mutating func stop() { asked = nil }

    private mutating func ask(after days: Int) -> Int? {
        asked = Self.periods.drop { $0 != days }.dropFirst().first
        if asked == nil { answer = .never }
        return asked
    }
}
