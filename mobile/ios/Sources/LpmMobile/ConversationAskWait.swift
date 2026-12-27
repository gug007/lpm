import SwiftUI

/// "· waiting 3m", beside who waits or what they ask; "· 3m" where there's little room.
struct ConversationAskWait: View {
    /// Millis: when the agent began waiting.
    let since: Int
    var short = false

    var body: some View {
        HStack(spacing: 0) {
            Text(short ? "· " : "· waiting ")
                .accessibilityLabel("waiting")
            ElapsedText(since: since, until: nil)
        }
        .foregroundStyle(.secondary)
        .lineLimit(1)
        .fixedSize()
    }
}
