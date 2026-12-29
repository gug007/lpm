import Foundation

/// What the Stats screen's bars show: each agent's tokens by day, or by hour for today.
struct UsageActivityChart {
    struct Point: Identifiable {
        let id: String
        let date: Date
        let provider: String
        let tokens: Int
    }

    let points: [Point]
    let hourly: Bool
    /// The whole day for today, so the hours still to come stay empty; else the days shown.
    let domain: ClosedRange<Date>
    private let count: Int

    /// Nil without a day to show. The longest period keeps its latest four weeks.
    init?(_ stats: AgentStats, days: Int, now: Date = Date(), calendar: Calendar = .current) {
        let midnight = calendar.startOfDay(for: now)
        let hours = days == 1 && stats.days == 1 ? stats.hours ?? [] : []
        let rows: [(usage: UsageDaily, date: Date)]
        if hours.isEmpty {
            let shown = days == 0 ? Array(stats.daily.suffix(28)) : stats.daily
            rows = shown.compactMap { day in parseUsageDate(day.date).map { (day, $0) } }
        } else {
            // Computers in other time zones each count by their own clock.
            rows = hours.compactMap { hour in
                Int(hour.date.suffix(2)).flatMap {
                    calendar.date(bySettingHour: $0, minute: 0, second: 0, of: midnight)
                }.map { (hour, $0) }
            }
        }
        guard let first = rows.first?.date, let last = rows.last?.date else { return nil }
        hourly = !hours.isEmpty
        count = rows.count
        let start = hourly ? midnight : calendar.startOfDay(for: first)
        let end = hourly ? midnight : calendar.startOfDay(for: last)
        domain = start...(calendar.date(byAdding: .day, value: 1, to: end) ?? last)
        points = rows.flatMap { usage, date in
            [("claude", usage.claudeTokens), ("codex", usage.codexTokens)].map { provider, tokens in
                Point(id: "\(usage.date)-\(provider)", date: date, provider: providerMeta(provider).short, tokens: tokens)
            }
        }
    }

    var strideDays: Int {
        switch count {
        case ..<8: return 1
        case ..<15: return 2
        default: return 7
        }
    }
}
