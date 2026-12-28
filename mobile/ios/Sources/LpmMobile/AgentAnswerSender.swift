import UIKit
import UserNotifications

/// Sends a notification button's answer to its Mac: over the live session when
/// that is with the same Mac, else on an errand connection of its own — the tap
/// may have woken the app in the background with no session at all. Only a
/// failure is shown: the notification is replaced by one saying what went wrong,
/// which still opens the tab.
@MainActor
final class AgentAnswerSender {
    enum Outcome: Equatable {
        case sent
        /// It never got there.
        case failed(String)
        /// The Mac turned it down, as when the agent asks something else by now.
        case refused(String)

        /// Why it didn't take.
        var failure: String? {
            switch self {
            case .sent: nil
            case .failed(let reason), .refused(let reason): reason
            }
        }

        var forWidget: AgentWidgetAnswer.Outcome {
            switch self {
            case .sent: .sent
            case .refused(let reason): .refused(reason)
            case .failed(let reason): .unreachable(reason)
            }
        }
    }

    private static let errandTimeout: TimeInterval = 25

    /// A finished turn's other two buttons, which open the app rather than answer.
    static let reviewChangesAction = "lpm.open.changes"
    static let openTabAction = "lpm.open.tab"

    /// The buttons each answering category shows. Every one needs the phone
    /// unlocked: they act on the Mac. The sets made for one alert (a question's
    /// choices, "Tell Claude…") are registered with its notification
    /// (`AlertCategories`), and kept here while it shows.
    static func registerCategories() {
        let reply = UNTextInputNotificationAction(identifier: AgentAnswerAction.reply.identifier,
                                                  title: "Reply", options: [.authenticationRequired],
                                                  icon: UNNotificationActionIcon(systemImageName: "arrowshape.turn.up.left"),
                                                  textInputButtonTitle: "Send", textInputPlaceholder: "Reply…")
        let review = UNNotificationAction(identifier: reviewChangesAction, title: "Review Changes",
                                          options: [.foreground],
                                          icon: UNNotificationActionIcon(systemImageName: "checklist"))
        let openTab = UNNotificationAction(identifier: openTabAction, title: "Open Tab",
                                           options: [.foreground],
                                           icon: UNNotificationActionIcon(systemImageName: "terminal"))
        let retryShare = UNNotificationAction(identifier: AppModel.shareRetryAction, title: "Retry",
                                              options: [.foreground],
                                              icon: UNNotificationActionIcon(systemImageName: "arrow.clockwise"))
        // Bringing a wait back later acts on the phone only, so it needs no unlock.
        let remind = RemindLater.allCases.map {
            UNNotificationAction(identifier: $0.identifier, title: $0.title, options: [],
                                 icon: UNNotificationActionIcon(systemImageName: $0.symbol))
        }
        AlertCategories.register(fixed: [
            UNNotificationCategory(identifier: AppModel.shareFailedCategory,
                                   actions: [retryShare], intentIdentifiers: []),
            UNNotificationCategory(identifier: AgentAnswerAction.permissionCategory,
                                   actions: [AgentAnswerAction.allowButton, AgentAnswerAction.denyButton] + remind,
                                   intentIdentifiers: []),
            UNNotificationCategory(identifier: AgentAnswerAction.replyCategory,
                                   actions: [reply, review, openTab] + remind, intentIdentifiers: []),
            UNNotificationCategory(identifier: RemindLater.category, actions: remind, intentIdentifiers: []),
        ])
    }

    @discardableResult
    func send(_ answer: AgentAnswer, live: ((AgentAnswer) async -> Outcome?)?,
              notification: UNNotification) async -> Outcome {
        let outcome = await send(answer, live: live)
        let center = UNUserNotificationCenter.current()
        switch outcome {
        case .sent:
            center.removeDeliveredNotifications(withIdentifiers: [notification.request.identifier])
        case .failed(let reason), .refused(let reason):
            let original = notification.request.content
            try? await center.add(failureNotice(reason, for: answer, identifier: notification.request.identifier,
                                                userInfo: original.userInfo, thread: original.threadIdentifier))
        }
        return outcome
    }

    /// Allow or Deny from the Live Activity. The Mac's next update takes the
    /// buttons away once the agent moves on; one that didn't take says why in a
    /// notification of its own, whose tap opens the tab.
    func sendFromLiveActivity(_ answer: AgentAnswer, live: ((AgentAnswer) async -> Outcome?)?) async {
        guard let reason = await send(answer, live: live).failure else { return }
        var info: [AnyHashable: Any] = ["project": answer.project, "target": "terminal",
                                        "terminalId": answer.terminalId]
        if let serverId = answer.serverId { info["serverId"] = serverId }
        let notice = failureNotice(reason, for: answer, identifier: "lpm.live.answer.\(answer.terminalId)",
                                   userInfo: info)
        try? await UNUserNotificationCenter.current().add(notice)
    }

    /// Delivers an answer and puts how it went on the agent's row, which the Agents
    /// widget and the Watch read: no push may say so for a while.
    @discardableResult
    func send(_ answer: AgentAnswer, live: ((AgentAnswer) async -> Outcome?)?) async -> Outcome {
        let outcome = await deliver(answer, live: live)
        let wait = AgentWidgetWait(serverId: answer.serverId, project: answer.project, key: answer.key, ts: answer.ts)
        await Task.detached(priority: .userInitiated) { AgentWidgetStore.answered(wait, outcome.forWidget) }.value
        return outcome
    }

    func deliver(_ answer: AgentAnswer, live: ((AgentAnswer) async -> Outcome?)?) async -> Outcome {
        let background = UIApplication.shared.beginBackgroundTask(withName: "lpm.answer")
        defer {
            if background != .invalid { UIApplication.shared.endBackgroundTask(background) }
        }
        if answer.action == .input, let text = answer.text, AskWords.isTooLong(text) { return .refused(AskWords.tooLong) }
        if let live, let sent = await live(answer) { return sent }
        return await viaErrand(answer)
    }

    private func viaErrand(_ answer: AgentAnswer) async -> Outcome {
        guard let mac = MacErrand.mac(serverId: answer.serverId) else {
            return .failed("This Mac isn't on this phone any more.")
        }
        let reqId = UUID().uuidString
        var error: String?
        let answered = await MacErrand.run(to: mac, deviceName: UIDevice.current.name,
                                           timeout: Self.errandTimeout) { client, done in
            client.onAnswerAgent = { id, reason in
                guard id == reqId else { return }
                error = reason
                done(true)
            }
            client.answerAgent(answer, reqId: reqId)
        }
        guard answered else { return .failed("Couldn't reach \(mac.displayName).") }
        return error.map(Outcome.refused) ?? .sent
    }

    private func failureNotice(_ reason: String, for answer: AgentAnswer, identifier: String,
                               userInfo: [AnyHashable: Any], thread: String = "") -> UNNotificationRequest {
        let content = UNMutableNotificationContent()
        content.title = answer.title
        content.body = "Not sent: \(reason)" + (reason == AskWords.tooLong ? "\n\n\(answer.text ?? "")" : "")
        content.sound = .default
        content.threadIdentifier = thread
        // The tap still goes to the tab; no buttons, since the answer didn't take.
        content.userInfo = userInfo
        return UNNotificationRequest(identifier: identifier, content: content, trigger: nil)
    }
}
