import Foundation

/// A plan the agent put up for approval: where it stands, and whether it's long
/// enough to show its start first. The desktop's src/conversation/proposal.ts.
enum ConversationProposal {
    enum State: Equatable {
        case waiting, approved, declined

        var label: String {
            switch self {
            case .waiting: return "Waiting for your approval"
            case .approved: return "Approved"
            case .declined: return "Not approved"
            }
        }
    }

    /// Plans longer than this many lines show their start, and open whole on asking.
    static let heldLines = 6

    /// Waiting on the reader while the agent's turn is still on, approved once the
    /// agent went ahead with it, and otherwise turned down or left behind.
    static func state(_ tool: ConversationTool, live: Bool) -> State {
        if tool.state == .done { return .approved }
        return tool.state == .running && live ? .waiting : .declined
    }

    static func held(_ plan: String) -> Bool {
        plan.split(separator: "\n", omittingEmptySubsequences: false).count > heldLines
    }
}
