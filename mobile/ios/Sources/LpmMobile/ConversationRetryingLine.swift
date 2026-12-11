import SwiftUI

/// The agent can't get its answer and tries again by itself: when it next does, how
/// many tries it has left before the turn stops, and why, as the desktop's Working
/// line says it (ConversationRetrying.tsx).
struct ConversationRetryingLine: View {
    let provider: String
    let reason: String
    let next: Date
    let attempt: Int
    let of: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                ConversationWorkingMark(provider: provider)
                Text("Retrying").fontWeight(.semibold).foregroundStyle(.orange)
                TimelineView(.periodic(from: next, by: 1)) { context in
                    Text("\(ConversationHeld.countdown(to: next, now: context.date)) · attempt \(attempt) of \(of)")
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                }
            }
            .font(.subheadline)
            if !reason.isEmpty {
                Text(reason)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
