import UserNotifications

/// One answer from a button on an automation question's notification, as
/// `answerJobQuestion` takes it. The first answer from any device wins.
struct JobAnswer {
    let serverId: String?
    let project: String
    let jobId: String
    let askId: String
    let answers: [String: Any]
    /// Words written, which aren't sent twice.
    let written: Bool
    let title: String

    init?(response: UNNotificationResponse) {
        self.init(content: response.notification.request.content, action: response.actionIdentifier,
                  text: (response as? UNTextInputNotificationResponse)?.userText)
    }

    /// A press of the button `action` on the notification showing `content`, from
    /// the notification itself or from lpm Link on the Watch.
    init?(content: UNNotificationContent, action: String, text: String?) {
        let info = content.userInfo
        guard let project = info["project"] as? String, !project.isEmpty,
              let jobId = info["automationId"] as? String, !jobId.isEmpty,
              let answer = AgentAlertAsk.answer(userInfo: info, action: action, text: text)
        else { return nil }
        serverId = (info["serverId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        self.project = project
        self.jobId = jobId
        askId = answer.askId
        answers = answer.answers
        written = action == AgentAlertAsk.textAction
        title = content.title
    }
}
