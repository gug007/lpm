import Foundation

/// What the Stats screen was last set to, as the desktop's Stats page remembers it: the
/// period app-wide, and the computer for each Mac, whose own computers it is one of.
struct StatsChoice: Codable, Equatable {
    static let defaultDays = 30
    static let defaultsKey = "stats.choice"

    var days = defaultDays
    var machines: [String: String] = [:]

    static func load(_ defaults: UserDefaults = .standard) -> StatsChoice {
        guard let data = defaults.data(forKey: defaultsKey),
              let choice = try? JSONDecoder().decode(StatsChoice.self, from: data),
              EarlierUsage.periods.contains(choice.days) else { return StatsChoice() }
        return choice
    }

    func save(_ defaults: UserDefaults = .standard) {
        if let data = try? JSONEncoder().encode(self) { defaults.set(data, forKey: Self.defaultsKey) }
    }

    func machine(on mac: String) -> String { machines[mac] ?? StatsMachines.all }

    /// "All computers" is what a Mac without a pick shows, so it isn't kept.
    mutating func pick(machine: String, on mac: String) {
        machines[mac] = machine == StatsMachines.all ? nil : machine
    }
}
