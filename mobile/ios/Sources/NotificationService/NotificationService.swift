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
        if let target = payload["target"] as? String, ["recap", "usage", "keepAwake", "ci", "generate", "signin", "share", "openTab", "tellWhen"].contains(target) {
            let notice = macNotice(payload, target: target, into: mutable)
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

    /// News in the Mac's own words: Monday's weekly recap, a limit reminder, Keep
    /// awake letting go, CI on a commit pushed from it, a command this phone asked
    /// about ending, or a tab sent from it. A tap opens `target` on that Mac (the
    /// recap of the week it names, or Usage), the project CI is about, with whose
    /// other notifications it's grouped, or the tab.
    private func macNotice(_ payload: [String: Any], target: String, into mutable: UNMutableNotificationContent) -> UNMutableNotificationContent? {
        guard let title = payload["title"] as? String, !title.isEmpty else { return nil }
        let project = payload["project"] as? String ?? ""
        if ["ci", "openTab", "tellWhen"].contains(target) && project.isEmpty { return nil }
        let tab = payload["terminalId"] as? String ?? ""
        if target == "openTab" && tab.isEmpty { return nil }
        mutable.title = title
        mutable.body = payload["body"] as? String ?? ""
        mutable.threadIdentifier = project.isEmpty ? target : project
        if !project.isEmpty { mutable.filterCriteria = project }
        var info = mutable.userInfo
        let opensTab = !tab.isEmpty && ["openTab", "tellWhen"].contains(target)
        info["target"] = opensTab ? "terminal" : target == "tellWhen" ? "project" : target
        if opensTab { info["terminalId"] = tab }
        if target == "tellWhen" { info["lpm.inApp"] = true }
        for key in ["week", "serverId", "project"] {
            if let value = payload[key] as? String, !value.isEmpty { info[key] = value }
        }
        mutable.userInfo = info
        return mutable
    }
}
