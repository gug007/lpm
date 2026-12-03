import Foundation

extension AppModel {
    /// The Mac can have a tab running `cli` rewind: it's Claude Code.
    func canRewind(cli: String) -> Bool {
        cli == "claude" && client?.hostFeatures.contains(LpmClient.rewindAgentFeature) == true
    }

    /// Has Claude Code go back to before the plan's prompt; nil when it did, else
    /// what went wrong.
    func rewind(project: String, terminal: String, plan: ConversationRewind.Plan, code: Bool) async -> String? {
        guard let client else { return "lpm isn't connected to your \(link.noun) right now." }
        let reqId = UUID().uuidString
        let reply: String?? = await withCheckedContinuation { continuation in
            rewindWaiters[reqId] = continuation
            client.rewindAgent(project: project, terminalId: terminal, plan: plan, code: code, reqId: reqId)
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.rewindWait) { [weak self] in
                self?.rewindWaiters.removeValue(forKey: reqId)?.resume(returning: .none)
            }
        }
        switch reply {
        case .none: return "Your \(link.noun) didn't answer. Check the terminal."
        case .some(let error): return error
        }
    }

    /// The Mac walks Claude's list a row at a time, reading the screen as it goes.
    private static let rewindWait: TimeInterval = 60
}
