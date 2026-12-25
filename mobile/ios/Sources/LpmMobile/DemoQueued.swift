import Foundation

/// A prompt the demo Mac holds for a tab until its agent is done.
struct DemoQueuedPrompt {
    let id: String
    let terminal: String
    let project: String
    let tabKey: String
    let text: String
    let at: Int
    let todo: String?
    let draft: String?
    var paused = false

    var wire: [String: Any] {
        var o: [String: Any] = ["id": id, "project": project, "tabKey": tabKey, "text": text, "at": at]
        if let todo { o["todo"] = todo }
        if let draft { o["draft"] = draft }
        if paused { o["paused"] = true }
        return o
    }
}

/// Demo Mode's queued prompts (`queued` and its requests): a prompt sent while the
/// sample agent works waits here and goes in once it's done, as on a Mac.
extension DemoServer {
    func registerQueuedHandlers() {
        register("queued") { [weak self] o in self?.pushQueued(o) }
        register("queuePrompt") { [weak self] o in
            guard let self else { return }
            let id = o["terminalId"] as? String ?? ""
            let text = (o["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard let term = self.demoTerminal(id), !term.cli.isEmpty, !text.isEmpty else {
                return self.pushQueued(o, refused: "That tab isn't open on the Mac any more.")
            }
            self.world.queuedSeq += 1
            let now = Int(Date().timeIntervalSince1970 * 1000)
            self.world.queued.append(DemoQueuedPrompt(id: "demo-queued-\(self.world.queuedSeq)", terminal: id,
                                                      project: term.project, tabKey: term.tabKey ?? id, text: text,
                                                      at: (o["at"] as? NSNumber)?.intValue ?? now,
                                                      todo: o["todo"] as? String,
                                                      draft: o["draft"] as? String,
                                                      paused: self.world.queued.contains { $0.terminal == id && $0.paused }))
            self.world.queued.sort { $0.at < $1.at }
            self.pushQueued(o)
        }
        register("queuedSendNow") { [weak self] o in
            guard let self else { return }
            let item = self.takeQueued(o["id"] as? String ?? "")
            self.pushQueued(o)
            if let item { self.sendQueued(item) }
        }
        register("queuedRemove") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            _ = self.takeQueued(id)
            self.pushQueued(o)
            self.dropContinue(id)
        }
        register("queuedResume") { [weak self] o in
            guard let self else { return }
            let key = o["tabKey"] as? String ?? ""
            for at in self.world.queued.indices where self.world.queued[at].tabKey == key { self.world.queued[at].paused = false }
            self.pushQueued(o)
            guard let id = self.world.queued.first(where: { $0.tabKey == key })?.terminal, !self.demoBusy(id) else { return }
            self.deliverQueued(id)
        }
    }

    /// The agent behind `terminal` was stopped: its queued prompts wait for Resume.
    func pauseQueued(_ terminal: String) {
        guard world.queued.contains(where: { $0.terminal == terminal }) else { return }
        for at in world.queued.indices where world.queued[at].terminal == terminal { world.queued[at].paused = true }
        pushQueued([:])
    }

    /// The agent behind `terminal` is done: its oldest queued prompt goes in.
    func deliverQueued(_ terminal: String) {
        guard let at = world.queued.firstIndex(where: { $0.terminal == terminal }), !world.queued[at].paused else { return }
        let item = world.queued.remove(at: at)
        pushQueued([:])
        sendQueued(item)
    }

    private func sendQueued(_ item: DemoQueuedPrompt) {
        demoType(item.terminal, item.text)
        _ = settleDraft(item.draft, text: item.text, project: item.project, sent: true)
    }

    private func takeQueued(_ id: String) -> DemoQueuedPrompt? {
        guard let at = world.queued.firstIndex(where: { $0.id == id }) else { return nil }
        return world.queued.remove(at: at)
    }

    /// The whole list, newer than the last, in reply to `o` or as a push.
    private func pushQueued(_ o: [String: Any], refused: String? = nil) {
        world.queuedRev += 1
        var frame: [String: Any] = ["t": "queued", "rev": world.queuedRev, "items": world.queued.map(\.wire),
                                    "ok": refused == nil]
        if let refused {
            frame["error"] = refused
            frame["terminalId"] = o["terminalId"] ?? ""
            frame["text"] = o["text"] ?? ""
        }
        if let reqId = o["reqId"] { frame["reqId"] = reqId }
        push(frame)
    }
}
