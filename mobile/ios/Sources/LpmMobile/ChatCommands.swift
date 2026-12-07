import Foundation
import Observation

/// Claude Code commands a tab's chat answers itself rather than have the agent
/// open a panel in the terminal under it: /rewind picks a prompt in the chat, and
/// /status shows what Claude's own panel says. The desktop's
/// conversation/chatCommands.ts.
enum ChatCommand: Equatable {
    case rewind
    case status

    static func of(_ text: String) -> ChatCommand? {
        switch text.trimmingCharacters(in: .whitespacesAndNewlines) {
        case "/rewind": .rewind
        case "/status": .status
        default: nil
        }
    }
}

/// The commands sent from a tab's composer for its chat to open, by terminal, and
/// the status reads waiting on the Mac, which opens the panel, scrolls it to the
/// end and closes it again.
@Observable @MainActor final class ChatCommands {
    var asked: [String: ChatCommand] = [:]
    @ObservationIgnored let statusReads = MacRequests<[AgentStatusGroup]>(timeout: .seconds(20))

    func ask(_ command: ChatCommand, in terminal: String) {
        asked[terminal] = command
    }

    /// The command asked for `terminal`, once: the chat opens it and it's gone.
    func take(_ terminal: String) -> ChatCommand? {
        asked.removeValue(forKey: terminal)
    }

    func answer(_ reqId: String, _ reply: AgentStatusReply) {
        switch reply {
        case .read(let groups): statusReads.deliver(reqId: reqId, groups, error: nil)
        case .failed(let error): statusReads.deliver(reqId: reqId, nil, error: error)
        }
    }
}
