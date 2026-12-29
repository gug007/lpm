import SwiftUI

/// "· waiting 3m", beside who waits or what they ask.
struct ConversationAskWait: View {
    /// Millis: when the agent began waiting.
    let since: Int

    var body: some View {
        HStack(spacing: 0) {
            Text("· waiting ")
                .accessibilityLabel("waiting")
            ElapsedText(since: since, until: nil)
        }
        .foregroundStyle(.secondary)
        .lineLimit(1)
        .fixedSize()
    }
}
