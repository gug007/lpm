import Foundation

/// The agents at work, as the iPhone last knew them. It hears of every change while
/// lpm Link is open and of fewer once it isn't, so each carries when it was last
/// known true, and one known too long ago isn't said at all.
struct WatchWorking: Codable, Equatable, Hashable {
    /// At work too, which the Mac's last push counted without naming.
    struct More: Codable, Equatable, Hashable {
        let count: Int
        let asOf: Date
    }

    /// The longest at it first.
    var agents: [WatchWorker]
    var more: More?

    /// Older than this, an agent has more likely finished than not.
    static let keptFor: TimeInterval = 2 * 60 * 60

    var count: Int { agents.count + (more?.count ?? 0) }

    /// When all of it was last true.
    var asOf: Date? { (agents.map(\.asOf) + [more?.asOf].compactMap { $0 }).min() }

    /// What still says something at `now`; nil with nothing left.
    func at(_ now: Date) -> WatchWorking? {
        let kept = { (asOf: Date) in now.timeIntervalSince(asOf) < Self.keptFor }
        let left = WatchWorking(agents: agents.filter { kept($0.asOf) }, more: more.flatMap { kept($0.asOf) ? $0 : nil })
        return left.count > 0 ? left : nil
    }
}

struct WatchWorker: Codable, Equatable, Hashable, Identifiable {
    let id: String
    /// The project, as the Mac's sidebar names it.
    let project: String
    /// The agent's tab ("Claude").
    let agent: String
    /// When the turn began; nil when it was never seen starting.
    let since: Date?
    let asOf: Date

    /// "<1m", "12m", "3h": how long it has worked, held at the last it was known to be
    /// working once that's a while ago.
    func elapsed(_ now: Date) -> String? {
        guard let since else { return nil }
        return WatchAge.text(from: since, to: WatchAge.asOf(asOf, now) == nil ? now : asOf) ?? "<1m"
    }
}

/// How long ago, as the Watch writes it.
enum WatchAge {
    /// A state known this recently reads as now.
    static let currentFor: TimeInterval = 2 * 60

    /// "9m", "3h", "2d"; nil under a minute.
    static func text(from date: Date, to now: Date) -> String? {
        let minutes = Int(now.timeIntervalSince(date) / 60)
        if minutes < 1 { return nil }
        if minutes < 60 { return "\(minutes)m" }
        if minutes < 24 * 60 { return "\(minutes / 60)h" }
        return "\(minutes / (24 * 60))d"
    }

    /// "As of 12m ago", for a state last known a while ago; nil for one that's current.
    static func asOf(_ date: Date, _ now: Date) -> String? {
        guard now.timeIntervalSince(date) >= currentFor, let age = text(from: date, to: now) else { return nil }
        return "As of \(age) ago"
    }
}
