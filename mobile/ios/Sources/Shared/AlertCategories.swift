import UserNotifications

/// The button sets made for one alert (a question's choices, a permission
/// prompt's "Tell Claude…"), named by the dialog they answer. The service
/// extension registers each before it hands its notification over. A set no
/// delivered notification names is let go once it is ten minutes old: a
/// younger one may belong to a notification still being handed over.
enum AlertCategories {
    static let prefix = "lpm.agent.alert."

    private static let appGroup = "group.cx.lpm.mobile"
    private static let queue = DispatchQueue(label: "cx.lpm.mobile.alert-categories")
    private static let madeKey = "alertCategoriesMade"
    private static let keepFor: TimeInterval = 600

    /// Registers `category` beside the ones already there, and calls `done` once
    /// it is in place, so the notification that names it shows its buttons. One
    /// registration runs at a time, so two alerts arriving together keep both sets.
    static func register(_ category: UNNotificationCategory, then done: @escaping () -> Void) {
        queue.async {
            let center = UNUserNotificationCenter.current()
            let delivered = wait { center.getDeliveredNotifications(completionHandler: $0) }
            let shown = Set(delivered.map(\.request.content.categoryIdentifier))
            let registered = wait { center.getNotificationCategories(completionHandler: $0) }
            let now = Date().timeIntervalSince1970
            var made = recentlyMade(before: now)
            made[category.identifier] = now
            var kept = registered.filter {
                $0.identifier != category.identifier
                    && (!$0.identifier.hasPrefix(prefix) || shown.contains($0.identifier) || made[$0.identifier] != nil)
            }
            kept.insert(category)
            center.setNotificationCategories(kept)
            _ = wait { center.getNotificationCategories(completionHandler: $0) }
            UserDefaults(suiteName: appGroup)?.set(made, forKey: madeKey)
            done()
        }
    }

    /// Registers the app's own categories, keeping the sets made for alerts that
    /// may still be on screen.
    static func register(fixed: Set<UNNotificationCategory>) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationCategories { registered in
            let names = Set(fixed.map(\.identifier))
            let made = registered.filter { $0.identifier.hasPrefix(prefix) && !names.contains($0.identifier) }
            center.setNotificationCategories(fixed.union(made))
        }
    }

    private static func recentlyMade(before now: TimeInterval) -> [String: TimeInterval] {
        let stored = UserDefaults(suiteName: appGroup)?.dictionary(forKey: madeKey) as? [String: TimeInterval] ?? [:]
        return stored.filter { now - $0.value < keepFor }
    }

    private static func wait<T>(_ call: (@escaping (T) -> Void) -> Void) -> T {
        let answered = DispatchSemaphore(value: 0)
        var result: T?
        call {
            result = $0
            answered.signal()
        }
        answered.wait()
        return result!
    }
}
