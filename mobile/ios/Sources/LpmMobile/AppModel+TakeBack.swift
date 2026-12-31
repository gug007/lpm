import Foundation

extension AppModel {
    /// Claude Code's queue gives a message back, on a Mac that can ask it to.
    func canTakeBack(_ source: AnswerSource) -> Bool {
        source.agent == nil && conversationProvider(source) == "claude"
            && client?.hostFeatures.contains(LpmClient.takeBackFeature) == true
    }

    /// Takes a prompt Claude hasn't read yet out of its queue, for `edit` to put in the
    /// composer; one that has to stay says why. The desktop's useTakeBack.ts.
    func takeBack(_ prompt: PendingPrompt, _ source: AnswerSource, edit: @escaping (String) -> Void) {
        let terminal = source.terminal
        let queued = conversations.list(terminal).stillSending.filter(\.waits)
        guard let client, let at = queued.firstIndex(where: { $0.id == prompt.id }), takeBacks.begin(terminal) else { return }
        Haptics.tap()
        Task {
            var why: TakeBackStore.Stayed.Words?
            do {
                let taken = try await takeBacks.requests.request {
                    client.takeBack(project: source.project, terminalId: terminal, queued: queued.map(\.text), at: at,
                                    reqId: $0)
                }
                why = taken.why
                if taken == .taken {
                    conversations.dismissSending(terminal, prompt.id)
                    edit(prompt.text)
                }
            } catch {
                why = (QueuedTaken.failed, error.localizedDescription)
            }
            takeBacks.end(terminal, why: why)
        }
    }

    func wireTakeBack(_ c: LpmClient) {
        c.onTakeBack = { [weak self] reqId, taken, error in
            self?.takeBacks.requests.deliver(reqId: reqId, taken, error: error)
        }
    }
}
