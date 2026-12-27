import SwiftUI

/// On a folded run of steps: one of them asks to be let run.
struct ConversationWaitsLabel: View {
    var body: some View {
        Text("· \(ConversationMark.Tone.waiting.word)")
            .font(.subheadline)
            .foregroundStyle(.orange)
            .lineLimit(1)
            .layoutPriority(1)
    }
}
