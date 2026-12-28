import Foundation

/// How an answer goes from a question's card to the Mac, and what the card shows until the
/// agent's screen says it got there.
extension AgentDialogStore {
    /// How long a pick that reached the Mac may leave its dialog on screen before
    /// the card says it didn't get through (the desktop's NO_EFFECT_MS).
    private static let noEffect: TimeInterval = 2.5
    /// A ticked box, a form's next question or its preview shows on the Mac's
    /// screen almost at once.
    private static let redraw: TimeInterval = 0.3
    /// Read once more, should the screen have drawn late.
    private static let lateRedraw: TimeInterval = 1.2
    static let unreached = "Couldn't reach your Mac. Try again."

    private func idle(_ terminal: String) -> Bool { picking[terminal] == nil && !acting.contains(terminal) }

    /// Sends an answer. One the Mac doesn't take up in time is taken back, so it can't reach
    /// the agent after its card said it didn't.
    private func send(_ answer: AgentDialogSent, typing: TimeInterval = 0, _ go: (_ reqId: String) -> Void) {
        let reqId = UUID().uuidString
        let terminal = answer.terminal
        sent[reqId] = answer
        errors[terminal] = nil
        go(reqId)
        timers.arm(reqId, seconds: patience + typing) { [weak self] in
            guard let self, let gone = self.sent.removeValue(forKey: reqId) else { return }
            self.client?.withdraw(reqId)
            self.release(terminal)
            self.errors[terminal] = Self.unreached
            gone.failed?(Self.unreached, false)
        }
    }

    private func release(_ terminal: String) {
        picking[terminal] = nil
        acting.remove(terminal)
        queued[terminal] = nil
        ticks[terminal] = nil
        words[terminal] = nil
    }

    /// Boxes ticked one right after another, and then Submit, go in their order. `own`, a
    /// pick-many question's own choice written and not added yet, goes in before Submit.
    func pick(_ option: AgentDialogOption, of read: AgentDialogRead, adding own: AskWords? = nil) {
        let terminal = read.terminalId
        guard let dialog = read.dialog else { return }
        if let own, !own.stands, AskWords.isTooLong(own.text) {
            errors[terminal] = AskWords.tooLong
            return
        }
        // Words the box holds already have nothing to add.
        let own = own.flatMap { choice in
            guard choice.stands else { return choice }
            choice.done()
            return nil
        }
        if ticks[terminal] != nil {
            if let own, ticks[terminal]?.add(writing: own.text, in: own.option) == true { words[terminal] = own }
            if ticks[terminal]?.add(option) == true { Haptics.tap() }
            return
        }
        guard idle(terminal), client != nil else { return }
        Haptics.tap()
        if let own, var row = AgentAskTicks(writing: own.text, in: own.option, of: dialog) {
            _ = row.add(option)
            ticks[terminal] = row
            words[terminal] = own
            return add(own, to: read)
        }
        ticks[terminal] = AgentAskTicks(option, in: dialog)
        send(option, of: read)
    }

    private func send(_ option: AgentDialogOption, of read: AgentDialogRead) {
        guard let dialog = read.dialog, let asked = AskedDialog(read), let client else { return }
        let ends = dialog.ends(option)
        let back = option.chat || dialog.cancels(option) ? own.words(read.terminalId, from: dialog) : nil
        picking[read.terminalId] = option.key
        send(AgentDialogSent(terminal: read.terminalId, asked: asked, after: ends ? .ends : .changes,
                             done: ends ? { [weak self] in self?.ended(read, handing: back) } : nil)) {
            client.pickAgentDialog(read, option: option.key, reqId: $0)
        }
    }

    /// Puts the own choice written in its box, one of the row of `ticks`.
    private func add(_ choice: AskWords, to read: AgentDialogRead) {
        guard let dialog = read.dialog, let asked = AskedDialog(read), let client else { return }
        let terminal = read.terminalId
        picking[terminal] = choice.option.key
        send(AgentDialogSent(terminal: terminal, asked: asked, after: .changes, done: { [weak self] in
            self?.own.note(choice.text, to: dialog, in: terminal)
            self?.words[terminal] = nil
            choice.done()
        }, failed: { error, _ in choice.failed(error) })) {
            client.writeAgentDialog(read, option: choice.option.key, text: choice.text, approve: false, reqId: $0)
        }
    }

    /// The tick sent before is on `read`'s screen: the next one goes, if any.
    func sendNextTick(of read: AgentDialogRead) {
        let terminal = read.terminalId
        guard let tick = ticks[terminal]?.next(in: read.dialog) else {
            ticks[terminal] = nil
            words[terminal] = nil
            return
        }
        if ticks[terminal]?.text != nil, let choice = words[terminal] {
            add(choice, to: read)
        } else {
            send(tick, of: read)
        }
    }

    /// The question is over: the words given to it go back in the message box when it was
    /// cancelled (`back`), unless something else is written there by now.
    private func ended(_ read: AgentDialogRead, handing back: String? = nil) {
        own.forget(read.terminalId)
        if let back { model?.handBack(back, terminal: read.terminalId, project: read.project) }
    }

    /// Answers with `text` in `option`'s text box, with a yes when `approve`. In a
    /// pick-many question the text ticks the box, and in a form it answers the
    /// question on screen; both leave the dialog to be read again. False when it
    /// wasn't sent.
    @discardableResult
    func write(_ option: AgentDialogOption, text: String, approve: Bool, of read: AgentDialogRead,
               then done: @escaping () -> Void,
               failed: ((_ error: String, _ refused: Bool) -> Void)? = nil) -> Bool {
        let terminal = read.terminalId
        guard let dialog = read.dialog, let asked = AskedDialog(read), inputAvailable, option.input,
              !option.amends || amendAvailable, idle(terminal), let client,
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || option.checked != nil else {
            return false
        }
        guard !AskWords.isTooLong(text) else {
            errors[terminal] = AskWords.tooLong
            return false
        }
        Haptics.tap()
        let ends = dialog.ends(option)
        picking[terminal] = option.key
        send(AgentDialogSent(terminal: terminal, asked: asked, after: ends ? .ends : .redraws, done: { [weak self] in
            if ends { self?.ended(read) } else { self?.own.note(text, to: dialog, in: terminal) }
            done()
        }, failed: failed)) {
            client.writeAgentDialog(read, option: option.key, text: text, approve: approve && option.approves,
                                    reqId: $0)
        }
        return true
    }

    /// Works a question form the way its keys do. Cancel ends it, as an answer does.
    func act(_ action: AgentDialogFormAction, on read: AgentDialogRead, done: (() -> Void)? = nil,
             failed: ((_ error: String, _ refused: Bool) -> Void)? = nil) {
        guard let dialog = read.dialog, let asked = AskedDialog(read), formAvailable, idle(read.terminalId),
              let client else { return }
        if case .note(let text) = action, AskWords.isTooLong(text) {
            errors[read.terminalId] = AskWords.noteTooLong
            return
        }
        let cancels = action == .cancel
        if cancels { Haptics.tap() }
        let back = cancels ? own.words(read.terminalId, from: dialog) : nil
        acting.insert(read.terminalId)
        send(AgentDialogSent(terminal: read.terminalId, asked: asked, after: cancels ? .ends : .redraws,
                             done: cancels ? { [weak self] in self?.ended(read, handing: back) } : done,
                             failed: failed)) {
            client.actOnAgentDialog(read, form: action, reqId: $0)
        }
    }

    /// Goes back to `answer`'s question in the form that shows another one, `now`, and
    /// answers it once it's on screen.
    func goBack(_ answer: AskReturn, from now: AgentDialogRead) {
        let terminal = now.terminalId
        guard formAvailable, idle(terminal), client != nil, let tab = answer.target.read.dialog?.currentTab else {
            return answer.failed(AskAnswerStore.changed)
        }
        returning[terminal] = answer
        act(.tab(tab), on: now, done: { [weak self] in
            self?.timers.arm("return/\(terminal)", seconds: Self.noEffect) { [weak self] in
                self?.giveUp(terminal, AskAnswerStore.changed)
            }
        }, failed: { [weak self] error, _ in self?.giveUp(terminal, error) })
    }

    /// The screen was read again: an answer waiting on its question goes once that's on it.
    func goOn(_ read: AgentDialogRead) {
        let terminal = read.terminalId
        guard let answer = returning[terminal], !sent.values.contains(where: { $0.terminal == terminal }) else { return }
        if answer.target.answers(read) {
            returning[terminal] = nil
            timers.cancel("return/\(terminal)")
            acting.remove(terminal)
            answer.go(read)
        } else if answer.target.sharesForm(with: read) {
            acting.insert(terminal)
        } else {
            giveUp(terminal, AskAnswerStore.changed)
        }
    }

    func giveUp(_ terminal: String, _ why: String) {
        guard let answer = returning.removeValue(forKey: terminal) else { return }
        timers.cancel("return/\(terminal)")
        acting.remove(terminal)
        answer.failed(why)
    }

    /// Fills in an MCP server's form the way its keys do; Accept and Decline end it.
    /// With `first` (words written in its text field and not sent yet), that goes
    /// first, and `action` once the form shows it.
    func act(_ action: McpFormAction, on read: AgentDialogRead, first: McpFormAction? = nil) {
        let terminal = read.terminalId
        guard read.dialog?.mcpForm != nil, mcpFormAvailable, idle(terminal) else { return }
        if case .text(let text) = first ?? action, AskWords.isTooLong(text) {
            errors[terminal] = AskWords.tooLong
            return
        }
        queued[terminal] = first == nil ? nil : action
        send(first ?? action, on: read)
    }

    func send(_ action: McpFormAction, on read: AgentDialogRead) {
        guard let form = read.dialog?.mcpForm, let asked = AskedDialog(read), let client else { return }
        if action.ends { Haptics.tap() }
        acting.insert(read.terminalId)
        // The agent keeps up an accepted form it can't take, with a field missing or
        // wrong, so it only counts as answered once it has gone from the screen.
        // The Mac types the keys a fifth of a second apart before it answers.
        send(AgentDialogSent(terminal: read.terminalId, asked: asked, after: action == .decline ? .ends : .redraws),
             typing: 0.25 * Double(action.keys(on: form))) {
            client.actOnMcpForm(read, action, reqId: $0)
        }
    }

    /// The Mac's word on a pick or a form action. False when `reqId` isn't one of
    /// this store's.
    func applyAnswer(reqId: String, error: String?) -> Bool {
        guard let pick = sent.removeValue(forKey: reqId) else { return false }
        let terminal = pick.terminal
        timers.cancel(reqId)
        picking[terminal] = nil
        if let error {
            Haptics.warning()
            release(terminal)
            errors[terminal] = error
            refresh(terminal)
            pick.failed?(error, true)
            return true
        }
        pick.done?()
        if pick.after == .redraws {
            acting.insert(terminal)
            redrawing.insert(terminal)
            timers.arm("\(reqId)/redraw", seconds: Self.redraw) { [weak self] in self?.refresh(terminal) }
            timers.arm("\(reqId)/late", seconds: Self.lateRedraw) { [weak self] in self?.refresh(terminal) }
            return true
        }
        acting.remove(terminal)
        answered[terminal] = pick.asked
        if pick.after == .changes {
            timers.arm("\(reqId)/redraw", seconds: Self.redraw) { [weak self] in self?.refresh(terminal) }
        }
        timers.arm("\(reqId)/refresh", seconds: Self.noEffect) { [weak self] in self?.refresh(terminal) }
        timers.arm("\(reqId)/check", seconds: Self.noEffect + 1.5) { [weak self] in
            guard let self, self.answered[terminal] == pick.asked,
                  self.reads[terminal].flatMap(AskedDialog.init) == pick.asked else { return }
            self.answered[terminal] = nil
            self.ticks[terminal] = nil
            self.words[terminal] = nil
            self.errors[terminal] = "The answer didn't reach the agent. Open the tab to check."
        }
        return true
    }
}
