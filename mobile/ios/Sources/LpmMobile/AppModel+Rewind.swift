import Foundation

extension AppModel {
    /// The Mac can have a tab running `cli` rewind: it's Claude Code.
    func canRewind(cli: String) -> Bool {
        cli == "claude" && client?.hostFeatures.contains(LpmClient.rewindAgentFeature) == true
    }

    /// Has Claude Code go back to before the plan's prompt, with `stop` stopping a
    /// turn under way first; nil when it did, else what went wrong.
    func rewind(project: String, terminal: String, plan: ConversationRewind.Plan, code: Bool,
                stop: Bool = false) async -> String? {
        guard let client else { return "lpm isn't connected to your \(link.noun) right now." }
        rewinding.insert(terminal)
        defer { rewinding.remove(terminal) }
        let reqId = UUID().uuidString
        let reply: String?? = await withCheckedContinuation { continuation in
            rewindWaiters[reqId] = continuation
            client.rewindAgent(project: project, terminalId: terminal, plan: plan, code: code, stop: stop, reqId: reqId)
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.rewindWait(stop: stop)) { [weak self] in
                self?.rewindWaiters.removeValue(forKey: reqId)?.resume(returning: .none)
            }
        }
        switch reply {
        case .none: return "Your \(link.noun) didn't answer. Check the terminal."
        case .some(let error?): return error
        case .some(.none):
            // Gone back, Claude asks nothing, even before its status says so.
            agentDialogs.forget(terminal)
            return nil
        }
    }

    /// A sent prompt's words and pictures back in its tab's composer, to send again.
    /// For Claude Code, Send then takes the prompt's place (`ComposerEditing`).
    func editPrompt(_ text: String, item: String, images: Int, in term: TerminalInfo, from source: AnswerSource) {
        let composer = composerStore(for: term.id, project: term.project, label: term.label)
        composer.appendParagraph(text)
        if canRewind(cli: term.cli) {
            let at = conversations.list(term.id).items.first { $0.id == item }?.at
            composer.editing = ComposerEditing(item: item, at: at)
            agentDialogs.answers.clear(term.id)
        }
        guard conversations.showsImages else { return }
        composer.addPictures(images) { [weak self] in
            await self?.conversations.imageData(source, item: item, index: $0)
        }
    }

    /// The Mac walks Claude's list a row at a time, reading the screen as it goes,
    /// after up to 15s stopping a turn when asked to.
    private static func rewindWait(stop: Bool) -> TimeInterval { stop ? 80 : 60 }
}
