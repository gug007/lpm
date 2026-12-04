import SwiftUI

/// What an agent tab's screen shows: its terminal, or the conversation in it. Picked
/// in the screen's "…" menu or on the composer's key bar, and kept for every agent tab.
enum TerminalViewMode: String, CaseIterable, Identifiable {
    case terminal, conversation

    static let storageKey = "terminal.view"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .terminal: return "Terminal"
        case .conversation: return "Chat"
        }
    }

    var systemImage: String {
        switch self {
        case .terminal: return "terminal"
        case .conversation: return "text.bubble"
        }
    }
}

extension AppearanceMode {
    /// A conversation's own: with the app, or always light or dark. The terminal
    /// keeps its theme.
    static let conversationKey = "conversation.appearance"
}

/// The "…" menu's View section.
struct TerminalViewMenu: View {
    @Binding var mode: TerminalViewMode
    @AppStorage(AppearanceMode.conversationKey) private var appearance = AppearanceMode.system
    @AppStorage(ConversationDensity.storageKey) private var density = ConversationDensity.standard

    var body: some View {
        // Toggles rather than an inline picker, which would drop the heading.
        Section("View") {
            ForEach(TerminalViewMode.allCases) { choice in
                Toggle(isOn: Binding(get: { mode == choice }, set: { if $0 { mode = choice } })) {
                    Label(choice.label, systemImage: choice.systemImage)
                }
            }
            if mode == .conversation {
                Picker(selection: $appearance) {
                    ForEach(AppearanceMode.allCases) { Text($0.label).tag($0) }
                } label: {
                    Label("Appearance", systemImage: "circle.lefthalf.filled")
                }
                .pickerStyle(.menu)
                Picker(selection: $density) {
                    ForEach(ConversationDensity.allCases) { Text($0.label).tag($0) }
                } label: {
                    Label("Layout", systemImage: "rectangle.compress.vertical")
                }
                .pickerStyle(.menu)
            }
        }
    }
}
