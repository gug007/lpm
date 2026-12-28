import Foundation

/// What the Mac said about a rewind: why it didn't go back, or the copy that brings
/// the files back when lpm put them back, or why lpm couldn't though Claude went back.
struct RewindReply: Equatable {
    static let filesStayed = "Claude went back, but lpm couldn't put the files back."

    let error: String?
    let undo: String?
    let filesError: String?

    /// An older Mac says the files stayed as if Claude hadn't gone back either.
    init(error: String?, undo: String?, filesError: String?) {
        let stayed = error?.hasPrefix(Self.filesStayed) == true
        self.error = stayed ? nil : error
        self.undo = undo
        self.filesError = stayed ? error : filesError
    }

    func toast(_ terminal: String, resending: Bool) -> TurnToast? {
        if let filesError {
            let why = filesError.dropFirst(filesError.hasPrefix(Self.filesStayed) ? Self.filesStayed.count : 0)
                .trimmingCharacters(in: .whitespaces)
            return TurnToast(terminal: terminal, text: Self.filesStayed, detail: why.isEmpty ? nil : why)
        }
        return undo.map {
            TurnToast(terminal: terminal,
                      text: resending ? "Files rewound" : "Rewound. The prompt is back in the composer.", undo: $0)
        }
    }
}

extension AppModel {
    /// The Mac can have a tab running `cli` rewind: it's Claude Code.
    func canRewind(cli: String) -> Bool {
        cli == "claude" && client?.hostFeatures.contains(LpmClient.rewindAgentFeature) == true
    }

    /// Has Claude Code go back to before the plan's prompt, with `stop` stopping a
    /// turn under way first; nil when it did, else what went wrong. Files that couldn't
    /// go back with it are said over the tab.
    func rewind(project: String, terminal: String, plan: ConversationRewind.Plan, code: Bool,
                stop: Bool = false) async -> String? {
        guard let client else { return "lpm isn't connected to your \(link.noun) right now." }
        rewinding.insert(terminal)
        defer { rewinding.remove(terminal) }
        let reqId = UUID().uuidString
        let reply: RewindReply? = await withCheckedContinuation { continuation in
            rewindWaiters[reqId] = continuation
            client.rewindAgent(project: project, terminalId: terminal, plan: plan, code: code, stop: stop, reqId: reqId)
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.rewindWait(stop: stop)) { [weak self] in
                self?.rewindWaiters.removeValue(forKey: reqId)?.resume(returning: .none)
            }
        }
        guard let reply else { return "Your \(link.noun) didn't answer. Check the terminal." }
        if let error = reply.error { return error }
        // Gone back, Claude asks nothing, even before its status says so.
        agentDialogs.forget(terminal)
        if reply.filesError != nil { Haptics.warning() }
        if let toast = reply.toast(terminal, resending: stop) { undoTurns.show(toast) }
        return nil
    }

    /// The prompt Claude went back to before, in its tab's composer with its pictures.
    func promptBack(_ text: String, _ plan: ConversationRewind.Plan, _ source: AnswerSource) {
        guard let term = terminals[source.project]?.first(where: { $0.id == source.terminal }) else { return }
        let composer = composerStore(for: term.id, project: term.project, label: term.label)
        composer.appendParagraph(text)
        addPictures(plan.images, of: plan.item, source, to: composer)
    }

    func addPictures(_ count: Int, of item: String, _ source: AnswerSource, to composer: ComposerStore) {
        guard conversations.showsImages else { return }
        composer.addPictures(count) { [weak self] in
            await self?.conversations.imageData(source, item: item, index: $0)
        }
    }

    /// A sent prompt's words and pictures back in its tab's composer, to send again.
    /// For Claude Code, Send then takes the prompt's place (`ComposerEditing`).
    func editPrompt(_ text: String, item: String, images: Int, in term: TerminalInfo, from source: AnswerSource) {
        let composer = composerStore(for: term.id, project: term.project, label: term.label)
        let draft = composer.text
        let pictures = composer.attachments.map(\.id)
        composer.appendParagraph(text)
        composer.focusAsked += 1
        if canRewind(cli: term.cli) {
            let at = conversations.list(term.id).items.first { $0.id == item }?.at
            composer.editing = ComposerEditing(item: item, at: at, draft: draft, pictures: pictures)
            agentDialogs.answers.clear(term.id)
        }
        addPictures(images, of: item, source, to: composer)
    }

    /// The Mac walks Claude's list a row at a time, reading the screen as it goes,
    /// after up to 15s stopping a turn when asked to. Longer than the slowest one takes
    /// it (remote/rewind.rs): given up on here, it would still go ahead there.
    private static func rewindWait(stop: Bool) -> TimeInterval { stop ? 110 : 90 }
}
