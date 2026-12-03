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

/// The agent's mark beside "Working", turning while it works.
struct ConversationWorkingMark: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let provider: String
    var turning = true
    @State private var angle: Double = 0

    var body: some View {
        if let mark = AgentMark(provider) {
            mark
                .frame(width: 15, height: 15)
                .rotationEffect(.degrees(angle))
                .onAppear {
                    guard turning, !reduceMotion else { return }
                    withAnimation(.linear(duration: 2.4).repeatForever(autoreverses: false)) { angle = 360 }
                }
                .accessibilityHidden(true)
        }
    }
}
