import UserNotifications

/// Who needs you, as lpm Link on the Watch lists it: the notifications on this
/// iPhone that one of their buttons answers, newest first, each with those
/// buttons exactly as the notification shows them. A notification that was
/// answered or that the Mac withdrew is gone from here too.
enum WatchItems {
    struct Shown {
        let id: String
        let content: UNNotificationContent
        let date: Date
    }

    @MainActor
    static func current() async -> [WatchItem] {
        let center = UNUserNotificationCenter.current()
        let delivered = await center.deliveredNotifications()
        let categories = await center.notificationCategories()
        return items(delivered.map { Shown(id: $0.request.identifier, content: $0.request.content, date: $0.date) },
                     categories: categories)
    }

    static func items(_ shown: [Shown], categories: Set<UNNotificationCategory>) -> [WatchItem] {
        let byId = Dictionary(categories.map { ($0.identifier, $0) }, uniquingKeysWith: { first, _ in first })
        return shown.compactMap { note in
            let content = note.content
            guard let category = byId[content.categoryIdentifier] else { return nil }
            let tellsInstead = AgentAlertDialog(userInfo: content.userInfo) != nil
            let buttons = category.actions.filter { answers($0.identifier) }.map { action in
                button(action, tellsInstead: tellsInstead)
            }
            guard !buttons.isEmpty else { return nil }
            return WatchItem(id: note.id, title: content.title, subtitle: content.subtitle, body: content.body,
                             date: note.date, buttons: buttons)
        }
        .sorted { $0.date > $1.date }
    }

    /// A button that answers on the Mac, not one that opens the app.
    static func answers(_ identifier: String) -> Bool {
        AgentAnswerAction(identifier: identifier) != nil || AgentAlertAsk.isAnswer(identifier)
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
