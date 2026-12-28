import Foundation
import UserNotifications

/// What a permission prompt's notification says Allow approves (PROTOCOL.md, a
/// `Waiting` alert's `dialog`): the question the agent asks, the lines about it
/// (the command, the file) and the highlighted choice Enter picks. The service
/// extension writes the text and copies the id and key into `userInfo`; Allow
/// and "Don't ask again" send the id back, Allow its key too.
struct AgentAlertDialog: Codable, Equatable {
    /// The yes that also stops the question coming back, and its button's name.
    struct Always: Codable, Equatable {
        let key: String
        let label: String
    }

    let id: String
    let question: String
    let details: [String]
    let allow: String
    let allowKey: String
    /// The no that takes words, to tell the agent what to do instead, and its
    /// button's name ("Tell Claude").
    var inputKey: String?
    var input = ""
    var always: Always?

    init?(payload value: Any?) {
        guard let dialog = value as? [String: Any],
              let id = dialog["id"] as? String, !id.isEmpty,
              let allowKey = dialog["allowKey"] as? String, !allowKey.isEmpty
        else { return nil }
        self.id = id
        self.allowKey = allowKey
        question = dialog["question"] as? String ?? ""
        details = (dialog["details"] as? [String] ?? []).filter { !$0.isEmpty }
        allow = dialog["allow"] as? String ?? ""
        inputKey = (dialog["inputKey"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        input = dialog["input"] as? String ?? ""
        if let always = dialog["always"] as? [String: Any], let key = always["key"] as? String, !key.isEmpty,
           let label = always["label"] as? String, !label.isEmpty {
            self.always = Always(key: key, label: label)
        }
    }

    /// As a Live Activity update carries it (`LiveSnapshot.Agent.dialog`).
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        allowKey = try c.decode(String.self, forKey: .allowKey)
        guard !id.isEmpty, !allowKey.isEmpty else {
            throw DecodingError.dataCorruptedError(forKey: .id, in: c, debugDescription: "No dialog to answer")
        }
        question = try c.decodeIfPresent(String.self, forKey: .question) ?? ""
        details = (try c.decodeIfPresent([String].self, forKey: .details) ?? []).filter { !$0.isEmpty }
        allow = try c.decodeIfPresent(String.self, forKey: .allow) ?? ""
        always = (try? c.decodeIfPresent(Always.self, forKey: .always))
            .flatMap { $0.key.isEmpty || $0.label.isEmpty ? nil : $0 }
    }

    init?(userInfo: [AnyHashable: Any]) {
        guard let id = userInfo[Key.id] as? String, !id.isEmpty,
              let allowKey = userInfo[Key.allowKey] as? String, !allowKey.isEmpty
        else { return nil }
        self.id = id
        self.allowKey = allowKey
        question = ""
        details = []
        allow = ""
    }

    func carry(into info: inout [AnyHashable: Any]) {
        info[Key.id] = id
        info[Key.allowKey] = allowKey
    }

    /// Allow and Deny, made for this alert when it offers more: "Tell Claude…"
    /// first when its no takes words, since a Watch's Double Tap presses the first
    /// button and that opens the text field rather than allowing, and "Don't ask
    /// again" last. Nil otherwise, and the fixed permission set shows.
    func category(offering actions: [String]) -> UNNotificationCategory? {
        let offered = Set(actions.compactMap(AgentAnswerAction.init(rawValue:)))
        guard offered.isSuperset(of: [.allow, .deny]) else { return nil }
        let tells = offered.contains(.input) ? inputKey : nil
        guard tells != nil || always != nil else { return nil }
        var buttons: [UNNotificationAction] = []
        if let tells {
            buttons.append(UNTextInputNotificationAction(
                identifier: AgentAnswerAction.input.identifier(option: tells),
                title: inputTitle, options: [.authenticationRequired],
                icon: UNNotificationActionIcon(systemImageName: "text.bubble"),
                textInputButtonTitle: "Send", textInputPlaceholder: "What to do instead…"))
        }
        buttons += [AgentAnswerAction.allowButton, AgentAnswerAction.denyButton]
        if let always { buttons.append(AgentAnswerAction.alwaysButton(always.label, option: always.key)) }
        return UNNotificationCategory(identifier: AlertCategories.prefix + id, actions: buttons,
                                      intentIdentifiers: [])
    }

    /// "Tell Claude…": the button that writes what to do instead.
    var inputTitle: String {
        let name = input.trimmingCharacters(in: .whitespaces)
        return (name.isEmpty ? "Tell the agent" : name) + "…"
    }

    /// "Claude — Do you want to proceed?"
    func headline(terminal: String) -> String {
        let asked = question.isEmpty ? "Agent is waiting for you" : question
        return terminal.isEmpty ? asked : "\(terminal) — \(asked)"
    }

    /// The lines about what is asked, and what Allow picks when that isn't a
    /// plain "Yes".
    var body: String { lines.joined(separator: "\n") }

    /// The Live Activity's one line, which falls back on the question when no
    /// line is about it.
    var subject: String {
        (details.isEmpty && !question.isEmpty ? [question] : AgentAskDetails(lines).about).joined(separator: " · ")
    }

    /// What goes under that line, whole.
    var kept: String { AgentAskDetails(lines).kept.joined(separator: " · ") }

    private var lines: [String] {
        var lines = details
        if !allow.isEmpty, allow.lowercased() != "yes" {
            lines.append("Allow picks “\(allow)”")
        }
        return lines
    }

    private enum Key {
        static let id = "dialogId"
        static let allowKey = "dialogAllowKey"
    }
}
