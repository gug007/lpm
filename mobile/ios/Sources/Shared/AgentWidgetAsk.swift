import Foundation

/// What a waiting agent asks, with the answers one press gives, as the large Agents
/// widget shows it under the agent's row: a question's choices, or Allow and Deny for a
/// permission prompt. It comes from the Waiting alert's `dialog` (PROTOCOL.md,
/// Answering from a notification) or, while the app is open, from the dialog the Mac
/// read off the terminal, under the rules an alert's buttons follow.
struct AgentWidgetAsk: Codable, Equatable {
    struct Option: Codable, Equatable, Identifiable {
        var action: AgentAnswerAction
        /// The choice it picks; for Allow, the one highlighted when it was read.
        var key: String
        var label: String

        var id: String { action.rawValue + key }
    }

    /// The text box an answer can be written in, and its button's name.
    struct Input: Codable, Equatable {
        var key: String
        var title: String
    }

    /// The dialog's id: the Mac takes an answer only while that dialog is on screen.
    var id: String
    /// The report it answers, as the Mac stamped it.
    var ts: Int
    var question: String
    /// The lines about it: the command, the file.
    var details: String
    var options: [Option]
    /// It can also be answered in words, which a widget has no field for.
    var written: Bool
    /// The box for those words, for the Watch, which has a field.
    var input: Input? = nil
    /// Why the last answer didn't land.
    var error: String?

    /// The most choices a question is answered from here with, as in its alert.
    static let maxOptions = 6

    /// What an agent status push asks. Nil when its alert offers no buttons.
    init?(push payload: [String: Any]) {
        guard payload["status"] as? String == "Waiting",
              let ts = (payload["ts"] as? NSNumber)?.intValue else { return nil }
        let offered = Set((payload["actions"] as? [String] ?? []).compactMap(AgentAnswerAction.init(rawValue:)))
        if offered.isSuperset(of: [.allow, .deny]), let dialog = AgentAlertDialog(payload: payload["dialog"]) {
            self.init(dialog, ts: ts)
            if !offered.contains(.input) { input = nil }
        } else if offered.contains(.pick), let dialog = AgentAlertChoices(payload: payload["dialog"]) {
            self.init(id: dialog.id, ts: ts, question: dialog.question, details: dialog.details.joined(separator: "\n"),
                      options: dialog.choices.map { Option(action: .pick, key: $0.key, label: $0.label) },
                      written: dialog.inputKey != nil)
            if offered.contains(.input) { input = dialog.inputKey.map { Input(key: $0, title: dialog.inputTitle) } }
        } else {
            return nil
        }
    }

    /// A permission prompt, as its alert or a Live Activity update carries it.
    init(_ dialog: AgentAlertDialog, ts: Int) {
        id = dialog.id
        self.ts = ts
        question = dialog.question
        details = dialog.body
        options = [Option(action: .allow, key: dialog.allowKey, label: "Allow"),
                   Option(action: .deny, key: "", label: "Deny")]
        if let always = dialog.always {
            options.append(Option(action: .always, key: always.key, label: always.label))
        }
        written = dialog.inputKey != nil
        input = dialog.inputKey.map { Input(key: $0, title: dialog.inputTitle) }
    }

    init(id: String, ts: Int, question: String, details: String = "", options: [Option], written: Bool = false) {
        self.id = id
        self.ts = ts
        self.question = question
        self.details = details
        self.options = options
        self.written = written
    }
}
