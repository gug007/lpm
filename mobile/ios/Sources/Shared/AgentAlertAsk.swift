import Foundation
import UserNotifications

/// An automation's question, as its "Waiting for your answer" alert carries it
/// (PROTOCOL.md, Answering an automation's question from a notification): one
/// question that a press or a few words answer. The service extension shows it
/// as buttons made for this alert and copies what an answer needs into
/// `userInfo`; a press sends `answerJobQuestion`.
struct AgentAlertAsk: Equatable {
    enum Kind: String {
        case confirm, choice, text
    }

    let id: String
    let question: String
    let kind: Kind
    let text: String
    let yes: String
    let no: String
    let options: [String]
    let other: Bool

    /// The `actions` entry an alert offers its buttons with.
    static let action = "answerJob"
    static let yesAction = "lpm.ask.yes"
    static let noAction = "lpm.ask.no"
    static let pickAction = "lpm.ask.pick."
    static let textAction = "lpm.ask.text"

    private enum Key {
        static let id = "askId"
        static let question = "askQuestion"
        static let kind = "askType"
        static let options = "askOptions"
    }

    init?(payload value: Any?) {
        guard let ask = value as? [String: Any],
              let id = ask["id"] as? String, !id.isEmpty,
              let question = ask["question"] as? String, !question.isEmpty,
              let kind = (ask["type"] as? String).flatMap(Kind.init(rawValue:))
        else { return nil }
        let options = (ask["options"] as? [String] ?? []).filter { !$0.isEmpty }
        if kind == .choice, options.isEmpty { return nil }
        self.id = id
        self.question = question
        self.kind = kind
        self.options = options
        text = ask["text"] as? String ?? ""
        yes = (ask["yes"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Yes"
        no = (ask["no"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "No"
        other = ask["other"] as? Bool ?? false
    }

    /// Whether a notification button is one of a question's.
    static func isAnswer(_ identifier: String) -> Bool {
        [yesAction, noAction, textAction].contains(identifier) || identifier.hasPrefix(pickAction)
    }

    /// The buttons that answer it, made for this alert alone. Nil when the alert
    /// doesn't offer them.
    func category(offering actions: [String]) -> UNNotificationCategory? {
        guard actions.contains(Self.action) else { return nil }
        let buttons: [UNNotificationAction]
        switch kind {
        case .confirm:
            buttons = [UNNotificationAction(identifier: Self.yesAction, title: yes, options: [.authenticationRequired]),
                       UNNotificationAction(identifier: Self.noAction, title: no, options: [.authenticationRequired])]
        case .choice:
            let picks = options.enumerated().map {
                UNNotificationAction(identifier: Self.pickAction + String($0.offset), title: $0.element,
                                     options: [.authenticationRequired])
            }
            buttons = other ? picks + [written("Something else…")] : picks
        case .text:
            buttons = [written("Write an answer…")]
        }
        return UNNotificationCategory(identifier: AlertCategories.prefix + "ask." + id, actions: buttons,
                                      intentIdentifiers: [])
    }

    private func written(_ title: String) -> UNTextInputNotificationAction {
        UNTextInputNotificationAction(identifier: Self.textAction, title: title, options: [.authenticationRequired],
                                      icon: UNNotificationActionIcon(systemImageName: "square.and.pencil"),
                                      textInputButtonTitle: "Send", textInputPlaceholder: "Answer…")
    }

    func carry(into info: inout [AnyHashable: Any]) {
        info[Key.id] = id
        info[Key.question] = question
        info[Key.kind] = kind.rawValue
        info[Key.options] = options
    }

    /// The question a notification carries.
    static func id(in info: [AnyHashable: Any]) -> String? {
        (info[Key.id] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    /// What a press on one of its buttons answers, as `answerJobQuestion` takes
    /// it: true or false, the picked option's label, or the words written. Nil
    /// for a press that answers nothing.
    static func answer(userInfo info: [AnyHashable: Any], action: String,
                       text: String?) -> (askId: String, answers: [String: Any])? {
        guard let id = info[Key.id] as? String, !id.isEmpty,
              let question = info[Key.question] as? String, !question.isEmpty,
              let kind = (info[Key.kind] as? String).flatMap(Kind.init(rawValue:))
        else { return nil }
        let options = info[Key.options] as? [String] ?? []
        let answer: Any
        switch action {
        case yesAction where kind == .confirm:
            answer = true
        case noAction where kind == .confirm:
            answer = false
        case textAction where kind != .confirm:
            let words = text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            guard !words.isEmpty else { return nil }
            answer = kind == .choice ? [words] : words
        default:
            guard kind == .choice, action.hasPrefix(pickAction),
                  let i = Int(action.dropFirst(pickAction.count)), options.indices.contains(i)
            else { return nil }
            answer = [options[i]]
        }
        return (id, [question: answer])
    }
}
