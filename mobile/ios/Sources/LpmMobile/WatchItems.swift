import UserNotifications

/// Who needs you, as lpm Link on the Watch lists it: the notifications on this
/// iPhone that one of their buttons answers, each with those buttons exactly as
/// the notification shows them, and the agents that wait without one. Prompts and
/// questions come before finished turns, newest first within each. A notification
/// that was answered or that the Mac withdrew is gone from here too.
enum WatchItems {
    struct Shown {
        let id: String
        let content: UNNotificationContent
        let date: Date
        var demo = false
    }

    /// The notifications showing, and in Demo Mode the demo Mac's alerts.
    @MainActor
    static func current(adding demo: [WatchDemoItems.Alert] = [], agents: WatchAgents) async -> [WatchItem] {
        let center = UNUserNotificationCenter.current()
        let delivered = await center.deliveredNotifications()
        let categories = await center.notificationCategories()
        let shown = delivered.map { Shown(id: $0.request.identifier, content: $0.request.content, date: $0.date) }
        return items(shown + demo.map(\.shown), categories: categories.union(demo.compactMap(\.category)),
                     agents: agents)
    }

    static func items(_ shown: [Shown], categories: Set<UNNotificationCategory>) -> [WatchItem] {
        let byId = Dictionary(categories.map { ($0.identifier, $0) }, uniquingKeysWith: { first, _ in first })
        return ordered(shown.compactMap { note in
            let content = note.content
            guard let category = byId[content.categoryIdentifier] else { return nil }
            let tellsInstead = AgentAlertDialog(userInfo: content.userInfo) != nil
            let actions = category.actions.filter { answers($0.identifier) }
            guard !actions.isEmpty else { return nil }
            let buttons = actions.map { button($0, tellsInstead: tellsInstead) }
            return item(note, kind: kind(of: actions.map(\.identifier)), buttons: buttons)
        })
    }

    /// A button that answers on the Mac, not one that opens the app.
    static func answers(_ identifier: String) -> Bool {
        AgentAnswerAction(identifier: identifier) != nil || AgentAlertAsk.isAnswer(identifier)
    }

    static func kind(of actions: [String]) -> WatchKind {
        let answers = actions.compactMap(AgentAnswerAction.init(identifier:))
        if answers.contains(.allow) { return .permission }
        if answers.contains(.reply) { return .finished }
        return .question
    }

    /// The line of a permission prompt that is a command: Codex's `$ …`, or
    /// what follows Claude's "Bash command" and its description.
    static func code(in details: [String]) -> Int? {
        if let line = details.firstIndex(where: { $0.hasPrefix("$ ") }) { return line }
        guard details.first?.hasSuffix(" command") == true,
              case let line = AgentAskDetails(details).about.count - 1, line > 0
        else { return nil }
        return line
    }

    /// The notification's words, taken apart: the NSE leads its subtitle with
    /// "Claude — " and puts what the question is about in the body. An
    /// automation's question is its body, and a finished turn's subtitle ends
    /// with its changes.
    private static func item(_ note: Shown, kind: WatchKind, buttons: [WatchButton]) -> WatchItem {
        let content = note.content
        let from = content.userInfo["terminal"] as? String ?? ""
        let lines = content.body.split(separator: "\n").map(String.init)
        let subtitle = unprefixed(content.subtitle, by: from)
        var headline: String
        var details: [String] = []
        if buttons.contains(where: { AgentAlertAsk.isAnswer($0.id) }) {
            headline = content.body
        } else if kind == .finished {
            let parts = unprefixed(subtitle.isEmpty ? content.body : subtitle, by: from).components(separatedBy: " · ")
            headline = subtitle.isEmpty ? parts[0] : content.body
            details = Array(parts.dropFirst())
        } else if subtitle.isEmpty {
            headline = unprefixed(content.body, by: from)
        } else {
            headline = subtitle
            details = lines.filter { line in !buttons.contains { $0.title == line } }
        }
        if headline.isEmpty { headline = "Waiting for you" }
        return WatchItem(id: note.id, kind: kind, title: content.title, from: from, headline: headline,
                         details: details, code: kind == .permission ? code(in: details) : nil,
                         date: note.date, buttons: buttons, demo: note.demo ? true : nil,
                         asked: kind == .finished ? nil : asked(content.userInfo))
    }

    /// The question a notification asks, as its buttons answer it.
    static func asked(_ info: [AnyHashable: Any]) -> WatchQuestion {
        WatchQuestion(dialog: AgentAlertChoices.dialogId(in: info) ?? AgentAlertAsk.id(in: info),
                      ts: info["ts"] as? Int)
    }

    /// Whether what the Watch showed, `asked`, isn't what's asked `now`. An older Watch doesn't say.
    static func changed(_ asked: WatchQuestion?, now: WatchQuestion) -> Bool {
        asked.map { $0 != now } ?? false
    }

    private static func unprefixed(_ text: String, by from: String) -> String {
        let prefix = "\(from) — "
        return !from.isEmpty && text.hasPrefix(prefix) ? String(text.dropFirst(prefix.count)) : text
    }

    private static func button(_ action: UNNotificationAction, tellsInstead: Bool) -> WatchButton {
        let field = action as? UNTextInputNotificationAction
        var suggestions: [String] = []
        if action.identifier == AgentAnswerAction.reply.identifier {
            suggestions = WatchSuggestions.reply
        } else if tellsInstead, AgentAnswerAction(identifier: action.identifier) == .input {
            suggestions = WatchSuggestions.instead
        }
        return WatchButton(id: action.identifier, title: action.title, written: field != nil,
                           destructive: action.options.contains(.destructive),
                           placeholder: field?.textInputPlaceholder ?? "", suggestions: suggestions)
    }
}
