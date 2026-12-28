import Foundation

/// The dialogs agents wait on, reached as `model.agentDialogs`: asked for while
/// a waiting agent's row is on screen, and answered from it with one of their
/// options — the desktop sidebar's question card (SidebarAgentAsk.tsx).
@Observable @MainActor
final class AgentDialogStore {
    @ObservationIgnored weak var model: AppModel?
    var client: LpmClient? { model?.client }

    /// What each terminal's waiting report shows, by terminal id.
    private(set) var reads: [String: AgentDialogRead] = [:]
    /// The option on its way to the Mac, by terminal id.
    var picking: [String: String] = [:]
    /// The boxes ticked and still on their way to the Mac, by terminal id.
    var ticks: [String: AgentAskTicks] = [:]
    /// Terminals whose form has an action on its way, until the Mac's screen is read again.
    var acting: Set<String> = []
    /// Why the last pick didn't land, by terminal id.
    var errors: [String: String] = [:]
    /// The answers being written in a message box (AskAnswer.swift).
    let answers = AskAnswerStore()
    /// The answers being written in a card's own field.
    let drafts = AskDrafts()
    /// The answers in the user's own words the questions asked now already have.
    @ObservationIgnored let own = OwnAnswers()
    /// Picks and form actions sent, by request id.
    @ObservationIgnored var sent: [String: AgentDialogSent] = [:]
    /// Terminals whose form action went through, waiting on the screen's next read.
    @ObservationIgnored var redrawing: Set<String> = []
    /// The question a pick that reached the Mac answered, until the agent moves on.
    @ObservationIgnored var answered: [String: AskedDialog] = [:]
    /// An MCP form action waiting on the words written before it to show, by terminal id.
    @ObservationIgnored var queued: [String: McpFormAction] = [:]
    /// The own choice written that goes in among the ticks, by terminal id.
    @ObservationIgnored var words: [String: AskWords] = [:]
    /// An answer waiting on its question of the form to be back on screen, by terminal id.
    @ObservationIgnored var returning: [String: AskReturn] = [:]
    /// Terminals whose empty chat is on screen, read for what their agent asks
    /// before it starts: their project, by terminal id.
    @ObservationIgnored private(set) var starting: [String: String] = [:]
    /// How many empty chats of each of those terminals are on screen.
    @ObservationIgnored private var startViews: [String: Int] = [:]
    /// Terminals that drew since their empty chat's question was last asked for.
    @ObservationIgnored private var startDrawn: Set<String> = []
    @ObservationIgnored let timers = GenerationTimeout<String>()
    /// How long an answer may take to reach the Mac.
    @ObservationIgnored var patience: TimeInterval = 10
    /// The terminals whose waiting card is on screen.
    @ObservationIgnored private let wait: AgentDialogWait

    /// After a terminal draws, before its empty chat's question is read again: a
    /// dialog draws in a few writes.
    private static let startRead: TimeInterval = 0.4

    init() {
        wait = AgentDialogWait(timers: timers)
        wait.ask = { [weak self] in self?.askWaiting($0, $1) }
        wait.onScreen = { [weak self] in self?.reachable != false }
    }

    /// The app is on screen and its link up. A question isn't read otherwise: what's asked
    /// for while the link is down would only pile up for when it's back.
    private var reachable: Bool {
        guard let model else { return true }
        guard case .ready = model.connection else { return false }
        return model.inForeground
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
        // What the Mac can do is only known once its link is up.
        await wait.shown()
        guard !Task.isCancelled, available else { return }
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

    /// The app came back on screen, or its link came back: the waiting cards read their
    /// screens at once.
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
        let terminal = read.terminalId
        var next: McpFormAction?
        var landed = false
        if redrawing.remove(terminal) != nil {
            acting.remove(terminal)
            next = queued.removeValue(forKey: terminal)
        }
        defer {
            if let next, read.dialog?.mcpForm != nil { send(next, on: read) }
            if landed { sendNextTick(of: read) }
            goOn(read)
        }
        // No report stands for the question asked before the agent starts, so only its going says the agent moved on.
        let reportEnded = read.key.isEmpty && starting[terminal] == nil
        if let shown = answered[terminal],
           reportEnded || shown != AskedDialog(read) || ticks[terminal]?.wrote(in: read.dialog) == true {
            answered[terminal] = nil
            landed = true
            if shown.ts != read.ts { ticks[terminal] = nil }
        }
        if reportEnded {
            drafts.clear(terminal)
            own.forget(terminal)
        }
        answers.apply(read)
        guard let before = reads[terminal] else { return reads[terminal] = read }
        guard before != read else { return }
        if before.dialog?.id != read.dialog?.id || before.ts != read.ts { errors[terminal] = nil }
        reads[terminal] = read
    }

    /// The agent was stopped: what it asked is gone.
    func forget(_ terminal: String) {
        for (reqId, gone) in sent where gone.terminal == terminal && client?.holds(reqId) == true {
            client?.withdraw(reqId)
            timers.cancel(reqId)
            sent[reqId] = nil
            picking[terminal] = nil
            acting.remove(terminal)
        }
        reads[terminal] = nil
        queued[terminal] = nil
        ticks[terminal] = nil
        words[terminal] = nil
        returning[terminal] = nil
        answers.clear(terminal)
        drafts.clear(terminal)
        own.forget(terminal)
    }

    /// Whether a pick of this dialog went through and the agent hasn't moved on yet.
    func isAnswered(_ read: AgentDialogRead) -> Bool {
        guard let asked = AskedDialog(read) else { return false }
        return answered[read.terminalId] == asked
    }

    func refresh(_ terminal: String) {
        guard let read = reads[terminal] else { return }
        client?.requestAgentDialog(project: read.project, terminalId: terminal, start: starting[terminal] != nil)
    }

    func handleConnectionReset() {
        // An answer that hasn't left the phone goes once the link is back, or fails in its own time.
        let lost = sent.filter { client?.holds($0.key) != true }
        sent = sent.filter { lost[$0.key] == nil }
        let going = Set(sent.values.map(\.terminal))
        timers.cancelAll(except: Set(sent.keys))
        for answer in lost.values {
            errors[answer.terminal] = Self.unreached
            answer.failed?(Self.unreached, false)
        }
        for terminal in returning.keys where !going.contains(terminal) { giveUp(terminal, Self.unreached) }
        picking = picking.filter { going.contains($0.key) }
        acting = acting.intersection(going)
        redrawing = []
        answered = [:]
        queued = queued.filter { going.contains($0.key) }
        ticks = ticks.filter { going.contains($0.key) }
        words = words.filter { going.contains($0.key) }
        startDrawn = []
        wait.reset()
    }
}

extension AppModel {
    func wireAgentDialogs(_ c: LpmClient) {
        c.onAgentDialog = { [weak self] read in self?.agentDialogs.apply(read) }
    }
}
