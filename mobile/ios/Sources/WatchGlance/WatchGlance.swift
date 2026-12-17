import Foundation

/// The last list the Watch had from the iPhone, and when: the list a launch out
/// of the iPhone's reach opens on, and what the complication shows. Kept in the
/// app group the Watch app shares with its widgets.
struct WatchGlance: Codable, Equatable {
    var items: [WatchItem]
    var updated: Date
    /// The agents at work, for the list alone: the complication shows who needs you.
    var working: WatchWorking?
    /// True when the iPhone has no Mac to hear from, so an empty list says to connect one.
    var noMac: Bool?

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

    /// Whether the complication already shows `items`: that the iPhone knew of the same
    /// wait more lately changes nothing on it.
    func shows(_ items: [WatchItem]) -> Bool { Self.undated(self.items) == Self.undated(items) }

    private static func undated(_ items: [WatchItem]) -> [WatchItem] {
        items.map { item in
            var item = item
            item.asOf = nil
            return item
        }
    }

    /// The prompts and questions an agent or automation can't go on without.
    var blocking: Int { items.filter(\.kind.blocks).count }

    /// "2 need you", "1 needs you".
    var needYou: String { "\(items.count) \(items.count == 1 ? "needs" : "need") you" }
}
