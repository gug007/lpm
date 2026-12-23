import Foundation
import UserNotifications

/// The number on the app icon: how many agents wait for you, over every saved Mac.
/// Each Mac's count is kept in the app group, written by the app for the Mac it shows
/// live and from the sealed part of a push for any other, so whichever runs last can
/// put the sum on the icon.
enum AgentIconCount {
    struct Count: Codable, Equatable {
        var waiting: Int
        /// Millis on the Mac's clock when the Mac last counted: pushes can arrive out of
        /// order. The app's own counts leave it.
        var at: Int

        init(waiting: Int, at: Int) {
            self.waiting = waiting
            self.at = at
        }

        init?(_ payload: [String: Any]) {
            guard let waiting = (payload["waiting"] as? NSNumber)?.intValue, waiting >= 0,
                  let at = (payload["waitingAt"] as? NSNumber)?.intValue else { return nil }
            self.init(waiting: waiting, at: at)
        }
    }

    private static let appGroup = "group.cx.lpm.mobile"
    /// The switch as it amounts to: off with the notifications that raise the count.
    static let onKey = "lpm.notify.count.on"

    private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    private static var url: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
            .appendingPathComponent("agent-icon-count.json")
    }

    static var isOn: Bool { defaults?.bool(forKey: onKey) ?? false }

    /// A push's count, and the icon's number with it; nil when the push carries none or
    /// the icon shows none.
    static func apply(push payload: [String: Any]) -> Int? {
        guard isOn, let macId = payload["serverId"] as? String, !macId.isEmpty,
              let sent = Count(payload) else { return nil }
        return update { $0.take(sent, from: macId) }
    }

    /// The count a Mac sent in answer to this phone's registration.
    static func record(_ sent: Count, from macId: String) {
        guard isOn else { return }
        show(update { $0.take(sent, from: macId) })
    }

    /// What the app counts on the Mac it shows live.
    static func publish(_ waiting: Int, on macId: String) {
        guard isOn else { return }
        show(update { $0[macId, default: Count(waiting: 0, at: 0)].waiting = waiting })
    }

    /// Forget Macs the phone no longer has.
    static func keep(_ macIds: Set<String>) {
        guard isOn else { return }
        show(update { macs in macs = macs.filter { macIds.contains($0.key) } })
    }

    /// Turning it off takes the number off the icon.
    static func turn(on: Bool) {
        guard on != isOn else { return }
        defaults?.set(on, forKey: onKey)
        guard !on else { return }
        update { $0 = [:] }
        show(0)
    }

    static func show(_ total: Int) {
        UNUserNotificationCenter.current().setBadgeCount(total)
    }

    /// Read, change and write back under a file lock, so the app and the notification
    /// extension can't drop each other's counts. Returns the sum.
    @discardableResult
    private static func update(_ change: (inout [String: Count]) -> Void) -> Int {
        guard let url else { return 0 }
        var total = 0
        var failure: NSError?
        NSFileCoordinator().coordinate(writingItemAt: url, options: .forMerging, error: &failure) { url in
            let old = (try? Data(contentsOf: url)).flatMap {
                try? JSONDecoder().decode([String: Count].self, from: $0)
            } ?? [:]
            var macs = old
            change(&macs)
            total = macs.total
            if macs != old, let data = try? JSONEncoder().encode(macs) { try? data.write(to: url, options: .atomic) }
        }
        return total
    }
}

extension [String: AgentIconCount.Count] {
    var total: Int { values.reduce(0) { $0 + $1.waiting } }

    /// Takes a Mac's count, unless a later one of its got here first.
    mutating func take(_ sent: AgentIconCount.Count, from macId: String) {
        guard sent.at >= self[macId]?.at ?? 0 else { return }
        self[macId] = sent
    }
}
