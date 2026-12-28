import UIKit

extension AppModel {
    /// The terminal whose conversation the screen can show, on a Mac that reads it.
    func conversationSource(terminal id: String, project name: String) -> AnswerSource? {
        conversations.available ? transcriptSource(terminal: id, project: name) : nil
    }

    /// The agent a conversation's terminal runs: "claude", "codex" or "opencode".
    func conversationProvider(_ source: AnswerSource) -> String {
        let cli = terminals[source.project]?.first { $0.id == source.terminal }?.cli ?? ""
        return ["codex", "opencode"].contains(cli) ? cli : "claude"
    }

    /// How full a conversation's context window is, once a frame has said.
    func conversationMeter(_ source: AnswerSource) -> ConversationMeter? {
        conversations.list(source.terminal).usage.map {
            let provider = conversationProvider(source)
            let tab = terminals[source.project]?.first { $0.id == source.terminal }
            return ConversationMeter(
                usage: $0, provider: provider,
                account: provider == "codex" ? tab?.codexAccount : tab?.claudeAccount)
        }
    }

    /// The agent a terminal's row is about, when it has one.
    func agentRow(terminal id: String, project name: String) -> ProjectAgentRow? {
        guard let project = projects.first(where: { $0.name == name }) else { return nil }
        let rows = projectAgentRows(project, now: Int(Date().timeIntervalSince1970 * 1000), tabTitles: [:])
        return agentRowsByTerminal(rows)[id]
    }

    /// Whether the agent in `terminal` waits for an answer.
    func waitsOnYou(_ terminal: TerminalInfo) -> Bool {
        agentRow(terminal: terminal.id, project: terminal.project)?.state == .needsYou
    }

    /// All a prompt says, to copy or send again. Says so when it couldn't be read, rather
    /// than hand over only its start.
    func wholePrompt(_ source: AnswerSource, _ item: ConversationItem) async -> String? {
        let text = await conversations.readWholePrompt(source, item)
        if text == nil {
            Haptics.warning()
            undoTurns.show(TurnToast(terminal: source.terminal, text: "Couldn't read the whole prompt. Try again in a moment."))
        }
        return text
    }

    /// What reads the rest of a prompt the list has only the start of; nil for any other entry.
    func cutPrompt(_ source: AnswerSource, _ item: ConversationItem) -> CutPrompt? {
        guard item.cut else { return nil }
        return CutPrompt(whole: conversations.wholePrompt(source, item), closed: item.closed) { quiet in
            quiet ? await self.conversations.readWholePrompt(source, item) : await self.wholePrompt(source, item)
        }
    }

    /// Copies the command a step ran. Says so when it couldn't be read, rather than copy
    /// what the agent said it's for.
    func copyCommand(_ source: AnswerSource, _ item: ConversationItem) async {
        if let command = await conversations.readCommand(source, item) {
            UIPasteboard.general.string = command
        } else {
            Haptics.warning()
            undoTurns.show(TurnToast(terminal: source.terminal, text: "Couldn't read the command. Try again in a moment."))
        }
    }

    func wireConversations(_ c: LpmClient) {
        c.onConversation = { [weak self] update in self?.conversations.apply(update) }
        c.onConversationPage = { [weak self] reqId, page, error in
            self?.conversations.deliverPage(reqId: reqId, page, error: error)
        }
        c.onConversationPins = { [weak self] reqId, pins, error in
            self?.conversations.deliverPins(reqId: reqId, pins, error: error)
        }
        c.onAnswerVideos = { [weak self] reqId, videos, error in
            self?.conversations.deliverVideos(reqId: reqId, videos, error: error)
        }
        c.onConversationDetail = { [weak self] reqId, parts, error in
            self?.conversations.deliverDetail(reqId: reqId, parts, error: error)
        }
        c.onConversationImage = { [weak self] reqId, data, error in
            self?.conversations.deliverImage(reqId: reqId, data, error: error)
        }
    }
}
