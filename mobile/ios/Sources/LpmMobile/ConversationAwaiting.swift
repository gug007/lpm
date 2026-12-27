import SwiftUI

/// Where the agent's answer to the newest prompt will land, until it writes one, as
/// the desktop shows it (ConversationAwaiting.tsx).
struct ConversationAwaiting: View {
    private static let shares: [CGFloat] = [0.74, 0.58, 0.36]

    var body: some View {
        GeometryReader { geo in
            VStack(alignment: .leading, spacing: 10) {
                ForEach(Self.shares, id: \.self) { share in
                    SkeletonBar(width: geo.size.width * share, height: 10)
                }
            }
        }
        .frame(height: 50)
        .padding(.top, 4)
        .shimmer()
        .accessibilityHidden(true)
    }
}

/// The agent's mark beside "Working", breathing while it works.
struct ConversationWorkingMark: View {
    @StillMotion private var stillMotion
    let provider: String
    var breathing = true

    var body: some View {
        if let mark = AgentMark(provider) {
            let still = mark.frame(width: 13, height: 13).accessibilityHidden(true)
            if breathing, !stillMotion {
                still.phaseAnimator([false, true]) { view, full in
                    view.scaleEffect(full ? 1 : 0.84).opacity(full ? 1 : 0.5)
                } animation: { _ in .easeInOut(duration: 0.9) }
                // A line that moves takes its mark along at once, not at its breath's pace.
                .geometryGroup()
            } else {
                still
            }
        }
    }
}
