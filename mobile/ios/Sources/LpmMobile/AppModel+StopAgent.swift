import Foundation

/// The chat's newest prompt while nothing of its answer is there yet, which Claude Code,
/// stopped now, puts back in its own input box.
struct UnansweredPrompt: Equatable {
    let text: String
    /// Its entry, once the transcript has it, and the pictures it holds.
    var item: String?
    var images = 0

    static func of(_ list: ConversationList) -> UnansweredPrompt? {
        if let sent = list.sending.last(where: \.onItsWay) {
            return sent.queued ? nil : UnansweredPrompt(text: sent.text)
        }
        // A thought isn't an answer yet.
        guard let last = list.items.last(where: { $0.tool?.isThought != true }),
              case .prompt(let text, let images) = last.kind, !text.isEmpty else { return nil }
        return UnansweredPrompt(text: text, item: last.id, images: images)
    }
}

extension AppModel {
    /// The agent takes the first Esc as its stop and goes back to its prompt, where Esc
    /// twice opens Claude's rewind list: a second tap waits this long.
    private static let stopLands: Duration = .milliseconds(2500)

    /// Stops a tab's agent. From its chat, which hides Claude's input box, a prompt
    /// Claude hands back is taken out of there by the Mac and goes in the composer
    /// instead: the next message would be sent glued to it.
    func stopAgent(_ source: AnswerSource, inChat: Bool) {
        let terminal = source.terminal
        guard stopping.insert(terminal).inserted else { return }
        Task {
            try? await Task.sleep(for: Self.stopLands)
            stopping.remove(terminal)
        }
        guard inChat, conversationProvider(source) == "claude",
              client?.hostFeatures.contains(LpmClient.stopAgentFeature) == true,
              let prompt = UnansweredPrompt.of(conversations.list(terminal)) else {
            return pressEsc(source)
        }
        Task {
            let back = try? await stops.request { [weak self] reqId in
                self?.client?.stopAgent(project: source.project, terminalId: terminal, prompt: prompt.text, reqId: reqId)
            }
            if back == true { await takeBack(prompt, source) }
        }
    }

    /// OpenCode asks for Esc again before it stops, and takes two sent as one for
    /// another key.
    private func pressEsc(_ source: AnswerSource) {
        typeKey(source.terminal, "\u{1b}")
        guard conversationProvider(source) == "opencode" else { return }
        Task {
            try? await Task.sleep(for: .milliseconds(200))
            typeKey(source.terminal, "\u{1b}")
        }
    }

    private func takeBack(_ prompt: UnansweredPrompt, _ source: AnswerSource) async {
        let entry = conversations.list(source.terminal).items.first { $0.id == prompt.item }
        conversations.dropSending(source.terminal, prompt.text)
        guard let term = terminals[source.project]?.first(where: { $0.id == source.terminal }) else { return }
        var text = prompt.text
        if let entry, let whole = await wholePrompt(source, entry) { text = whole }
        let composer = composerStore(for: term.id, project: term.project, label: term.label)
        composer.appendParagraph(text)
        guard let item = prompt.item, conversations.showsImages else { return }
        composer.addPictures(prompt.images) { [weak self] in
            await self?.conversations.imageData(source, item: item, index: $0)
        }
    }
}
