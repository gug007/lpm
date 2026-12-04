import SwiftUI

/// How tight a conversation draws, kept on the phone for every conversation: steps
/// on cards, or on plain lines the way the terminal shows them. The desktop's
/// conversation/chatDensity.ts.
enum ConversationDensity: String, CaseIterable, Identifiable {
    case comfortable, compact

    static let storageKey = "conversation.density"
    /// What's drawn when none was picked, or the one picked is a value this version
    /// doesn't know.
    static let standard = ConversationDensity.compact

    var id: String { rawValue }

    var label: String {
        switch self {
        case .comfortable: return "Comfortable"
        case .compact: return "Compact"
        }
    }
}

private struct PlainStepsKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Steps draw as plain lines, the compact chat's, rather than on a card.
    var plainSteps: Bool {
        get { self[PlainStepsKey.self] }
        set { self[PlainStepsKey.self] = newValue }
    }
}
