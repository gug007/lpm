import Foundation

/// The time zone a computer's automations follow, as that computer told the Mac:
/// they run by its clock, wherever they're looked at from. A named zone works out
/// its own clock changes; one this phone doesn't know keeps the offset it came with.
struct AutomationZone: Equatable {
    let name: String
    let zone: TimeZone
    /// Minutes ahead of UTC when the computer last said.
    private let offset: Int

    /// Nil from a Mac that doesn't say.
    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let offset = o["offset"] as? Int else { return nil }
        self.init(name: o["name"] as? String ?? "", offset: offset)
    }

    init?(name: String, offset: Int) {
        guard let fixed = TimeZone(secondsFromGMT: offset * 60) else { return nil }
        self.name = name
        self.offset = offset
        zone = (name.isEmpty ? nil : TimeZone(identifier: name)) ?? fixed
    }

    /// "New York", "UTC", or "UTC+5:30" for a zone without a place to name it by.
    var label: String {
        if Self.utcNames.contains(name.hasPrefix("Etc/") ? String(name.dropFirst(4)) : name) { return "UTC" }
        if name.isEmpty || name.hasPrefix("Etc/") { return utcLabel }
        return (name.split(separator: "/").last.map(String.init) ?? name).replacingOccurrences(of: "_", with: " ")
    }

    private static let utcNames: Set<String> = ["UTC", "UCT", "GMT", "Universal", "Zulu", "Greenwich"]

    private var utcLabel: String {
        guard offset != 0 else { return "UTC" }
        let (hours, minutes) = (abs(offset) / 60, abs(offset) % 60)
        return "UTC\(offset < 0 ? "-" : "+")\(hours)" + (minutes == 0 ? "" : String(format: ":%02d", minutes))
    }
}

extension TimeZone {
    /// Seconds ahead of UTC at a moment, given in unix seconds.
    func ahead(at seconds: Int) -> Int {
        secondsFromGMT(for: Date(timeIntervalSince1970: TimeInterval(seconds)))
    }

    /// The day a moment falls on, counted from 1 January 1970.
    func dayNumber(at seconds: Int) -> Int {
        Int((Double(seconds + ahead(at: seconds)) / 86400).rounded(.down))
    }

    /// The moment this zone's clock reads `minutes` past midnight on a day. A time the
    /// clock skips slides an hour later and one it repeats is the first, like the
    /// scheduler's (local_epoch in jobs.rs).
    func moment(day: Int, minutes: Int) -> Int {
        let wall = day * 86400 + minutes * 60
        let (before, after) = (ahead(at: wall - 86400), ahead(at: wall + 86400))
        let early = wall - before
        if before == after || ahead(at: early) == before { return early }
        let late = wall - after
        return ahead(at: late) == after ? late : early
    }
}
