import Foundation

/// What a message sent from a terminal's message box does while its agent waits
/// on a question and no answer is being written there (PROTOCOL.md, Answering in
/// words). Pasted into the question, it would only pick the highlighted answer, so
/// it answers the question's text box instead, or with none, stays in the message
/// box. The desktop's TerminalComposer send().
enum AskReply: Equatable {
    /// It goes out as a prompt: no question is known, the one asked leaves the agent
    /// taking messages, or the Mac writes no answers.
    case prompt
    /// It is the answer of the question's text box.
    case answer(AskAnswerTarget)
    /// It stays in the message box, until the question is answered.
    case wait

    /// The same for a message written in the chat of an agent Claude sent off: it's for that
    /// agent, never an answer to the question.
    var toHelper: AskReply { self == .prompt ? .prompt : .wait }

    static let waitTitle = "Answer the question first"
    static let waitDetail = "The agent is waiting for an answer, and Enter would pick the highlighted one. "
        + "Your message is still here."
    static let backDetail = "The agent is waiting for an answer, so your message wasn't sent. "
        + "It's back in the message box."

    /// `read` is the question the agent waits on, as last read off its screen;
    /// `writes`, whether the Mac writes answers in a question's text box.
    init(_ read: AgentDialogRead?, agent: String, writes: Bool) {
        guard writes, let read, let dialog = read.dialog, !dialog.aside else {
            self = .prompt
            return
        }
        guard let box = dialog.answerBox else {
            self = .wait
            return
        }
        self = .answer(AskAnswerTarget(read: read, option: box, agent: agent))
    }
}

extension AgentDialog {
    /// The text box a message sent while it waits answers: the highlighted one,
    /// else the first. The desktop's answerBox.
    var answerBox: AgentDialogOption? {
        let boxes = options.filter(\.input)
        return boxes.first(where: \.selected) ?? boxes.first
    }
}

extension AgentDialogRead {
    /// Whether it is of the wait reported now, among its project's `entries`. Every
    /// wait in a tab has the same key, so a read from one since answered in the
    /// terminal names an older report.
    func stands(in entries: [StatusEntry]) -> Bool {
        entries.contains { $0.key == key && $0.timestamp == ts }
    }
}

extension AppModel {
    /// What a message sent now from `terminal`'s message box does.
    func askReply(terminal: String, project: String) -> AskReply {
        // What OpenCode asks isn't read, but Enter picks its highlighted answer too.
        if runsOpenCode(terminal), agentRow(terminal: terminal, project: project)?.state == .needsYou { return .wait }
        let entries = projects.first { $0.name == project }?.statusEntries ?? []
        let shown = asked(terminal: terminal, project: project).flatMap { $0.read.stands(in: entries) ? $0 : nil }
        if shown == nil, let start = agentDialogs.asksBeforeStart(terminal: terminal) {
            let agent = conversationSource(terminal: terminal, project: project).map(conversationProvider) ?? "claude"
            let reply = AskReply(start, agent: providerMeta(agent).short, writes: agentDialogs.inputAvailable)
            return reply == .prompt ? .wait : reply
        }
        return AskReply(shown?.read, agent: shown?.agent ?? "", writes: agentDialogs.inputAvailable)
    }
}
