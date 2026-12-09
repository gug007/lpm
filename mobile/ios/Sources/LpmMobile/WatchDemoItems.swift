import Foundation
import UserNotifications

/// Demo Mode's part of the Watch's list. No push comes from the demo Mac, so its
/// alerts are made into the notifications a real Mac's pushes would have shown,
/// with the same words and buttons, and answered over the demo link.
enum WatchDemoItems {
    struct Alert {
        let shown: WatchItems.Shown
        /// The buttons made for this alert alone, as the service extension makes them.
        let category: UNNotificationCategory?
    }

    static func alerts(_ payloads: [[String: Any]]) -> [Alert] {
        payloads.compactMap { payload in
            guard let key = payload["key"] as? String else { return nil }
            let content = UNMutableNotificationContent()
            let category = AgentAlertContent.fill(content, from: payload)
            guard !content.categoryIdentifier.isEmpty else { return nil }
            let ts = payload["ts"] as? Int ?? 0
            let shown = WatchItems.Shown(id: "demo:\(key)", content: content,
                                         date: Date(timeIntervalSince1970: TimeInterval(ts) / 1000))
            return Alert(shown: shown, category: category)
        }
    }

    /// What came of an answer only the demo link can take: nil when it went.
    static func failure(_ outcome: AgentAnswerSender.Outcome?) -> String? {
        switch outcome {
        case .sent: return nil
        case .failed(let reason): return reason
        case nil: return "Couldn't reach \(DemoServer.serverName)."
        }
    }
}
