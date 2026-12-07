import SwiftUI

/// How the Watch marks what an item waits on: the same name, symbol and colour
/// in the list's badge and above the answer.
extension WatchKind {
    var name: String {
        switch self {
        case .permission: return "Permission"
        case .question: return "Question"
        case .finished: return "Finished"
        }
    }

    var icon: String {
        switch self {
        case .permission: return "hand.raised.fill"
        case .question: return "questionmark.circle"
        case .finished: return "checkmark.circle"
        }
    }

    var color: Color {
        switch self {
        case .permission: return .orange
        case .question: return Color(red: 0.39, green: 0.66, blue: 1)
        case .finished: return .green
        }
    }
}
