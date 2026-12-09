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
        if let target = payload["target"] as? String, ["recap", "usage", "keepAwake", "ci", "generate", "signin"].contains(target) {
            return quieted(macNotice(payload, target: target, into: mutable), status: "")
        }
        guard let project = payload["project"] as? String, !project.isEmpty else { return nil }
        AgentWidgetStore.apply(push: payload)
        AgentAnswerStore.apply(push: payload)

        let terminal = payload["terminal"] as? String ?? ""
        let status = payload["status"] as? String ?? ""
        let statusKey = payload["key"] as? String ?? ""
        // The Mac names the project the way its sidebar does; `project` itself is
        // the file name (an id for a duplicate) and absent-label Macs predate it.
        let label = payload["projectLabel"] as? String ?? ""

        mutable.title = label.isEmpty ? project : label
        var line = body(terminal: terminal, status: status)
        if let changes = Self.changesText(payload["changes"] as? [String: Any]) {
            line += " · " + changes
        }
        let dialog = status == "Waiting" ? AgentAlertDialog(payload: payload["dialog"]) : nil
        let choices = status == "Waiting" && dialog == nil ? AgentAlertChoices(payload: payload["dialog"]) : nil
        let job = payload["target"] as? String == "automation" ? AgentAlertAsk(payload: payload["ask"]) : nil
        // A permission prompt shows what Allow approves: the question, then the
        // command or file it is about.
        if let dialog {
            let details = dialog.body
            if details.isEmpty {
                mutable.body = dialog.headline(terminal: terminal)
            } else {
                mutable.subtitle = dialog.headline(terminal: terminal)
                mutable.body = details
            }
        // A question shows each choice its buttons pick, and what it means.
        } else if let choices {
            mutable.subtitle = choices.headline(terminal: terminal)
            mutable.body = choices.body
        // An automation's question shows in full, above the buttons that answer it.
        } else if let job, !job.text.isEmpty {
            mutable.subtitle = body(terminal: terminal, status: "Waiting for your answer")
            mutable.body = job.text
        // A finish carries the words the agent ended on, most often its question.
        } else if let summary = payload["summary"] as? String, !summary.isEmpty {
            mutable.subtitle = line
            mutable.body = summary
        } else {
            mutable.body = line
        }
        // Group notifications per project in Notification Center, and name the
        // project for a Focus filter that lets only some projects through.
        mutable.threadIdentifier = project
        mutable.filterCriteria = project
        var info = mutable.userInfo
        info["project"] = project
        for key in ["target", "terminalId", "automationId"] {
            if let value = payload[key] as? String, !value.isEmpty {
                info[key] = value
            }
        }
        // Carry the status entry key so a later background clear / foreground
        // reconcile can find and withdraw exactly this notification, and the status
        // it announced so one that has moved on is withdrawn too.
        info["statusKey"] = statusKey
        if !status.isEmpty {
            info["status"] = status
        }
        // Carry the sending Mac's id (absent on old Macs) so a clear/reconcile from
        // one Mac never withdraws a same-named project's notification from another.
        if let serverId = payload["serverId"] as? String, !serverId.isEmpty {
            info["serverId"] = serverId
        }
        AgentAnswerContent.carry(payload, into: &info)
        // The answers the Mac takes back from here, and the report they answer:
        // it types one in only while that same report still stands.
        let actions = payload["actions"] as? [String] ?? []
        let asked = choices?.category(offering: actions)
        let answered = job?.category(offering: actions)
        let made = dialog?.category(offering: actions) ?? asked ?? answered
        if let category = made?.identifier ?? AgentAnswerAction.category(for: actions) {
            mutable.categoryIdentifier = category
            if let ts = payload["ts"] as? Int { info["ts"] = ts }
            info["projectLabel"] = label
            info["terminal"] = terminal
            dialog?.carry(into: &info)
            if asked != nil { choices?.carry(into: &info) }
            if answered != nil { job?.carry(into: &info) }
            buttons = made
        } else if status == "Waiting" {
            // No answer from here, but it can still come back later.
            mutable.categoryIdentifier = RemindLater.category
            if let ts = payload["ts"] as? Int { info["ts"] = ts }
        }
        mutable.userInfo = info
        return quieted(mutable, status: status)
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

    /// "4 files, +143 −21": what the project's uncommitted changes come to.
    static func changesText(_ changes: [String: Any]?) -> String? {
        guard let changes, let files = changes["files"] as? Int, files > 0 else { return nil }
        let added = changes["added"] as? Int ?? 0
        let removed = changes["removed"] as? Int ?? 0
        return "\(files) \(files == 1 ? "file" : "files"), +\(added) −\(removed)"
    }

    /// News in the Mac's own words: Monday's weekly recap, a limit reminder, Keep
    /// awake letting go, or CI on a commit pushed from it. A tap opens `target` on
    /// that Mac (the recap of the week it names, or Usage), or the project CI is
    /// about, with whose other notifications it's grouped.
    private func macNotice(_ payload: [String: Any], target: String, into mutable: UNMutableNotificationContent) -> UNMutableNotificationContent? {
        guard let title = payload["title"] as? String, !title.isEmpty else { return nil }
        let project = payload["project"] as? String ?? ""
        if target == "ci" && project.isEmpty { return nil }
        mutable.title = title
        mutable.body = payload["body"] as? String ?? ""
        mutable.threadIdentifier = project.isEmpty ? target : project
        if !project.isEmpty { mutable.filterCriteria = project }
        var info = mutable.userInfo
        info["target"] = target
        for key in ["week", "serverId", "project"] {
            if let value = payload[key] as? String, !value.isEmpty { info[key] = value }
        }
        mutable.userInfo = info
        return mutable
    }

    private func body(terminal: String, status: String) -> String {
        let phrase: String
        switch status {
        case "Waiting": phrase = "Agent is waiting for you"
        case "Done": phrase = "Agent finished"
        case "Error": phrase = "Agent hit an error"
        case "Paused": phrase = "Agent is paused"
        default: phrase = status
        }
        return terminal.isEmpty ? phrase : "\(terminal) — \(phrase)"
    }
}
