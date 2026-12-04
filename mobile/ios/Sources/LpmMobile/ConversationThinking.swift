import SwiftUI

/// A thought's words, opened under its line. The desktop's ConversationThinking.
struct ConversationThinking: View {
    let text: String

    var body: some View {
        MarkdownText(text)
            .font(.subheadline)
            .foregroundStyle(.secondary)
            .padding(.leading, 10)
            .overlay(alignment: .leading) {
                Rectangle().fill(Color.primary.opacity(0.12)).frame(width: 2)
            }
            .padding(.leading, 2)
    }
}
