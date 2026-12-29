import SwiftUI

/// A bar for each step of a video on its way, the one it's on filled as far as it is.
struct AnswerVideoSteps: View {
    let video: any VideoInProgress
    var track = Color.primary.opacity(0.16)
    var fill = AgentPause.tint

    var body: some View {
        HStack(spacing: 4) {
            ForEach(AnswerVideo.steps.indices, id: \.self) { i in
                Capsule()
                    .fill(track)
                    .overlay {
                        GeometryReader { bar in
                            Capsule()
                                .fill(fill)
                                .frame(width: bar.size.width * (i < video.step ? 1 : i == video.step ? video.stepShare : 0))
                        }
                    }
                    .frame(height: 3)
            }
        }
        .animation(.easeOut(duration: 0.5), value: video.progress)
        .accessibilityHidden(true)
    }
}
