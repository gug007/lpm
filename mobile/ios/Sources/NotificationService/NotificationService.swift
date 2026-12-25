import UserNotifications

/// Decrypts an lpm push payload and rewrites the notification with the real
/// project / terminal / status. The payload is sealed with the phone's shared push
/// key (AES-256-GCM, `nonce || ciphertext || tag` base64). On any failure we
/// deliver the untouched generic content, so a notification still shows and nothing
/// sensitive leaks.
final class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var fallback: UNNotificationContent?
    /// A question's buttons, registered before its notification is handed over.
    private var buttons: UNNotificationCategory?
    private let handOver = NSLock()

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        self.fallback = request.content
        let content = rewritten(request.content) ?? request.content
        guard let buttons else {
            deliver(content)
            return
        }
        AlertCategories.register(buttons) { [self] in deliver(content) }
    }

    override func serviceExtensionTimeWillExpire() {
        if let fallback { deliver(fallback) }
    }

    /// Hands a notification over once, whichever comes first: the buttons'
    /// registration or the time running out.
    private func deliver(_ content: UNNotificationContent) {
        handOver.lock()
        let handler = contentHandler
        contentHandler = nil
        handOver.unlock()
        handler?(content)
    }

    private func rewritten(_ original: UNNotificationContent) -> UNNotificationContent? {
        guard let blob = original.userInfo["blob"] as? String,
              let payload = PushPayload.open(blob: blob),
              let mutable = original.mutableCopy() as? UNMutableNotificationContent
        else { return nil }
        if let target = MacNoticeContent.target(of: payload) {
            let notice = MacNoticeContent.fill(mutable, from: payload, target: target) ? mutable : nil
            // A tab sent from the Mac was asked for just now: quiet hours don't hold it.
            return target == "openTab" ? notice : quieted(notice, status: "")
        }
        guard let project = payload["project"] as? String, !project.isEmpty else { return nil }
        AgentWidgetStore.apply(push: payload)
        AgentAnswerStore.apply(push: payload)
        if let count = AgentIconCount.apply(push: payload) { mutable.badge = count as NSNumber }
        buttons = AgentAlertContent.fill(mutable, from: payload)
        return quieted(mutable, status: payload["status"] as? String ?? "")
    }

    /// In quiet hours a notification goes to the list without a sound or banner.
    private func quieted(_ content: UNMutableNotificationContent?, status: String) -> UNNotificationContent? {
        guard let content else { return nil }
        if QuietHours.load().quiets(status: status, at: Date()) {
            content.interruptionLevel = .passive
            content.sound = nil
        }
        return content
    }
}
