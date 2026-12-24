import SwiftUI

/// A bar for each step of a video on its way, filled up to the one it's on.
struct AnswerVideoSteps: View {
    let step: Int

    var body: some View {
        HStack(spacing: 4) {
            ForEach(AnswerVideo.steps.indices, id: \.self) { i in
                Capsule()
                    .fill(Color.primary.opacity(0.16))
                    .overlay {
                        GeometryReader { bar in
                            Capsule()
                                .fill(AgentPause.tint)
                                .frame(width: bar.size.width * (i < step ? 1 : i == step ? 0.5 : 0))
                        }
                    }
                    .frame(height: 3)
            }
        }
        .animation(.easeOut(duration: 0.5), value: step)
        .accessibilityHidden(true)
    }
}
