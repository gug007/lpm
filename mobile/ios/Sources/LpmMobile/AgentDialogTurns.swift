import Foundation

/// Which question is which while the screen changes around the answer being given to it.
/// The desktop's agentDialogTicks.ts and agentDialogScreen.ts.
extension AgentDialog {
    /// Whether an answer given to `shown` still goes to this one, where boxes other than
    /// `option`'s may have been ticked since, and a form's other questions answered.
    func stillAnswers(_ shown: AgentDialog, _ option: AgentDialogOption? = nil) -> Bool {
        if id == shown.id { return true }
        guard mcpForm == nil, shown.mcpForm == nil, answersSoFar != shown.answersSoFar else { return false }
        if let option, option.checked != nil,
           options.first(where: { $0.key == option.key })?.checked != option.checked { return false }
        return question == shown.question && details == shown.details && more == shown.more
            && submit?.label == shown.submit?.label
            && tabs?.map(\.label) == shown.tabs?.map(\.label) && currentTab == shown.currentTab
            && options.map(\.key) == shown.options.map(\.key) && options.map(\.label) == shown.options.map(\.label)
    }

    /// Whether both are questions of the same form.
    func sameForm(as other: AgentDialog) -> Bool {
        guard let tabs else { return false }
        return tabs.map(\.label) == other.tabs?.map(\.label)
    }

    /// The question on screen's tab.
    var currentTab: Int? { tabs?.firstIndex(where: \.current) }

    /// Whether picking `option` on a form's last step drops its answers instead of sending them.
    func cancels(_ option: AgentDialogOption) -> Bool {
        tabs?.last?.current == true && option.label.trimmingCharacters(in: .whitespaces).lowercased() == "cancel"
    }

    /// The agent asks a question of its own, which has no "No" to turn it down with, as a
    /// permission prompt or a plan has.
    var asksQuestion: Bool {
        mcpForm == nil && (tabs != nil || preview != nil
            || options.contains { $0.chat || ($0.input && !$0.approves && !$0.amends) })
    }

    /// The ticks and answered tabs a name (`id`) takes in besides the question itself.
    private var answersSoFar: [Bool?] { options.map(\.checked) + (tabs ?? []).map(\.done) }
}

extension AgentDialogRead {
    /// Names the question an answer to it is for.
    var question: String { "\(terminalId)\u{0}\(dialog?.id ?? "")" }
}

extension AgentAnswer {
    var question: String { "\(terminalId)\u{0}\(dialog ?? "\(key)\u{0}\(ts)")" }
}
