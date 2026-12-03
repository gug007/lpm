import SwiftUI

/// Beside a finished turn's reply actions: the model and level that wrote it, the
/// tokens it took and what they'd cost at API prices, and when it came, as
/// `ConversationReplyMeta.parts` says them.
struct ConversationReplyMetaLine: View {
    let text: String

    var body: some View {
        if !text.isEmpty {
            Text(text)
                .font(.caption)
                .foregroundStyle(.tertiary)
                .lineLimit(1)
        }
    }
}
