import Foundation

/// A pause over every automation, as the Mac says it; without `until` it lasts
/// until somebody resumes them.
struct AutomationsPause: Equatable {
    var until: Int?

    init(until: Int? = nil) { self.until = until }

    init?(_ value: Any?) {
        guard let o = value as? [String: Any] else { return nil }
        until = o["until"] as? Int
    }

    func holds(at now: Date) -> Bool {
        until.map { now.timeIntervalSince1970 < TimeInterval($0) } ?? true
    }

    /// "until 11:12", "until tomorrow at 09:00", or "" when nobody knows.
    func untilText(now: Date = Date(), calendar: Calendar = .current) -> String {
        guard let until else { return "" }
        let at = Date(timeIntervalSince1970: TimeInterval(until))
        let day = automationDayWord(at, now: now, calendar: calendar)
        return "until \(day == "today" ? "" : "\(day) at ")\(at.formatted(date: .omitted, time: .shortened))"
    }
}

/// "today", "tomorrow", "yesterday", then the weekday, then the date.
func automationDayWord(_ date: Date, now: Date = Date(), calendar: Calendar = .current,
                       weekday: Date.FormatStyle.Symbol.Weekday = .wide, locale: Locale = .current) -> String {
    let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: now),
                                       to: calendar.startOfDay(for: date)).day ?? 0
    switch days {
    case 0: return "today"
    case 1: return "tomorrow"
    case -1: return "yesterday"
    default:
        return abs(days) < 7 ? date.formatted(.dateTime.weekday(weekday).locale(locale))
            : date.formatted(.dateTime.month(.abbreviated).day().locale(locale))
    }
}

/// How long Pause all lasts, as its menu offers it.
struct AutomationPauseChoice: Equatable {
    let label: String
    let note: String
    var until: Int?

    static func all(now: Date = Date(), calendar: Calendar = .current) -> [AutomationPauseChoice] {
        func timed(_ label: String, _ date: Date) -> AutomationPauseChoice {
            AutomationPauseChoice(label: label, note: "Until \(date.formatted(date: .omitted, time: .shortened))",
                                  until: Int(date.timeIntervalSince1970))
        }
        let morning = nextMorning(now, calendar: calendar)
        return [
            timed("For an hour", now.addingTimeInterval(3600)),
            timed(calendar.isDate(morning, inSameDayAs: now) ? "Until this morning" : "Until tomorrow morning", morning),
            AutomationPauseChoice(label: "Until I resume them", note: "Nothing starts by itself"),
        ]
    }

    /// The next 9 in the morning that is at least an hour away, as the desktop's.
    static func nextMorning(_ now: Date, calendar: Calendar) -> Date {
        let nine = calendar.date(bySettingHour: 9, minute: 0, second: 0, of: now) ?? now
        guard nine.timeIntervalSince(now) < 3600 else { return nine }
        return calendar.date(byAdding: .day, value: 1, to: nine) ?? nine
    }
}

extension AutomationJob {
    /// The pause it is under, once it hasn't run out.
    var pauseNow: AutomationsPause? {
        guard valid, let paused, paused.holds(at: Date()) else { return nil }
        return paused
    }

    /// Only the pause keeps it from starting by itself.
    func isPaused(in project: String? = nil) -> Bool {
        enabled && hasOnOffSwitch && pauseNow != nil && !automationOnHold(self, project: project)
    }
}
