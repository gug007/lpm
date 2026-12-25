import Foundation

/// A cron line as the scheduler reads it (jobcron.rs): lists, ranges, steps, month
/// and weekday names, the @daily-style shorthands, and the rule that a day matches
/// either restricted day field.
struct AutomationCron {
    let minutes: Set<Int>
    let hours: Set<Int>
    private let dates: Set<Int>
    private let months: Set<Int>
    private let weekdays: Set<Int>
    private let eitherDay: Bool

    private static let shorthands = [
        "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0",
        "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
    ]
    private static let monthNames = ["jan", "feb", "mar", "apr", "may", "jun",
                                     "jul", "aug", "sep", "oct", "nov", "dec"]
    private static let dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]

    init?(_ line: String) {
        let source = line.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
        let fields = (Self.shorthands[source] ?? source).split(separator: " ").map(String.init)
        guard fields.count == 5,
              let minutes = Self.values(fields[0], 0...59),
              let hours = Self.values(fields[1], 0...23),
              let dates = Self.values(fields[2], 1...31),
              let months = Self.values(fields[3], 1...12, names: Self.monthNames),
              let weekdays = Self.values(fields[4], 0...7, names: Self.dayNames) else { return nil }
        self.minutes = minutes
        self.hours = hours
        self.dates = dates
        self.months = months
        self.weekdays = Set(weekdays.map { $0 % 7 })
        eitherDay = !fields[2].hasPrefix("*") && !fields[4].hasPrefix("*")
    }

    /// `weekday` counts from Monday, like the rest of a schedule's days.
    func matches(month: Int, date: Int, weekday: Int) -> Bool {
        guard months.contains(month) else { return false }
        let (onDate, onWeekday) = (dates.contains(date), weekdays.contains((weekday + 1) % 7))
        return eitherDay ? onDate || onWeekday : onDate && onWeekday
    }

    private static func values(_ text: String, _ range: ClosedRange<Int>, names: [String] = []) -> Set<Int>? {
        func value(_ word: some StringProtocol) -> Int? {
            let n = Int(word) ?? names.firstIndex(of: String(word)).map { $0 + range.lowerBound }
            return n.flatMap { range.contains($0) ? $0 : nil }
        }
        var found: Set<Int> = []
        for item in text.split(separator: ",", omittingEmptySubsequences: false) {
            let parts = item.split(separator: "/", maxSplits: 1, omittingEmptySubsequences: false)
            let step = parts.count == 2 ? Int(parts[1]) : 1
            guard let step, step > 0 else { return nil }
            let ends = parts[0].split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
            let low: Int?, high: Int?
            if parts[0] == "*" {
                (low, high) = (range.lowerBound, range.upperBound)
            } else if ends.count == 2 {
                (low, high) = (value(ends[0]), value(ends[1]))
            } else {
                low = value(parts[0])
                high = parts.count == 2 ? range.upperBound : low
            }
            guard let low, let high, low <= high else { return nil }
            found.formUnion(stride(from: low, through: high, by: step))
        }
        return found
    }
}
