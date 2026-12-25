import SwiftUI

/// What an agent wrote under its question, formatted like its messages and quieter:
/// this is what gets read before the answer.
struct AutomationAskDetails: View {
    let text: String

    var body: some View {
        MarkdownText(text)
            .foregroundStyle(.secondary)
            .padding(.top, 4)
    }
}
