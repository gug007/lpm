import SwiftUI

/// How much of the agent's work a chat shows, kept on the phone for every chat:
/// - focus: only the prompts and the agent's answers;
/// - normal: each turn's work on one line;
/// - detailed: every step, thought and edit open.
/// The desktop's conversation/chatView.ts.
enum ConversationViewMode: String, CaseIterable, Identifiable {
    case focus, normal, detailed

    static let storageKey = "conversation.view"
    /// What's drawn when none was picked, or the one picked is a value this version
    /// doesn't know.
    static let standard = ConversationViewMode.normal

    var id: String { rawValue }

    var label: String {
        switch self {
        case .focus: return "Focus"
        case .normal: return "Normal"
        case .detailed: return "Detailed"
        }
    }

    var shows: String {
        switch self {
        case .focus: return "Only your prompts and the answers"
        case .normal: return "Each turn's work on one line"
        case .detailed: return "Every step, thought and edit open"
        }
    }
}

private struct DetailedChatKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Steps, thoughts and edits draw open until the reader shuts them.
    var detailedChat: Bool {
        get { self[DetailedChatKey.self] }
        set { self[DetailedChatKey.self] = newValue }
    }
}
