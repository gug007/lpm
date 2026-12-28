import Foundation

/// Demo handlers for the dialog a waiting agent shows (`agentDialog`) and a pick
/// from it (`answerAgent` with `action: "pick"`), a form action (`"form"`), or
/// an answer written in its text box (`"input"`). The storefront Claude tab ends
/// its sample run asking whether to update the cart badge; answered here, it
/// replies in the terminal as it does to a typed prompt, or on a yes asks its
/// form of questions about the badge first. An agent that needs a yes to go on asks
/// as DemoApprovals.swift has it.
extension DemoServer {
    private static let dialogTerminal = "demo-storefront-claude"

    private static let cartBadge = AgentDialog(
        id: "demo-cart-badge",
        question: "Update the cart badge to match the new checkout flow?",
        details: [],
        options: [
            AgentDialogOption(key: "1", label: "Yes, update it", description: "Show the step count in the badge",
                              typed: false, selected: true),
            AgentDialogOption(key: "2", label: "Not now", description: "", typed: false),
            AgentDialogOption(key: "3", label: "Type something.", description: "", typed: true, input: true,
                              text: ""),
        ])

    func registerAgentDialogHandlers() {
        register("agentDialog") { [weak self] o in
            guard let self else { return }
            let project = o["project"] as? String ?? ""
            let terminal = o["terminalId"] as? String ?? ""
            var reply: [String: Any] = ["t": "agentDialog", "project": project, "terminalId": terminal,
                                        "dialog": NSNull()]
            if let waiting = self.waitingStatus(project: project, terminal: terminal) {
                reply["key"] = waiting.key
                reply["ts"] = waiting.timestamp
                if let dialog = self.demoDialog(terminal: terminal, key: waiting.key) {
                    reply["dialog"] = Self.json(dialog)
                }
            }
            self.push(reply)
        }
    }

    func answerDemoDialog(_ o: [String: Any]) {
        let terminal = o["terminalId"] as? String ?? ""
        let option = o["option"] as? String ?? ""
        var reply: [String: Any] = ["t": "answerAgent", "ok": true]
        reply["reqId"] = o["reqId"]
        let shown = shownDialog(o)
        if let error = shown.error ?? (shown.dialog?.options.contains { $0.key == option } == true ? nil
                                       : "That choice isn't one the question offers.") {
            reply["ok"] = false
            reply["error"] = error
        }
        pushAfter(0.3) { [weak self] in
            guard let self else { return nil }
            guard reply["ok"] as? Bool == true else { return reply }
            if var form = self.world.askForms[terminal] {
                let outcome = form.pick(option)
                self.world.askForms[terminal] = form
                self.endDemoForm(terminal, outcome)
                return reply
            }
            if let approval = self.world.approvals[terminal] {
                self.demoApprove(terminal, approval, option: option)
                return reply
            }
            self.world.answeredDialogs.insert(terminal)
            let typed = shown.dialog?.options.first { $0.key == option }?.typed ?? false
            if option == "1" {
                self.claudeRespond(terminal, said: "A few questions about the badge first.", asking: DemoAskForm())
            } else if !typed {
                self.claudeRespond(terminal)
            }
            return reply
        }
    }

    /// An answer written in the question's text box, which Claude takes as told.
    func answerDemoInput(_ o: [String: Any]) {
        let terminal = o["terminalId"] as? String ?? ""
        let text = (o["text"] as? String ?? "").components(separatedBy: .newlines).joined(separator: " ")
            .trimmingCharacters(in: .whitespaces)
        var reply: [String: Any] = ["t": "answerAgent", "ok": true]
        reply["reqId"] = o["reqId"]
        let shown = shownDialog(o)
        if let error = shown.error ?? Self.inputError(shown.dialog, o, text: text) {
            reply["ok"] = false
            reply["error"] = error
        }
        pushAfter(0.3) { [weak self] in
            guard let self else { return nil }
            guard reply["ok"] as? Bool == true else { return reply }
            if let approval = self.world.approvals[terminal] {
                self.demoApprove(terminal, approval, option: o["option"] as? String ?? "", said: text,
                                 approve: o["approve"] as? Bool ?? false)
                return reply
            }
            self.world.answeredDialogs.insert(terminal)
            self.claudeRespond(terminal, said: "Got it — I'll update the cart badge your way: \(text)")
            return reply
        }
    }

    private static func inputError(_ dialog: AgentDialog?, _ o: [String: Any], text: String) -> String? {
        guard let box = dialog?.options.first(where: { $0.key == o["option"] as? String && ($0.input || $0.amends) })
        else {
            return "That choice takes no text."
        }
        if o["approve"] as? Bool == true && !box.approves { return "That answer can't approve anything." }
        if AskWords.isTooLong(text) { return AskWords.tooLong }
        return text.isEmpty && box.checked == nil ? "Write an answer first." : nil
    }

    /// A form action: the keys Claude Code takes for a tab, the next question, the
    /// highlight, the note or cancel, done on the form on screen.
    func answerDemoForm(_ o: [String: Any]) {
        let terminal = o["terminalId"] as? String ?? ""
        var reply: [String: Any] = ["t": "answerAgent", "ok": true]
        reply["reqId"] = o["reqId"]
        let error = shownDialog(o).error
        pushAfter(0.2) { [weak self] in
            guard let self else { return nil }
            if let error {
                reply["ok"] = false
                reply["error"] = error
                return reply
            }
            let action = o["form"] as? [String: Any] ?? [:]
            guard var form = self.world.askForms[terminal] else {
                if action["kind"] as? String == "cancel" {
                    self.world.answeredDialogs.insert(terminal)
                    self.endDemoForm(terminal, .cancelled)
                }
                return reply
            }
            let outcome = form.act(action)
            if case .refused(let why) = outcome {
                reply["ok"] = false
                reply["error"] = why
                return reply
            }
            self.world.askForms[terminal] = form
            self.endDemoForm(terminal, outcome)
            return reply
        }
    }

    private func endDemoForm(_ terminal: String, _ outcome: DemoAskForm.Outcome) {
        switch outcome {
        case .submitted:
            claudeRespond(terminal, said: world.askForms[terminal]?.summary)
        case .cancelled:
            claudeRespond(terminal, said: "No problem — I'll leave the cart badge as it is.")
        case .moved, .refused:
            break
        }
    }

    /// The dialog an answer was made on, as the terminal still shows it, or why it can't be answered.
    private func shownDialog(_ o: [String: Any]) -> (dialog: AgentDialog?, error: String?) {
        let terminal = o["terminalId"] as? String ?? ""
        let waiting = waitingStatus(project: o["project"] as? String ?? "", terminal: terminal)
        let shown = waiting.flatMap { demoDialog(terminal: terminal, key: $0.key) }
        if waiting?.key != o["key"] as? String || waiting?.timestamp != o["ts"] as? Int || shown == nil {
            return (nil, "This prompt was already answered.")
        }
        if shown?.id != o["dialog"] as? String {
            return (nil, "The question changed. Check it again before answering.")
        }
        return (shown, nil)
    }

    /// The question the tab's agent waits on, if it asks one.
    func demoQuestion(terminal: String, project: String) -> AgentDialog? {
        waitingStatus(project: project, terminal: terminal).flatMap { demoDialog(terminal: terminal, key: $0.key) }
    }

    private func waitingStatus(project: String, terminal: String) -> DemoWorld.Status? {
        guard let idx = world.projectIndex(project) else { return nil }
        return world.projects[idx].status.first { $0.paneID == terminal && $0.value == "Waiting" }
    }

    private func demoDialog(terminal: String, key: String) -> AgentDialog? {
        guard key.hasPrefix("claude_code_") else { return nil }
        if let approval = world.approvals[terminal] { return Self.approvalDialog(approval) }
        guard terminal == Self.dialogTerminal else { return nil }
        if let form = world.askForms[terminal] { return form.dialog }
        return world.answeredDialogs.contains(terminal) ? nil : Self.cartBadge
    }

    private static func json(_ dialog: AgentDialog) -> [String: Any] {
        var o: [String: Any] = [
            "id": dialog.id, "question": dialog.question, "details": dialog.details,
            "options": dialog.options.map { option in
                var o: [String: Any] = ["key": option.key, "label": option.label,
                                        "description": option.description, "typed": option.typed]
                if option.chosen { o["chosen"] = true }
                if option.selected { o["selected"] = true }
                if option.input { o["input"] = true }
                if let text = option.text { o["text"] = text }
                if option.approves { o["approves"] = true }
                if option.chat { o["chat"] = true }
                if option.amends { o["amends"] = true }
                return o
            },
        ]
        if let tabs = dialog.tabs {
            o["tabs"] = tabs.map { ["label": $0.label, "done": $0.done, "current": $0.current] as [String: Any] }
        }
        if let preview = dialog.preview { o["preview"] = preview }
        if let note = dialog.note { o["note"] = note }
        if let place = dialog.place { o["place"] = place }
        return o
    }
}
