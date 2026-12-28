import SwiftUI

/// The ground under a command, a file or a diff in the conversation.
struct CodeBox: ViewModifier {
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        content
            .background(scheme == .dark ? Color.black.opacity(0.28) : Color.primary.opacity(0.05))
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}
