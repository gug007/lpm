import Foundation

/// One choice of a dialog an agent waits on, picked by typing its `key`.
struct AgentDialogOption: Identifiable, Equatable {
    let key: String
    let label: String
    let description: String
    /// Picking it opens a text box in the terminal instead of answering.
    let typed: Bool
    /// In a pick-many question, whether its box is ticked; nil elsewhere.
    var checked: Bool? = nil

    var id: String { key }
    /// Picking it ticks or clears its box rather than answering.
    var toggles: Bool { checked != nil && !typed }
}

/// The choice an agent's CLI draws at the bottom of its terminal — a permission
/// prompt, a plan to approve, a question form — as the Mac read it off the
/// screen (PROTOCOL.md, Answering a dialog in the app).
struct AgentDialog: Equatable {
    /// Changes when the question or its choices do, not when the highlight moves.
    let id: String
    let question: String
    let details: [String]
    let options: [AgentDialogOption]
    /// A pick-many question's way on: "Submit", or "Next" when another question follows.
    var submit: AgentDialogOption? = nil
}

extension AgentDialog {
    init?(_ o: [String: Any]?) {
        guard let o, let id = o["id"] as? String, !id.isEmpty else { return nil }
        let options = (o["options"] as? [[String: Any]] ?? []).compactMap(AgentDialogOption.init)
        guard options.count >= 2 else { return nil }
        self.id = id
        question = o["question"] as? String ?? ""
        details = o["details"] as? [String] ?? []
        self.options = options
        submit = (o["submit"] as? [String: Any]).flatMap(AgentDialogOption.init)
    }
}

extension AgentDialogOption {
    init?(_ o: [String: Any]) {
        guard let key = o["key"] as? String, !key.isEmpty else { return nil }
        self.init(key: key, label: o["label"] as? String ?? "",
                  description: o["description"] as? String ?? "",
                  typed: o["typed"] as? Bool ?? false,
                  checked: o["checked"] as? Bool)
    }
}

/// The Mac's answer to `agentDialog`: the report waiting on a terminal (its
/// status `key` and `ts`) and the dialog its screen shows, if any.
struct AgentDialogRead: Equatable {
    let project: String
    let terminalId: String
    let key: String
    let ts: Int
    let dialog: AgentDialog?

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        terminalId = o["terminalId"] as? String ?? ""
        key = o["key"] as? String ?? ""
        ts = o["ts"] as? Int ?? 0
        dialog = AgentDialog(o["dialog"] as? [String: Any])
    }
}
