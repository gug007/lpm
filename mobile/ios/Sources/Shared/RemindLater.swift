import Foundation

/// "Remind me later" on an agent waiting on you: when the reminder comes back,
/// offered as notification buttons and in the question card's menu.
enum RemindLater: String, CaseIterable, Identifiable {
    case hour, tonight

    /// A notification whose only buttons are these: a wait the Mac offers no answer
    /// to, and a reminder the app set from a question card.
    static let category = "lpm.agent.remind"
    /// In a reminder's userInfo: the phone set it, so it shows even while the app is open.
    static let marker = "lpm.reminder"
    private static let prefix = "lpm.remind|"

    var id: String { rawValue }
    var identifier: String { "lpm.remind.\(rawValue)" }

    var title: String {
        switch self {
        case .hour: return "Remind me in 1 hour"
        case .tonight: return "Remind me tonight"
        }
    }

    var symbol: String {
        switch self {
        case .hour: return "clock"
        case .tonight: return "moon.zzz"
        }
    }

    init?(identifier: String) {
        guard let choice = Self.allCases.first(where: { $0.identifier == identifier }) else { return nil }
        self = choice
    }

    /// Tonight is 8 PM while that's at least an hour away; later in the day it's
    /// three hours on.
    func date(from now: Date, calendar: Calendar = .current) -> Date {
        switch self {
        case .hour:
            return now.addingTimeInterval(3600)
        case .tonight:
            if let evening = calendar.date(bySettingHour: 20, minute: 0, second: 0, of: now),
               evening.timeIntervalSince(now) >= 3600 {
                return evening
            }
            return now.addingTimeInterval(3 * 3600)
        }
    }

    /// One reminder per wait: setting another replaces it.
    static func identifier(serverId: String?, project: String, statusKey: String) -> String {
        "\(prefix)\(serverId ?? "")|\(project)|\(statusKey)"
    }

    static func isReminder(_ identifier: String) -> Bool { identifier.hasPrefix(prefix) }

    static func confirmation(_ date: Date) -> String {
        "Reminder set for \(date.formatted(date: .omitted, time: .shortened))"
    }
}
