import Foundation

/// The dialogs agents wait on, reached as `model.agentDialogs`: asked for while
/// a waiting agent's row is on screen, and answered from it with one of their
/// options — the desktop sidebar's question card (SidebarAgentAsk.tsx).
@Observable @MainActor
final class AgentDialogStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    /// What each terminal's waiting report shows, by terminal id.
    private(set) var reads: [String: AgentDialogRead] = [:]
    /// The option on its way to the Mac, by terminal id.
    private(set) var picking: [String: String] = [:]
    /// The boxes ticked and still on their way to the Mac, by terminal id.
    private(set) var ticks: [String: AgentAskTicks] = [:]
    /// Terminals whose form has an action on its way, until the Mac's screen is read again.
    private(set) var acting: Set<String> = []
    /// Why the last pick didn't land, by terminal id.
    private(set) var errors: [String: String] = [:]
    /// The answers being written in a message box (AskAnswer.swift).
    let answers = AskAnswerStore()
    /// Picks and form actions sent, by request id: the terminal, the dialog they
    /// were made on, and whether they leave it on screen, changed.
    @ObservationIgnored private var sent: [String: Sent] = [:]
    /// Terminals whose form action went through, waiting on the screen's next read.
    @ObservationIgnored private var redrawing: Set<String> = []
    /// The dialog a pick that reached the Mac answered, until the agent moves on.
    @ObservationIgnored private var answered: [String: String] = [:]
    /// An MCP form action waiting on the words written before it to show, by terminal id.
    @ObservationIgnored private var queued: [String: McpFormAction] = [:]
    /// Terminals whose empty chat is on screen, read for what their agent asks
    /// before it starts: their project, by terminal id.
    @ObservationIgnored private var starting: [String: String] = [:]
    /// How many empty chats of each of those terminals are on screen.
    @ObservationIgnored private var startViews: [String: Int] = [:]
    /// Terminals that drew since their empty chat's question was last asked for.
    @ObservationIgnored private var startDrawn: Set<String> = []
    @ObservationIgnored private let timers = GenerationTimeout<String>()
    /// The terminals whose waiting card is on screen.
    @ObservationIgnored private let wait: AgentDialogWait

    /// How long a pick that reached the Mac may leave its dialog on screen before
    /// the card says it didn't get through (the desktop's NO_EFFECT_MS).
    private static let noEffect: TimeInterval = 2.5
    /// A ticked box, a form's next question or its preview shows on the Mac's
    /// screen almost at once.
    private static let redraw: TimeInterval = 0.3
    /// Read once more, should the screen have drawn late.
    private static let lateRedraw: TimeInterval = 1.2
    /// After a terminal draws, before its empty chat's question is read again: a
    /// dialog draws in a few writes.
    private static let startRead: TimeInterval = 0.4

    private struct Sent {
        let terminal: String
        let dialog: String
        let after: After
        /// Once the Mac took it.
        var done: (() -> Void)? = nil
        /// Once the Mac refused it (`refused`) or couldn't be reached, with why.
        var failed: ((_ error: String, _ refused: Bool) -> Void)? = nil
    }

    private enum After {
        /// The dialog goes: the agent moves on.
        case ends
        /// A pick that leaves the dialog changed: a box ticked, a form's next question.
        case changes
        /// A form action, or an answer written in a box that doesn't end the
        /// dialog, which may leave its id as it was.
        case redraws
    }

    init() {
        wait = AgentDialogWait(timers: timers)
        wait.ask = { [weak self] in self?.askWaiting($0, $1) }
        wait.onScreen = { [weak self] in self?.model?.inForeground != false }
    }

    var available: Bool { client?.hostFeatures.contains(LpmClient.agentDialogFeature) == true }
    /// The Mac works a question form's tabs, preview, note and cancel.
    var formAvailable: Bool { client?.hostFeatures.contains(LpmClient.agentDialogFormFeature) == true }
    /// The Mac writes an answer in a dialog's text box, so the card does without the tab.
    var inputAvailable: Bool { client?.hostFeatures.contains(LpmClient.agentDialogInputFeature) == true }
    /// The Mac answers a permission prompt's yes or no with words for the agent.
    var amendAvailable: Bool {
        inputAvailable && client?.hostFeatures.contains(LpmClient.agentDialogAmendFeature) == true
    }

    /// The Mac reads an MCP server's form and fills it in.
    var mcpFormAvailable: Bool { client?.hostFeatures.contains(LpmClient.agentDialogMcpFormFeature) == true }
    /// The Mac reads the question an agent asks before it starts, and answers it.
    var startAvailable: Bool {
        available && client?.hostFeatures.contains(LpmClient.agentDialogStartFeature) == true
    }

    /// The boxes Tab opens on `dialog`'s answers that amend, on a Mac that writes them.
    func amendBoxes(_ dialog: AgentDialog, agent: String) -> [AgentDialogOption] {
        amendAvailable ? dialog.amendBoxes(agent: agent) : []
    }

    /// The dialog to show for a waiting agent's row, once the Mac has read one.
    func read(terminal: String, key: String) -> AgentDialogRead? {
        guard let read = reads[terminal], read.key == key, read.dialog != nil else { return nil }
        return read
    }

    /// How the screen ends while the agent waits on something the Mac can't read
    /// as a choice.
    func screen(terminal: String, key: String) -> [String] {
        guard let read = reads[terminal], read.key == key, read.dialog == nil else { return [] }
        return read.screen
    }

    /// Asks for the dialog while the agent waits, its row is on screen and so is the
    /// app. A CLI can draw it a moment after its hook reports the wait, so a read
    /// with no dialog is tried again a few times, and while the row stays, again as
    /// the terminal draws, or every few seconds where it isn't streamed here
    /// (`AgentDialogWait`).
    func follow(project: String, terminal: String, key: String) async {
        guard available else { return }
        await wait.follow(project: project, terminal: terminal, key: key) {
            for delay: UInt64 in [1, 2, 4, 8, 15] {
                await wait.shown()
                if Task.isCancelled { return }
                client?.requestAgentDialog(project: project, terminalId: terminal)
                try? await Task.sleep(nanoseconds: delay * 1_000_000_000)
                if Task.isCancelled { return }
                if read(terminal: terminal, key: key) != nil { break }
            }
        }
    }

    /// The app came back on screen: the waiting cards read their screens at once.
    func cameOnScreen() {
        wait.cameBack()
    }

    private func askWaiting(_ project: String, _ terminal: String) {
        guard picking[terminal] == nil, !acting.contains(terminal) else { return }
        client?.requestAgentDialog(project: project, terminalId: terminal)
    }

    /// What an agent asks before it starts, such as whether to trust the folder,
    /// once the Mac has read it for the tab's chat.
    func startRead(terminal: String) -> AgentDialogRead? {
        read(terminal: terminal, key: "")
    }

    /// What an agent asks before it starts, while its chat reads the screen for it:
    /// Enter would pick its highlighted answer, so nothing may be sent meanwhile.
    func asksBeforeStart(terminal: String) -> AgentDialogRead? {
        guard starting[terminal] != nil, let read = startRead(terminal: terminal),
              let dialog = read.dialog, !dialog.aside else { return nil }
        return read
    }

    /// Asks for what the screen asks while the tab's chat is on screen with the agent
    /// neither at work nor waiting, and again a moment after each time the terminal
    /// draws: what an agent asks before it starts comes with no report that it waits
    /// (the desktop's useScreenAsk).
    func followStart(project: String, terminal: String) async {
        guard startAvailable else { return }
        starting[terminal] = project
        startViews[terminal, default: 0] += 1
        client?.requestAgentDialog(project: project, terminalId: terminal, start: true)
        while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
        startViews[terminal, default: 1] -= 1
        guard startViews[terminal] == 0 else { return }
        startViews[terminal] = nil
        starting[terminal] = nil
        startDrawn.remove(terminal)
    }

    /// `terminal` drew, or came back in a seed.
    func output(_ terminal: String) {
        if let project = starting[terminal] {
            guard startDrawn.insert(terminal).inserted else { return }
            timers.arm("start/\(terminal)", seconds: Self.startRead) { [weak self] in
                guard let self, self.startDrawn.remove(terminal) != nil else { return }
                self.client?.requestAgentDialog(project: project, terminalId: terminal, start: true)
            }
        } else {
            wait.drew(terminal)
        }
    }

    func apply(_ read: AgentDialogRead) {
        guard !read.terminalId.isEmpty else { return }
        var next: McpFormAction?
        var landed = false
        if redrawing.remove(read.terminalId) != nil {
            acting.remove(read.terminalId)
            next = queued.removeValue(forKey: read.terminalId)
        }
        defer {
            if let next, read.dialog?.mcpForm != nil { send(next, on: read) }
            if landed, let tick = ticks[read.terminalId]?.next(in: read.dialog) {
                send(tick, of: read)
            } else if landed {
                ticks[read.terminalId] = nil
            }
        }
        // No report stands for the question asked before the agent starts, so only its going says the agent moved on.
        let reportEnded = read.key.isEmpty && starting[read.terminalId] == nil
        if let shown = answered[read.terminalId], reportEnded || read.dialog?.id != shown {
            answered[read.terminalId] = nil
            landed = true
        }
        answers.apply(read)
        guard reads[read.terminalId] != read else { return }
        if reads[read.terminalId]?.dialog?.id != read.dialog?.id {
            errors[read.terminalId] = nil
        }
        reads[read.terminalId] = read
    }

    /// Boxes ticked one right after another, and then Submit, go in their order.
    func pick(_ option: AgentDialogOption, of read: AgentDialogRead) {
        let terminal = read.terminalId
        if ticks[terminal] != nil {
            if ticks[terminal]?.add(option) == true { Haptics.tap() }
            return
        }
        guard let dialog = read.dialog, picking[terminal] == nil, !acting.contains(terminal), client != nil else { return }
        Haptics.tap()
        ticks[terminal] = AgentAskTicks(option, in: dialog)
        send(option, of: read)
    }

    private func send(_ option: AgentDialogOption, of read: AgentDialogRead) {
        guard let dialog = read.dialog, let client else { return }
        let reqId = UUID().uuidString
        sent[reqId] = Sent(terminal: read.terminalId, dialog: dialog.id, after: dialog.ends(option) ? .ends : .changes)
        picking[read.terminalId] = option.key
        errors[read.terminalId] = nil
        client.pickAgentDialog(read, option: option.key, reqId: reqId)
        timers.arm(reqId, seconds: 10) { [weak self] in
            guard let self, self.sent.removeValue(forKey: reqId) != nil else { return }
            self.picking[read.terminalId] = nil
            self.ticks[read.terminalId] = nil
            self.errors[read.terminalId] = "Couldn't reach your Mac. Try again."
        }
    }

    /// Answers with `text` in `option`'s text box, with a yes when `approve`. In a
    /// pick-many question the text ticks the box, and in a form it answers the
    /// question on screen; both leave the dialog to be read again. False when it
    /// wasn't sent.
    @discardableResult
    func write(_ option: AgentDialogOption, text: String, approve: Bool, of read: AgentDialogRead,
               then done: @escaping () -> Void,
               failed: ((_ error: String, _ refused: Bool) -> Void)? = nil) -> Bool {
        guard let dialog = read.dialog, inputAvailable, option.input, !option.amends || amendAvailable,
              picking[read.terminalId] == nil,
              !acting.contains(read.terminalId), let client,
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || option.checked != nil else {
            return false
        }
        Haptics.tap()
        let reqId = UUID().uuidString
        sent[reqId] = Sent(terminal: read.terminalId, dialog: dialog.id,
                           after: dialog.ends(option) ? .ends : .redraws, done: done, failed: failed)
        picking[read.terminalId] = option.key
        errors[read.terminalId] = nil
        client.writeAgentDialog(read, option: option.key, text: text, approve: approve && option.approves,
                                reqId: reqId)
        timers.arm(reqId, seconds: 10) { [weak self] in
            guard let self, let gone = self.sent.removeValue(forKey: reqId) else { return }
            let why = "Couldn't reach your Mac. Try again."
            self.picking[read.terminalId] = nil
            self.errors[read.terminalId] = why
            gone.failed?(why, false)
        }
        return true
    }

    /// Works a question form the way its keys do. Cancel ends it, as an answer does.
    func act(_ action: AgentDialogFormAction, on read: AgentDialogRead) {
        guard let dialog = read.dialog, formAvailable, picking[read.terminalId] == nil,
              !acting.contains(read.terminalId), let client else { return }
        if action == .cancel { Haptics.tap() }
        let reqId = UUID().uuidString
        sent[reqId] = Sent(terminal: read.terminalId, dialog: dialog.id, after: action == .cancel ? .ends : .redraws)
        acting.insert(read.terminalId)
        errors[read.terminalId] = nil
        client.actOnAgentDialog(read, form: action, reqId: reqId)
        timers.arm(reqId, seconds: 10) { [weak self] in
            guard let self, self.sent.removeValue(forKey: reqId) != nil else { return }
            self.acting.remove(read.terminalId)
            self.errors[read.terminalId] = "Couldn't reach your Mac. Try again."
        }
    }

    /// Fills in an MCP server's form the way its keys do; Accept and Decline end it.
    /// With `first` (words written in its text field and not sent yet), that goes
    /// first, and `action` once the form shows it.
    func act(_ action: McpFormAction, on read: AgentDialogRead, first: McpFormAction? = nil) {
        guard read.dialog?.mcpForm != nil, mcpFormAvailable, picking[read.terminalId] == nil,
              !acting.contains(read.terminalId) else { return }
        queued[read.terminalId] = first == nil ? nil : action
        send(first ?? action, on: read)
    }

    private func send(_ action: McpFormAction, on read: AgentDialogRead) {
        guard let dialog = read.dialog, let form = dialog.mcpForm, let client else { return }
        if action.ends { Haptics.tap() }
        let reqId = UUID().uuidString
        // The agent keeps up an accepted form it can't take, with a field missing or
        // wrong, so it only counts as answered once it has gone from the screen.
        sent[reqId] = Sent(terminal: read.terminalId, dialog: dialog.id, after: action == .decline ? .ends : .redraws)
        acting.insert(read.terminalId)
        errors[read.terminalId] = nil
        client.actOnMcpForm(read, action, reqId: reqId)
        // The Mac types the keys a fifth of a second apart before it answers.
        timers.arm(reqId, seconds: 10 + 0.25 * Double(action.keys(on: form))) { [weak self] in
            guard let self, self.sent.removeValue(forKey: reqId) != nil else { return }
            self.acting.remove(read.terminalId)
            self.queued[read.terminalId] = nil
            self.errors[read.terminalId] = "Couldn't reach your Mac. Try again."
        }
    }

    /// The Mac's word on a pick or a form action. False when `reqId` isn't one of
    /// this store's.
    func applyAnswer(reqId: String, error: String?) -> Bool {
        guard let pick = sent.removeValue(forKey: reqId) else { return false }
        timers.cancel(reqId)
        picking[pick.terminal] = nil
        if let error {
            Haptics.warning()
            acting.remove(pick.terminal)
            queued[pick.terminal] = nil
            ticks[pick.terminal] = nil
            errors[pick.terminal] = error
            refresh(pick.terminal)
            pick.failed?(error, true)
            return true
        }
        pick.done?()
        if pick.after == .redraws {
            acting.insert(pick.terminal)
            redrawing.insert(pick.terminal)
            timers.arm("\(reqId)/redraw", seconds: Self.redraw) { [weak self] in
                self?.refresh(pick.terminal)
            }
            timers.arm("\(reqId)/late", seconds: Self.lateRedraw) { [weak self] in
                self?.refresh(pick.terminal)
            }
            return true
        }
        acting.remove(pick.terminal)
        answered[pick.terminal] = pick.dialog
        if pick.after == .changes {
            timers.arm("\(reqId)/redraw", seconds: Self.redraw) { [weak self] in
                self?.refresh(pick.terminal)
            }
        }
        timers.arm("\(reqId)/refresh", seconds: Self.noEffect) { [weak self] in
            self?.refresh(pick.terminal)
        }
        timers.arm("\(reqId)/check", seconds: Self.noEffect + 1.5) { [weak self] in
            guard let self, self.answered[pick.terminal] == pick.dialog,
                  self.reads[pick.terminal]?.dialog?.id == pick.dialog else { return }
            self.answered[pick.terminal] = nil
            self.ticks[pick.terminal] = nil
            self.errors[pick.terminal] = "The answer didn't reach the agent. Open the tab to check."
        }
        return true
    }

    /// The agent was stopped: what it asked is gone.
    func forget(_ terminal: String) {
        reads[terminal] = nil
        queued[terminal] = nil
        ticks[terminal] = nil
        answers.clear(terminal)
    }

    /// Whether a pick of this dialog went through and the agent hasn't moved on yet.
    func isAnswered(_ read: AgentDialogRead) -> Bool {
        guard let id = read.dialog?.id else { return false }
        return answered[read.terminalId] == id
    }

    private func refresh(_ terminal: String) {
        guard let read = reads[terminal] else { return }
        client?.requestAgentDialog(project: read.project, terminalId: terminal, start: starting[terminal] != nil)
    }

    func handleConnectionReset() {
        timers.cancelAll()
        picking = [:]
        acting = []
        sent = [:]
        redrawing = []
        answered = [:]
        queued = [:]
        ticks = [:]
        startDrawn = []
        wait.reset()
    }
}

extension AppModel {
    func wireAgentDialogs(_ c: LpmClient) {
        c.onAgentDialog = { [weak self] read in self?.agentDialogs.apply(read) }
    }
}
