import ActivityKit
import Foundation
import UserNotifications

// Screenshot builds only: the Live Activity a Mac's push brings while Claude waits
// on a permission prompt. Demo Mode starts none, and a build without signing has no
// push key to seal one with, so LiveSnapshot is patched to read it unsealed.
enum ShotLive {
    private typealias Live = ActivityKit.Activity<AgentActivityAttributes>

    @MainActor static func show() async {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        for old in Live.activities { await old.end(nil, dismissalPolicy: .immediate) }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        var agent = LiveSnapshot.Agent(project: "storefront", projectLabel: "storefront", terminal: "Claude",
                                       terminalId: "demo-storefront-claude",
                                       key: "claude_code_demo-storefront-claude", agent: "claude",
                                       state: "Waiting", since: now - 12_000, turnStart: now - 252_000, endedAt: 0)
        agent.dialog = AgentAlertDialog(payload: ["id": "shot", "allowKey": "1", "allow": "Yes",
                                                  "details": ["npm test"]])
        let snapshot = LiveSnapshot(live: true, waiting: 1, working: 0, agents: [agent])
        guard let blob = snapshot.sealed() else { return }
        do {
            _ = try Live.request(attributes: AgentActivityAttributes(serverId: "shot", macName: "MacBook Pro"),
                                 content: ActivityContent(state: .init(blob: blob), staleDate: nil))
        } catch {
            print("ShotLive: \(error)")
        }
    }
}
