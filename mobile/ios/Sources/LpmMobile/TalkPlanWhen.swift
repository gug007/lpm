import Foundation

/// When a plan runs, as its When row offers it (desktop `talk/when.ts`): a new
/// agent now or as an automation, a message now, after the agent's turn or at a
/// time through Send later.
enum TalkWhenChoice: String, Identifiable {
    case now, done, once, daily, weekdays, weekly

    var id: String { rawValue }

    static func choices(for kind: TalkKind) -> [TalkWhenChoice] {
        kind == .send ? [.now, .done, .once] : [.now, .once, .daily, .weekdays, .weekly]
    }

    func title(for kind: TalkKind) -> String {
        switch self {
        case .now: return "Now"
        case .done: return "After its turn"
        case .once: return kind == .send ? "At a time" : "Once, at a time"
        case .daily: return "Every day"
        case .weekdays: return "Weekdays"
        case .weekly: return "Every week"
        }
    }
}

extension TalkPlan {
    var whenChoice: TalkWhenChoice {
        switch when {
        case .now: return .now
        case .done: return .done
        case .at:
            switch repeats {
            case .once: return .once
            case .daily: return .daily
            case .weekdays: return .weekdays
            case .weekly: return .weekly
            }
        }
    }

    var atDate: Date {
        get { Date(timeIntervalSince1970: Double(at) / 1000) }
        set { at = Int64((newValue.timeIntervalSince1970 * 1000).rounded()) }
    }

    /// The date matters once or weekly; a daily plan edits its clock alone.
    var whenTakesDate: Bool { when == .at && (repeats == .once || repeats == .weekly) }

    /// A time picked by hand starts on the next whole hour.
    mutating func pickWhen(_ choice: TalkWhenChoice, now: Date = .now) {
        switch choice {
        case .now, .done:
            when = choice == .now ? .now : .done
            at = 0
            repeats = .once
        case .once, .daily, .weekdays, .weekly:
            if at <= Int64(now.timeIntervalSince1970 * 1000) {
                let hour = Calendar.current.dateInterval(of: .hour, for: now.addingTimeInterval(3600))?.start
                atDate = hour ?? now.addingTimeInterval(3600)
            }
            when = .at
            repeats = choice == .once ? .once : choice == .daily ? .daily : choice == .weekdays ? .weekdays : .weekly
        }
    }

    func whenText(now: Date = .now) -> String {
        let clock = atDate.formatted(date: .omitted, time: .shortened)
        switch whenChoice {
        case .now: return "Now"
        case .done: return "After its turn"
        case .once: return "\(Self.dayLabel(atDate, now: now)) \(clock)"
        case .daily: return "Every day at \(clock)"
        case .weekdays: return "Weekdays at \(clock)"
        case .weekly: return "Every \(atDate.formatted(.dateTime.weekday(.wide))) at \(clock)"
        }
    }

    /// The menu's own words while a time is set; the picker beside it holds the time.
    var whenMenuTitle: String {
        guard when == .at else { return whenText() }
        if whenChoice == .once { return kind == .send ? "At" : "Once" }
        return whenChoice.title(for: kind)
    }

    /// As the desktop names a day: Today, Tomorrow, a weekday this week, else a date.
    static func dayLabel(_ date: Date, now: Date) -> String {
        let cal = Calendar.current
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: date)).day ?? 0
        switch days {
        case 0: return "Today"
        case 1: return "Tomorrow"
        case -1: return "Yesterday"
        case 2..<7: return date.formatted(.dateTime.weekday(.abbreviated))
        default: return date.formatted(.dateTime.month(.abbreviated).day())
        }
    }
}
