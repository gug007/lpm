import Foundation

/// What the Stats screen's bars show: each agent's tokens by day, or by hour for today.
struct UsageActivityChart {
    /// One day's or hour's bar.
    struct Bar: Identifiable {
        let usage: UsageDaily
        let date: Date
        let hourly: Bool

        var id: String { usage.date }
        /// "Wed, Dec 23", or the hour today's bars go by.
        var label: String {
            date.formatted(hourly ? .dateTime.hour() : .dateTime.weekday(.abbreviated).month(.abbreviated).day())
        }
        /// "17M · ≈ $25"; the tokens alone when no price is known.
        var total: String {
            let cost = estimateDailyCost(usage.models)
            let tokens = formatTokenCount(usage.totalTokens)
            return cost > 0 ? "\(tokens) · ≈ \(formatUsd(cost))" : tokens
        }
    }

    struct Point: Identifiable {
        let id: String
        let bar: String
        let date: Date
        let provider: String
        let tokens: Int
    }

    let bars: [Bar]
    let points: [Point]
    let hourly: Bool
    /// The whole day for today, so the hours still to come stay empty; else the days shown.
    let domain: ClosedRange<Date>

    /// Nil without a day to show. The longest period keeps its latest four weeks.
    init?(_ stats: AgentStats, days: Int, now: Date = Date(), calendar: Calendar = .current) {
        let midnight = calendar.startOfDay(for: now)
        let hours = days == 1 && stats.days == 1 ? stats.hours ?? [] : []
        let byHour = !hours.isEmpty
        if byHour {
            // Computers in other time zones each count by their own clock.
            bars = hours.compactMap { hour in
                Int(hour.date.suffix(2)).flatMap {
                    calendar.date(bySettingHour: $0, minute: 0, second: 0, of: midnight)
                }.map { Bar(usage: hour, date: $0, hourly: true) }
            }
        } else {
            let shown = days == 0 ? Array(stats.daily.suffix(28)) : stats.daily
            bars = shown.compactMap { day in
                parseUsageDate(day.date).map { Bar(usage: day, date: $0, hourly: false) }
            }
        }
        guard let first = bars.first?.date, let last = bars.last?.date else { return nil }
        hourly = byHour
        let start = byHour ? midnight : calendar.startOfDay(for: first)
        let end = byHour ? midnight : calendar.startOfDay(for: last)
        domain = start...(calendar.date(byAdding: .day, value: 1, to: end) ?? last)
        points = bars.flatMap { bar in
            [("claude", bar.usage.claudeTokens), ("codex", bar.usage.codexTokens)].map { provider, tokens in
                Point(id: "\(bar.id)-\(provider)", bar: bar.id, date: bar.date,
                      provider: providerMeta(provider).short, tokens: tokens)
            }
        }
    }

    /// The bar of the day or hour `date` falls in, if it has one.
    func bar(at date: Date, calendar: Calendar = .current) -> Bar? {
        bars.first { calendar.isDate($0.date, equalTo: date, toGranularity: hourly ? .hour : .day) }
    }

    var strideDays: Int {
        switch bars.count {
        case ..<8: return 1
        case ..<15: return 2
        default: return 7
        }
    }
}
