import Foundation
import UserNotifications

/// A question's choices, as a `Waiting` alert carries them (PROTOCOL.md,
/// Answering from a notification): the question, the lines about it, the
/// choices one press answers and the text box an answer can be written in. The
/// service extension shows them as buttons made for this alert and copies the
/// dialog's id into `userInfo`; a press sends it back with the choice's key.
struct AgentAlertChoices: Equatable {
    struct Choice: Equatable {
        let key: String
        let label: String
        let description: String
    }

    let id: String
    let question: String
    let details: [String]
    let choices: [Choice]
    let inputKey: String?
    let input: String

    private static let dialogIdKey = "dialogId"

    init?(payload value: Any?) {
        guard let dialog = value as? [String: Any],
              let id = dialog["id"] as? String, !id.isEmpty,
              let raw = dialog["choices"] as? [[String: Any]]
        else { return nil }
        let choices = raw.compactMap { choice -> Choice? in
            guard let key = choice["key"] as? String, !key.isEmpty,
                  let label = choice["label"] as? String, !label.isEmpty
            else { return nil }
            return Choice(key: key, label: label, description: choice["description"] as? String ?? "")
        }
        guard !choices.isEmpty else { return nil }
        self.id = id
        self.choices = choices
        question = dialog["question"] as? String ?? ""
        details = (dialog["details"] as? [String] ?? []).filter { !$0.isEmpty }
        inputKey = (dialog["inputKey"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        input = dialog["input"] as? String ?? ""
    }

    /// The dialog a question's notification showed, for its buttons' answers.
    static func dialogId(in userInfo: [AnyHashable: Any]) -> String? {
        (userInfo[dialogIdKey] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    func carry(into info: inout [AnyHashable: Any]) {
        info[Self.dialogIdKey] = id
    }

    /// "Claude — Which color do you prefer?"
    func headline(terminal: String) -> String {
        let asked = question.isEmpty ? "Agent is waiting for you" : question
        return terminal.isEmpty ? asked : "\(terminal) — \(asked)"
    }

    /// The lines about the question, then each choice with what it means.
    var body: String {
        let lines = choices.map { $0.description.isEmpty ? $0.label : "\($0.label): \($0.description)" }
        return (details + lines).joined(separator: "\n")
    }

    /// "Type something…": the text box's button, named as the agent names it.
    var inputTitle: String {
        var name = input.trimmingCharacters(in: .whitespaces)
        while name.hasSuffix(".") || name.hasSuffix("…") { name.removeLast() }
        return (name.isEmpty ? "Answer in words" : name) + "…"
    }

    /// The buttons for the answers `actions` offers, made for this alert alone:
    /// its dialog's id names the set, so two questions never share one. Nil when
    /// it offers none.
    func category(offering actions: [String]) -> UNNotificationCategory? {
        var buttons: [UNNotificationAction] = []
        if actions.contains(AgentAnswerAction.pick.rawValue) {
            buttons += choices.map {
                UNNotificationAction(identifier: AgentAnswerAction.pick.identifier(option: $0.key),
                                     title: $0.label, options: [.authenticationRequired])
            }
        }
        if actions.contains(AgentAnswerAction.input.rawValue), let inputKey {
            buttons.append(UNTextInputNotificationAction(
                identifier: AgentAnswerAction.input.identifier(option: inputKey), title: inputTitle,
                options: [.authenticationRequired],
                icon: UNNotificationActionIcon(systemImageName: "square.and.pencil"),
                textInputButtonTitle: "Send", textInputPlaceholder: "Answer…"))
        }
        guard !buttons.isEmpty else { return nil }
        return UNNotificationCategory(identifier: AlertCategories.prefix + id, actions: buttons, intentIdentifiers: [])
    }
}
