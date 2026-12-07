import Foundation

extension AppModel {
    /// The Mac can read Claude Code's /status for a tab running `cli`.
    func canReadStatus(cli: String) -> Bool {
        cli == "claude" && client?.hostFeatures.contains(LpmClient.agentStatusFeature) == true
    }

    /// Whether the chat of a tab running `cli` answers `command` itself.
    func answersInChat(_ command: ChatCommand, cli: String) -> Bool {
        switch command {
        case .rewind: canRewind(cli: cli)
        case .status: canReadStatus(cli: cli)
        }
    }

    /// What Claude Code's /status says in a tab.
    func readStatus(project: String, terminal: String) async -> AgentStatusReply {
        guard let client else { return .failed(MacRequestError.disconnected.localizedDescription) }
        do {
            return .read(try await chatCommands.statusReads.request { reqId in
                client.agentStatus(project: project, terminalId: terminal, reqId: reqId)
            })
        } catch {
            return .failed(error.localizedDescription)
        }
    }
}
