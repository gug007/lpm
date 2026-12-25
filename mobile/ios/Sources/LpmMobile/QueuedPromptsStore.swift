import Foundation

/// A prompt sent to a tab while its agent was at work, held on the Mac until the
/// agent is done (Send later's "done" kind).
struct QueuedPrompt: Identifiable, Equatable {
    let id: String
    let project: String
    let tabKey: String
    let text: String
    // The agent it was written for; empty for a shell's, or from an older Mac.
    let agent: String
    let at: Double
    // The to-do it is, if it is one.
    let todo: String?
    // The saved draft it was opened from, if any.
    let draft: String?
    // Held since its tab's agent was stopped, until Resume.
    let paused: Bool

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        project = o["project"] as? String ?? ""
        tabKey = o["tabKey"] as? String ?? ""
        text = o["text"] as? String ?? ""
        agent = o["agent"] as? String ?? ""
        at = (o["at"] as? NSNumber)?.doubleValue ?? 0
        todo = o["todo"] as? String
        draft = o["draft"] as? String
        paused = o["paused"] as? Bool ?? false
    }
}

/// A prompt the Mac wouldn't queue, to go back in its tab's input.
struct RefusedPrompt: Equatable {
    let id = UUID()
    let terminal: String
    let text: String
    let error: String
}

/// Every tab's queued prompts, reached as `model.queued`, kept in step wherever
/// they change. Every request is answered with the whole list.
@Observable @MainActor
final class QueuedPromptsStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    var items: [QueuedPrompt] = []
    var refused: RefusedPrompt?
    @ObservationIgnored private var rev = -1

    var available: Bool { client?.hostFeatures.contains(LpmClient.queuedPromptsFeature) == true }

    func noteReady(features: Set<String>) {
        guard features.contains(LpmClient.queuedPromptsFeature) else {
            items = []
            return
        }
        client?.requestQueued()
    }

    /// Only a newer list is taken: a request's reply and its push carry the same one.
    func apply(rev: Int, items list: [QueuedPrompt], refused failed: RefusedPrompt?) {
        if rev > self.rev {
            self.rev = rev
            items = list
        }
        if let failed {
            refused = failed
            Haptics.error()
        }
    }

    func items(project: String, tabKey: String) -> [QueuedPrompt] {
        items.filter { $0.project == project && $0.tabKey == tabKey }
    }

    /// `at` is since when one taken off to edit was queued, which is its place.
    func queue(project: String, terminal: String, text: String, todo: String? = nil, at: Double? = nil,
               draft: String? = nil) {
        client?.queuePrompt(project: project, terminalId: terminal, text: text, todo: todo, at: at, draft: draft)
    }

    /// Into the turn at work now, as a prompt typed in the terminal goes.
    func sendNow(_ prompt: QueuedPrompt) {
        client?.queuedSendNow(id: prompt.id)
        Haptics.tap()
    }

    func remove(_ prompt: QueuedPrompt) {
        items.removeAll { $0.id == prompt.id }
        client?.queuedRemove(id: prompt.id)
    }

    /// Lets a stopped tab's prompts go: the first now, the rest as each turn ends.
    func resume(tabKey: String) {
        client?.queuedResume(tabKey: tabKey)
        Haptics.tap()
    }

    func handleConnectionReset() {
        rev = -1
    }
}

extension AppModel {
    /// The tab's agent is at work and the Mac can hold a prompt until it's done:
    /// Send's menu offers Send when done.
    func promptQueues(_ terminal: String, project: String) -> Bool {
        guard queued.available, terminals[project]?.first(where: { $0.id == terminal })?.cli.isEmpty == false
        else { return false }
        return agentRow(terminal: terminal, project: project)?.state == .working
    }

    func wireQueued(_ c: LpmClient) {
        c.onQueued = { [weak self, weak c] rev, items, refused in
            guard let self, let c, c === self.client else { return }
            self.queued.apply(rev: rev, items: items, refused: refused)
        }
        c.onPromptAnswer = { [weak self] reqId, answer in self?.outbox.answered(reqId, answer) }
    }
}
