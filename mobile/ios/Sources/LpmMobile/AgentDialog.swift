import Foundation

/// One choice of a dialog an agent waits on, picked by typing its `key`.
struct AgentDialogOption: Identifiable, Equatable {
    let key: String
    var label: String
    var description: String
    /// Picking it doesn't answer: a text box, or "Chat about this".
    var typed: Bool
    /// In a pick-many question, whether its box is ticked; nil elsewhere.
    var checked: Bool? = nil
    /// In a form, the answer its question already has.
    var chosen = false
    /// Highlighted: what Enter picks, and whose preview shows.
    var selected = false
    /// A text box, answered with what's written in it (PROTOCOL.md, Answering in words).
    var input = false
    /// What the box holds now, typed in the terminal; "" for nothing.
    var text: String? = nil
    /// The box's text can also go with a yes: a plan approved with feedback.
    var approves = false
    /// "Chat about this": ends the question, to talk it over in a reply.
    var chat = false
    /// A permission prompt's yes or no that Tab opens a text box on, to answer
    /// with words for the agent (amendBox). With `input`, that box.
    var amends = false

    var id: String { key }
    /// Picking it ticks or clears its box rather than answering.
    var toggles: Bool { checked != nil && !typed }
    /// The key a pick-many question's `submit` types: Tab, shown as ⇥.
    static let submitKey = "\t"
    /// It has a box in a pick-many question: one that toggles, or a text box whose text ticks it.
    var boxed: Bool { checked != nil && (!typed || input) }
    /// Picking it says no to what the agent asked.
    var refuses: Bool {
        Self.refusal.firstMatch(in: label, range: NSRange(label.startIndex..., in: label)) != nil
    }
    private static let refusal = try! NSRegularExpression(pattern: #"^(?:no|deny)\b"#, options: .caseInsensitive)

    /// The box Tab opens on an answer that `amends`: the yes with what to do next,
    /// or the no with what to do instead. The desktop's amendBox.
    func amendBox(agent: String) -> AgentDialogOption {
        var box = self
        box.label = refuses ? "No, and tell \(agent) what to do differently" : "Yes, and tell \(agent) what to do next"
        box.description = ""
        box.typed = true
        box.input = true
        box.text = ""
        return box
    }
}

/// One of a question form's tabs: a question, or the last one, Submit.
struct AgentDialogTab: Equatable {
    let label: String
    /// A question answered; Submit always is.
    let done: Bool
    /// The tab on screen now.
    let current: Bool
}

/// The choice an agent's CLI draws at the bottom of its terminal — a permission
/// prompt, a plan to approve, a question form — as the Mac read it off the
/// screen (PROTOCOL.md, Answering a dialog in the app).
struct AgentDialog: Equatable {
    /// Changes when the question or its choices do, or a form's tab, not when the
    /// highlight moves.
    let id: String
    let question: String
    let details: [String]
    let options: [AgentDialogOption]
    /// The rest of what it is about, past `details`, for a card with room for it:
    /// an MCP tool's description under its name.
    var more: [String] = []
    /// What Claude says about the call under its last dashed rule, above the
    /// question (a command's warning, an MCP tool's description), for a card that
    /// shows the call itself in place of `details`.
    var remarks: [String] = []
    /// What the agent has to say before it goes on, rather than a question about a
    /// call it waits on.
    var notice = false
    /// An MCP server's form, in place of options: `question` is its message.
    var mcpForm: McpForm? = nil
    /// A pick-many question's way on: "Submit", or "Next" when another question follows.
    var submit: AgentDialogOption? = nil
    /// A form's questions, then Submit (PROTOCOL.md, A question form).
    var tabs: [AgentDialogTab]? = nil
    /// The rows of the preview drawn beside the options: the highlighted option's.
    var preview: [String]? = nil
    /// The note the question takes with its answer, "" before one is written; nil
    /// when it takes none.
    var note: String? = nil
    /// How many rows of its start the terminal has no room to draw; 0 for none.
    var folded = 0
    /// How many of its answers the terminal has no room to draw; 0 for none.
    var unlisted = 0
    /// Asked beside the agent's message box, which still takes messages: Claude's
    /// sandbox, whether to let a command reach a site or a folder.
    var aside = false
    /// Which of several approvals waiting one after another it is, "1 of 3"; nil when only one waits.
    var place: String? = nil

    /// The boxes Tab opens on its answers that `amends`, in their order.
    func amendBoxes(agent: String) -> [AgentDialogOption] {
        options.filter(\.amends).map { $0.amendBox(agent: agent) }
    }

    /// Whether answering `option` ends the question: a ticked box doesn't, and a
    /// form's answers move on to its next question, until Submit's. "Chat about
    /// this" ends it whole.
    func ends(_ option: AgentDialogOption) -> Bool {
        option.chat || (!option.boxed && (tabs.map { $0.last?.current == true } ?? true))
    }
}

/// What a form's controls do: move to a tab, to the next or previous question,
/// move the highlight (and with it the preview), write the note, or cancel.
enum AgentDialogFormAction: Equatable {
    case tab(Int)
    case step(Int)
    case move(Int)
    case note(String)
    case cancel

    var wire: [String: Any] {
        switch self {
        case .tab(let to): ["kind": "tab", "to": to]
        case .step(let by): ["kind": "step", "by": by]
        case .move(let by): ["kind": "move", "by": by]
        case .note(let text): ["kind": "note", "text": text]
        case .cancel: ["kind": "cancel"]
        }
    }
}

extension AgentDialog {
    init?(_ o: [String: Any]?) {
        guard let o, let id = o["id"] as? String, !id.isEmpty else { return nil }
        let options = (o["options"] as? [[String: Any]] ?? []).compactMap(AgentDialogOption.init)
        let mcpForm = McpForm(o["mcpForm"] as? [String: Any])
        let submit = (o["submit"] as? [String: Any]).flatMap(AgentDialogOption.init)
        let unlisted = o["unlisted"] as? Int ?? 0
        guard options.count + unlisted >= 2 || submit != nil || mcpForm != nil else { return nil }
        self.id = id
        self.mcpForm = mcpForm
        more = o["more"] as? [String] ?? []
        remarks = o["remarks"] as? [String] ?? []
        notice = o["notice"] as? Bool ?? false
        question = o["question"] as? String ?? ""
        details = o["details"] as? [String] ?? []
        self.options = options
        self.submit = submit
        tabs = (o["tabs"] as? [[String: Any]]).map { $0.map(AgentDialogTab.init) }
        preview = o["preview"] as? [String]
        note = o["note"] as? String
        folded = o["folded"] as? Int ?? 0
        self.unlisted = unlisted
        aside = o["aside"] as? Bool ?? false
        place = (o["place"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }
}

extension AgentDialogTab {
    init(_ o: [String: Any]) {
        self.init(label: o["label"] as? String ?? "", done: o["done"] as? Bool ?? false,
                  current: o["current"] as? Bool ?? false)
    }
}

extension AgentDialogOption {
    init?(_ o: [String: Any]) {
        guard let key = o["key"] as? String, !key.isEmpty else { return nil }
        self.init(key: key, label: o["label"] as? String ?? "",
                  description: o["description"] as? String ?? "",
                  typed: o["typed"] as? Bool ?? false,
                  checked: o["checked"] as? Bool,
                  chosen: o["chosen"] as? Bool ?? false,
                  selected: o["selected"] as? Bool ?? false,
                  input: o["input"] as? Bool ?? false,
                  text: o["text"] as? String,
                  approves: o["approves"] as? Bool ?? false,
                  chat: o["chat"] as? Bool ?? false,
                  amends: o["amends"] as? Bool ?? false)
    }
}

/// The Mac's answer to `agentDialog`: the report waiting on a terminal (its
/// status `key` and `ts`) and the dialog its screen shows, if any, or else how
/// the screen ends.
struct AgentDialogRead: Equatable {
    let project: String
    let terminalId: String
    let key: String
    let ts: Int
    let dialog: AgentDialog?
    let screen: [String]

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        terminalId = o["terminalId"] as? String ?? ""
        key = o["key"] as? String ?? ""
        ts = o["ts"] as? Int ?? 0
        dialog = AgentDialog(o["dialog"] as? [String: Any])
        screen = o["screen"] as? [String] ?? []
    }
}
