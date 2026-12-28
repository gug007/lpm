import UserNotifications

/// One answer from a notification button, for the agent and the exact status
/// report the notification was about — the Mac types it in only while that
/// report still stands.
struct AgentAnswer: Equatable {
    let serverId: String?
    let project: String
    let projectLabel: String
    let terminal: String
    let terminalId: String
    let key: String
    let ts: Int
    let action: AgentAnswerAction
    let text: String?
    /// For Allow: the dialog the notification showed and the choice it named,
    /// so the Mac presses Enter only while that choice is still highlighted. For
    /// Deny: the dialog, so Esc turns down no other. For a question's button: the
    /// dialog and the choice or text box it answers.
    let dialog: String?
    let option: String?

    init?(response: UNNotificationResponse) {
        self.init(userInfo: response.notification.request.content.userInfo, action: response.actionIdentifier,
                  text: (response as? UNTextInputNotificationResponse)?.userText)
    }

    /// A press of the button `identifier` on the notification that carries `info`,
    /// from the notification itself or from lpm Link on the Watch.
    init?(userInfo info: [AnyHashable: Any], action identifier: String, text: String?) {
        guard let action = AgentAnswerAction(identifier: identifier) else { return nil }
        let string = { (key: String) in info[key] as? String ?? "" }
        guard !string("project").isEmpty, !string("terminalId").isEmpty, !string("statusKey").isEmpty,
              let ts = info["ts"] as? Int else { return nil }
        let written = action == .reply || action == .input
        if written, text?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true { return nil }
        let shown: (dialog: String, option: String?)?
        switch action {
        case .allow:
            shown = AgentAlertDialog(userInfo: info).map { ($0.id, $0.allowKey) }
        case .always:
            guard let dialog = AgentAlertDialog(userInfo: info),
                  let option = AgentAnswerAction.option(in: identifier) else { return nil }
            shown = (dialog.id, option)
        case .pick, .input:
            guard let dialog = AgentAlertChoices.dialogId(in: info),
                  let option = AgentAnswerAction.option(in: identifier) else { return nil }
            shown = (dialog, option)
        case .deny:
            shown = AgentAlertDialog(userInfo: info).map { ($0.id, nil) }
        case .reply:
            shown = nil
        }
        serverId = (info["serverId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        project = string("project")
        projectLabel = string("projectLabel")
        terminal = string("terminal")
        terminalId = string("terminalId")
        key = string("statusKey")
        self.ts = ts
        self.action = action
        self.text = written ? text : nil
        dialog = shown?.dialog
        option = shown?.option
    }

    /// Allow, Deny or "Don't ask again" from the Live Activity, for the prompt its
    /// first agent waits on.
    init(_ intent: LiveAnswerIntent) {
        serverId = intent.serverId.isEmpty ? nil : intent.serverId
        project = intent.project
        projectLabel = intent.projectLabel
        terminal = intent.terminal
        terminalId = intent.terminalId
        key = intent.key
        ts = intent.ts
        action = AgentAnswerAction(rawValue: intent.action) ?? (intent.allow ? .allow : .deny)
        text = nil
        dialog = intent.dialog
        option = action == .deny ? nil : intent.option
    }

    /// An option pressed on the Agents widget.
    init(_ answer: AgentWidgetAnswer) {
        serverId = answer.macId
        project = answer.project
        projectLabel = answer.title
        terminal = answer.title
        terminalId = answer.terminalId
        key = answer.key
        ts = answer.ts
        action = answer.action
        text = nil
        dialog = answer.dialog
        option = answer.action == .deny ? nil : answer.option
    }

    /// A reply to a finished turn, from Catch up.
    init(to item: CatchUpItem, server: String, text: String) {
        serverId = server
        project = item.reply.project
        projectLabel = item.reply.project
        terminal = item.reply.row.title
        terminalId = item.reply.terminal
        key = item.reply.row.id
        ts = item.ts
        action = .reply
        self.text = text
        dialog = nil
        option = nil
    }

    /// "continue", to an agent stopped on a problem.
    init(carryOn row: ProjectAgentRow, project: String, terminal: String, ts: Int) {
        serverId = nil
        self.project = project
        projectLabel = project
        self.terminal = row.title
        terminalId = terminal
        key = row.id
        self.ts = ts
        action = .reply
        text = ConversationNoticeView.carryOn
        dialog = nil
        option = nil
    }

    var title: String { projectLabel.isEmpty ? project : projectLabel }
}
