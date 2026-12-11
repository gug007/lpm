import UIKit
import UserNotifications

/// Sends an automation question's answer from its notification to its Mac:
/// over the live session when that is with the same Mac, else on an errand
/// connection of its own. A sent answer takes the notification away; one that
/// didn't take is replaced by a notification saying why, which still opens
/// the automation.
@MainActor
final class JobAnswerSender {
    private static let errandTimeout: TimeInterval = 25

    @discardableResult
    func send(_ answer: JobAnswer, live: ((JobAnswer) async -> AgentAnswerSender.Outcome?)?,
              notification: UNNotification) async -> AgentAnswerSender.Outcome {
        let background = UIApplication.shared.beginBackgroundTask(withName: "lpm.job-answer")
        defer {
            if background != .invalid { UIApplication.shared.endBackgroundTask(background) }
        }
        let outcome: AgentAnswerSender.Outcome
        if let live, let sent = await live(answer) {
            outcome = sent
        } else {
            outcome = await viaErrand(answer)
        }
        let center = UNUserNotificationCenter.current()
        let request = notification.request
        switch outcome {
        case .sent:
            center.removeDeliveredNotifications(withIdentifiers: [request.identifier])
        case .failed(let reason), .refused(let reason):
            let content = UNMutableNotificationContent()
            content.title = answer.title
            content.body = "Not sent: \(reason)"
            content.sound = .default
            content.threadIdentifier = request.content.threadIdentifier
            content.userInfo = request.content.userInfo
            try? await center.add(UNNotificationRequest(identifier: request.identifier, content: content, trigger: nil))
        }
        return outcome
    }

    private func viaErrand(_ answer: JobAnswer) async -> AgentAnswerSender.Outcome {
        guard let mac = MacErrand.mac(serverId: answer.serverId) else {
            return .failed("This Mac isn't on this phone any more.")
        }
        var error: String?
        let answered = await MacErrand.run(to: mac, deviceName: UIDevice.current.name,
                                           timeout: Self.errandTimeout) { client, done in
            client.onAutomationAnswer = { project, jobId, reason in
                guard project == answer.project, jobId == answer.jobId else { return }
                error = reason
                done(true)
            }
            client.answerJobQuestion(project: answer.project, jobId: answer.jobId, askId: answer.askId,
                                     answers: answer.answers)
        }
        guard answered else { return .failed("Couldn't reach \(mac.displayName).") }
        return error.map(AgentAnswerSender.Outcome.failed) ?? .sent
    }
}
