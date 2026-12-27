import Foundation

/// Takes a message Demo Mode's Claude hasn't read out of its queue (`takeBack`), as the
/// Mac does behind the chat; the others wait on in their order.
extension DemoServer {
    func registerTakeBackHandler() {
        register("takeBack") { [weak self] o in
            let id = o["terminalId"] as? String ?? "", queued = o["queued"] as? [String] ?? []
            let at = o["at"] as? Int ?? -1
            self?.pushAfter(0.6) { [weak self] in
                guard let self else { return nil }
                var reply: [String: Any] = ["t": "takeBack", "ok": true, "taken": "read", "reqId": o["reqId"] ?? ""]
                guard queued.indices.contains(at), self.demoTerminal(id)?.queuedInput.isEmpty == false else { return reply }
                var left = queued
                left.remove(at: at)
                self.updateTerminal(id) {
                    $0.queuedInput = ""
                    $0.queuedSubmit = false
                }
                for text in left { self.queueClaudeInput(id, text.replacingOccurrences(of: "\n", with: " ") + "\r") }
                reply["taken"] = "taken"
                return reply
            }
        }
    }
}
