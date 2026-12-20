import Foundation
import UserNotifications

/// The answers a notification can send back to the agent it is about, as the Mac
/// offers them in the alert's `actions` (PROTOCOL.md, Answering from a
/// notification), and the notification category that shows each set. A
/// question's buttons are made for each alert (`AgentAlertChoices`), and their
/// identifiers end with the key of the choice or text box they answer.
enum AgentAnswerAction: String, CaseIterable, Codable {
    case allow, deny, reply, pick, input
    /// The yes that stops the same question coming back, as the alert's
    /// `dialog.always` names it.
    case always

    static let permissionCategory = "lpm.agent.permission"
    static let replyCategory = "lpm.agent.reply"

    var identifier: String { "lpm.answer.\(rawValue)" }

    /// A question's button: this answer, for the choice or text box `option` names.
    func identifier(option: String) -> String { "\(identifier).\(option)" }

    init?(identifier: String) {
        guard let action = Self.allCases.first(where: {
            identifier == $0.identifier || identifier.hasPrefix($0.identifier + ".")
        }) else { return nil }
        self = action
    }

    /// The key of the choice or text box a question's button answers.
    static func option(in identifier: String) -> String? {
        for action in [pick, input, always] where identifier.hasPrefix(action.identifier + ".") {
            let option = String(identifier.dropFirst(action.identifier.count + 1))
            return option.isEmpty ? nil : option
        }
        return nil
    }

    static var allowButton: UNNotificationAction {
        UNNotificationAction(identifier: allow.identifier, title: "Allow", options: [.authenticationRequired],
                             icon: UNNotificationActionIcon(systemImageName: "checkmark"))
    }

    /// "Don't ask again for `npm test` commands", for the choice `option` names:
    /// named as the agent words it, so it says how far it goes.
    static func alwaysButton(_ title: String, option: String) -> UNNotificationAction {
        UNNotificationAction(identifier: always.identifier(option: option), title: title,
                             options: [.authenticationRequired],
                             icon: UNNotificationActionIcon(systemImageName: "checkmark.circle"))
    }

    static var denyButton: UNNotificationAction {
        UNNotificationAction(identifier: deny.identifier, title: "Deny", options: [.authenticationRequired, .destructive],
                             icon: UNNotificationActionIcon(systemImageName: "xmark"))
    }

    /// The category for the actions a payload offers; nil shows the plain notification.
    static func category(for actions: [String]) -> String? {
        let offered = Set(actions.compactMap(AgentAnswerAction.init(rawValue:)))
        if offered.isSuperset(of: [.allow, .deny]) { return permissionCategory }
        if offered.contains(.reply) { return replyCategory }
        return nil
    }
}
