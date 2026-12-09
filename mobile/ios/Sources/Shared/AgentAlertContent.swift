import Foundation
import UserNotifications

/// A Mac's agent or automation alert as its notification shows it: the words,
/// the buttons that answer it and what a press needs in `userInfo` (PROTOCOL.md,
/// Answering from a notification). The service extension shows every push this
/// way, and Demo Mode's list on the Watch shows the demo Mac's alerts the same way.
enum AgentAlertContent {
    /// Writes `payload` into `content`; the buttons made for this alert alone, if
    /// any. A payload without a project leaves `content` as it was.
    static func fill(_ content: UNMutableNotificationContent, from payload: [String: Any]) -> UNNotificationCategory? {
        guard let project = payload["project"] as? String, !project.isEmpty else { return nil }
        let terminal = payload["terminal"] as? String ?? ""
        let status = payload["status"] as? String ?? ""
        let statusKey = payload["key"] as? String ?? ""
        // The Mac names the project the way its sidebar does; `project` itself is
        // the file name (an id for a duplicate) and absent-label Macs predate it.
        let label = payload["projectLabel"] as? String ?? ""

        content.title = label.isEmpty ? project : label
        var line = body(terminal: terminal, status: status)
        if let changes = changesText(payload["changes"] as? [String: Any]) {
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
                content.body = dialog.headline(terminal: terminal)
            } else {
                content.subtitle = dialog.headline(terminal: terminal)
                content.body = details
            }
        // A question shows each choice its buttons pick, and what it means.
        } else if let choices {
            content.subtitle = choices.headline(terminal: terminal)
            content.body = choices.body
        // An automation's question shows in full, above the buttons that answer it.
        } else if let job, !job.text.isEmpty {
            content.subtitle = body(terminal: terminal, status: "Waiting for your answer")
            content.body = job.text
        // A finish carries the words the agent ended on, most often its question.
        } else if let summary = payload["summary"] as? String, !summary.isEmpty {
            content.subtitle = line
            content.body = summary
        } else {
            content.body = line
        }
        // Group notifications per project in Notification Center, and name the
        // project for a Focus filter that lets only some projects through.
        content.threadIdentifier = project
        content.filterCriteria = project
        var info = content.userInfo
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
            content.categoryIdentifier = category
            if let ts = payload["ts"] as? Int { info["ts"] = ts }
            info["projectLabel"] = label
            info["terminal"] = terminal
            dialog?.carry(into: &info)
            if asked != nil { choices?.carry(into: &info) }
            if answered != nil { job?.carry(into: &info) }
        } else if status == "Waiting" {
            // No answer from here, but it can still come back later.
            content.categoryIdentifier = RemindLater.category
            if let ts = payload["ts"] as? Int { info["ts"] = ts }
        }
        content.userInfo = info
        return made
    }

    /// "4 files, +143 −21": what the project's uncommitted changes come to.
    static func changesText(_ changes: [String: Any]?) -> String? {
        guard let changes, let files = changes["files"] as? Int, files > 0 else { return nil }
        let added = changes["added"] as? Int ?? 0
        let removed = changes["removed"] as? Int ?? 0
        return "\(files) \(files == 1 ? "file" : "files"), +\(added) −\(removed)"
    }

    private static func body(terminal: String, status: String) -> String {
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
