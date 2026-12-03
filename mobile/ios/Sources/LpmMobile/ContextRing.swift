import SwiftUI

/// How much of a context window is used, as a ring that fills clockwise, amber once
/// little is left.
struct ContextRing: View {
    let usage: ConversationUsage

    var body: some View {
        ZStack {
            Circle().stroke(Color.primary.opacity(0.14), lineWidth: 2.25)
            Circle()
                .trim(from: 0, to: usage.usedFraction)
                .stroke(usage.tint(.secondary), style: StrokeStyle(lineWidth: 2.25, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .padding(1.125)
        .frame(width: 14, height: 14)
        .accessibilityHidden(true)
    }
}
