import SwiftUI

/// A turn a plan's limit stopped: which limit, and when it resets where the agent says.
/// Amber, as nothing failed: it goes on once there's room again. The desktop's
/// ConversationLimited.
struct ConversationLimited<Actions: View>: View {
    let text: String
    let at: Date?
    /// The agent's short name.
    let agent: String
    @ViewBuilder let actions: () -> Actions

    private static var step: TimeInterval { 30 }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(PlanLimit.title(text), systemImage: "clock")
                .font(.subheadline.weight(.semibold))
                .labelStyle(ColoredIconLabel(color: .orange))
            Group {
                if let resets = PlanLimit.resets(text, saidAt: at ?? .now) {
                    TimelineView(.explicit(Self.ticks(from: .now, to: resets))) { context in
                        Text("\(PlanLimit.resetWords(resets, now: context.date)) \(agent) stopped before it was done.")
                    }
                } else {
                    Text(text)
                }
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
            .textSelection(.enabled)
            actions()
        }
        .modifier(ConversationFailedFrame(tone: .orange))
    }

    /// Now, and every 30 s until the limit resets.
    static func ticks(from start: Date, to end: Date) -> UnfoldFirstSequence<Date> {
        sequence(first: start) { $0 < end ? min($0.addingTimeInterval(step), end) : nil }
    }
}
