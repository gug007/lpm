import Foundation

/// How many of the last runs failed one after another, as the Mac counts them.
struct AutomationStreak: Equatable {
    enum Worked: Equatable {
        /// The Mac's runs don't go back that far.
        case unknown
        case never
        case at(Int)
    }

    let count: Int
    let worked: Worked

    init(count: Int, worked: Worked) {
        self.count = count
        self.worked = worked
    }

    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let count = o["count"] as? Int, count > 1 else { return nil }
        self.count = count
        worked = switch o["workedAt"] {
        case let at as Int: .at(at)
        case is NSNull: .never
        default: .unknown
        }
    }

    var label: String { "Failed \(count) times in a row" }

    /// "Last worked yesterday 09:00", in place of how the newest failure went.
    func workedText(now: Date = Date()) -> String? {
        switch worked {
        case .unknown: return nil
        case .never: return "Has never worked"
        case .at(let at):
            let date = Date(timeIntervalSince1970: TimeInterval(at))
            return "Last worked \(automationDayWord(date, now: now)) \(date.formatted(date: .omitted, time: .shortened))"
        }
    }
}
