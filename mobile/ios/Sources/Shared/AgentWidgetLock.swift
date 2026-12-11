import Foundation
import WidgetKit

/// Whether lpm Link locks itself, copied where the widget can read it: an answer then
/// opens the app to unlock instead of going straight to the agent.
enum AgentWidgetLock {
    private static let key = "lpm.widget.locked"
    private static var defaults: UserDefaults? { UserDefaults(suiteName: "group.cx.lpm.mobile") }

    static var on: Bool { defaults?.bool(forKey: key) ?? false }

    static func set(_ on: Bool) {
        guard on != self.on else { return }
        defaults?.set(on, forKey: key)
        WidgetCenter.shared.reloadTimelines(ofKind: AgentWidgetStore.kind)
    }
}
