import Foundation

/// One run a schedule puts on the calendar, in unix seconds; `untilAt` closes the
/// window its time is drawn from.
struct AutomationSlot: Equatable {
    let at: Int
    var untilAt: Int? = nil
}

/// The clock times a schedule names, and the runs they come to by a given zone's
/// clock (the desktop's jobsOccurrences.ts).
struct AutomationTimes {
    enum Mode { case calendar, cron, interval, none }

    var mode = Mode.calendar
    var atMinutes = 0
    var alsoAtMinutes: [Int] = []
    var untilMinutes: Int?
    var days: [String] = []
    private var randomDays = false
    var fromMinutes: Int?
    var everySecs = 0
    var cron: AutomationCron?
    private var dates = DateRule()

    private struct DateRule {
        var monthDays: [Int] = []
        var lastDay = false
        var shortMonthsLast = false
        var nth = ""
        var nthOf = ""
        var onDates: [String] = []
        var isSet: Bool { !monthDays.isEmpty || lastDay || !nth.isEmpty || !onDates.isEmpty }
    }

    /// How far ahead runs are looked for, and how many of them.
    private static let lookaheadDays = 400
    private static let maxSlots = 400
    private static let weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    private static let nthWords = ["first", "second", "third", "fourth", "last"]
    private static let utc: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        return calendar
    }()

    init(atMinutes: Int, untilMinutes: Int?, days: [String]) {
        self.atMinutes = atMinutes
        self.untilMinutes = untilMinutes
        self.days = days
    }

    init(_ job: AutomationJob) {
        switch job.scheduleMode {
        case "calendar": mode = .calendar
        case "cron": mode = .cron
        case "interval": mode = job.fromMinutes != nil || !job.days.isEmpty ? .interval : .none
        default: mode = .none
        }
        atMinutes = job.atMinutes
        alsoAtMinutes = job.alsoAtMinutes
        untilMinutes = job.untilMinutes
        days = job.days
        randomDays = job.pickDays > 0
        fromMinutes = job.fromMinutes
        everySecs = job.everySecs
        cron = AutomationCron(job.cron)
        dates = DateRule(monthDays: job.monthDays, lastDay: job.lastDay, shortMonthsLast: job.shortMonths == "last",
                         nth: job.nth, nthOf: job.nthOf, onDates: job.onDates)
    }

    /// Whether the schedule reads the clock at all: a plain gap between runs is the
    /// same length everywhere.
    var readsClock: Bool { mode != .none }

    /// Whether the times alone don't say when it runs next: random days are drawn where
    /// it runs, and a gap is counted from its last run there.
    var needsRunner: Bool { randomDays || mode == .interval }

    /// The first run still ahead by the zone's clock, or whose window is still open,
    /// that `fits`.
    func firstSlot(after now: Int, in zone: TimeZone, where fits: (AutomationSlot) -> Bool = { _ in true }) -> AutomationSlot? {
        guard readsClock else { return nil }
        let today = zone.dayNumber(at: now)
        var seen = 0
        for day in today...(today + Self.lookaheadDays) {
            for slot in slots(on: day, in: zone) where slot.at > now || (slot.untilAt ?? 0) > now {
                if fits(slot) { return slot }
                seen += 1
                if seen >= Self.maxSlots { return nil }
            }
        }
        return nil
    }

    private func slots(on day: Int, in zone: TimeZone) -> [AutomationSlot] {
        // 1 January 1970 was a Thursday.
        let weekday = ((day + 3) % 7 + 7) % 7
        switch mode {
        case .none: return []
        case .cron:
            let date = Self.utc.dateComponents([.month, .day], from: Self.date(day))
            guard let cron, cron.matches(month: date.month ?? 0, date: date.day ?? 0, weekday: weekday) else { return [] }
            return moments(on: day, cron.hours.flatMap { hour in cron.minutes.map { hour * 60 + $0 } }, in: zone)
        case .interval:
            guard runs(onWeekday: weekday) else { return [] }
            let close = zone.moment(day: day, minutes: untilMinutes ?? 24 * 60 - 1)
            return stride(from: zone.moment(day: day, minutes: fromMinutes ?? 0), through: close, by: max(60, everySecs))
                .map { AutomationSlot(at: $0) }
        case .calendar:
            guard dates.isSet ? matchesDate(day) : runs(onWeekday: weekday) else { return [] }
            if let untilMinutes {
                let slot = (at: zone.moment(day: day, minutes: atMinutes), until: zone.moment(day: day, minutes: untilMinutes))
                if slot.until > slot.at { return [AutomationSlot(at: slot.at, untilAt: slot.until)] }
            }
            return moments(on: day, [atMinutes] + alsoAtMinutes, in: zone)
        }
    }

    /// A day's clock times in the order they come, each once: one the clock skips can
    /// slide onto another or past it.
    private func moments(on day: Int, _ minutes: [Int], in zone: TimeZone) -> [AutomationSlot] {
        Set(minutes.map { zone.moment(day: day, minutes: $0) }).sorted().map { AutomationSlot(at: $0) }
    }

    private func runs(onWeekday weekday: Int) -> Bool {
        days.isEmpty || days.contains(Self.weekdays[weekday])
    }

    private static func date(_ day: Int) -> Date { Date(timeIntervalSince1970: TimeInterval(day) * 86400) }

    private func matchesDate(_ day: Int) -> Bool {
        let parts = Self.utc.dateComponents([.year, .month, .day], from: Self.date(day))
        guard let year = parts.year, let month = parts.month, let date = parts.day,
              let length = Self.utc.range(of: .day, in: .month, for: Self.date(day))?.count else { return false }
        if !dates.onDates.isEmpty {
            return dates.onDates.contains(String(format: "%04d-%02d-%02d", year, month, date))
        }
        if !dates.nth.isEmpty { return matchesNth(date, of: length, firstOfMonth: day - date + 1) }
        if dates.monthDays.contains(date) { return true }
        return date == length && (dates.lastDay || dates.shortMonthsLast && dates.monthDays.contains { $0 > length })
    }

    private func matchesNth(_ date: Int, of length: Int, firstOfMonth: Int) -> Bool {
        let candidates = (1...length).filter { n in
            let weekday = (firstOfMonth + n - 1 + 3) % 7
            switch dates.nthOf {
            case "day": return true
            case "weekday": return weekday < 5
            default: return Self.weekdays[weekday] == dates.nthOf
            }
        }
        if dates.nth == "last" { return candidates.last == date }
        guard let index = Self.nthWords.firstIndex(of: dates.nth), index < candidates.count else { return false }
        return candidates[index] == date
    }
}
