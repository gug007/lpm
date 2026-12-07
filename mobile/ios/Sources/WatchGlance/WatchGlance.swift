import Foundation

/// The last list the Watch had from the iPhone, and when: the list a launch out
/// of the iPhone's reach opens on, and what the complication shows. Kept in the
/// app group the Watch app shares with its widgets.
struct WatchGlance: Codable, Equatable {
    var items: [WatchItem]
    var updated: Date

    static let widgetKind = "lpm.needsYou"
    /// How long the complication trusts a list before it marks it as old.
    static let freshFor: TimeInterval = 15 * 60
    private static let key = "watchGlance"
    private static var defaults: UserDefaults? { UserDefaults(suiteName: "group.cx.lpm.mobile") }

    static func load() -> WatchGlance? {
        guard let data = defaults?.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(WatchGlance.self, from: data)
    }

    func save() {
        guard let data = try? JSONEncoder().encode(self) else { return }
        Self.defaults?.set(data, forKey: Self.key)
    }

    /// The prompts and questions an agent or automation can't go on without.
    var blocking: Int { items.filter(\.kind.blocks).count }

    /// "2 need you", "1 needs you".
    var needYou: String { "\(items.count) \(items.count == 1 ? "needs" : "need") you" }
}
