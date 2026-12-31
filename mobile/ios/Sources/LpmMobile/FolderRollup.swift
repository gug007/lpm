import SwiftUI

/// What the agents and automations in a closed folder need, one count for each state
/// someone acts on or waits for. Finished agents add nothing, as in the desktop's
/// sidebar (sidebarRollup.ts), and neither does one already looked at.
struct FolderRollup: Equatable {
    var counts: [AgentState: Int] = [:]

    private static let order: [AgentState] = [.error, .needsYou, .working]

    init(_ rows: [ProjectAgentRow] = [], automations: [AutomationAtWork] = []) {
        let states = rows.filter { !$0.seen }.map(\.state)
            + automations.map { $0.needsYou ? .needsYou : .working }
        for state in states where Self.order.contains(state) {
            counts[state, default: 0] += 1
        }
    }

    var isEmpty: Bool { counts.isEmpty }

    var parts: [(state: AgentState, words: String)] {
        Self.order.compactMap { state in counts[state].map { (state, Self.words(state, $0)) } }
    }

    var text: Text {
        parts.enumerated().reduce(Text("")) { line, part in
            let words = Text(part.element.words).foregroundStyle(part.element.state.tint)
            return part.offset == 0 ? words : line + Text(" · ").foregroundStyle(.secondary) + words
        }
    }

    private static func words(_ state: AgentState, _ count: Int) -> String {
        switch state {
        case .error: return count == 1 ? "1 problem" : "\(count) problems"
        case .needsYou: return count == 1 ? "1 needs you" : "\(count) need you"
        default: return "\(count) working"
        }
    }
}
