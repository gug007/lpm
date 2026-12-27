import SwiftUI

/// A video on its way, asked for at `since`, in the player it will be: how far its step is
/// where Play will be, what it's doing and how long is left, and its steps as the bar.
struct VideoMakingFrame: View {
    let project: String
    let video: any VideoInProgress
    let since: Date

    var body: some View {
        VideoStillFrame(project: project, still: video.still, dim: 0.5) {
            VideoMakingRing(video: video)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .overlay(alignment: .bottom) { doing }
        }
    }

    private var doing: some View {
        VStack(spacing: 8) {
            HStack(spacing: 12) {
                Text(video.doingLabel).lineLimit(1)
                Spacer(minLength: 0)
                TimelineView(.periodic(from: .now, by: 15)) { clock in
                    Text(video.clock(since: since, at: clock.date))
                }
                .fixedSize()
            }
            .font(.caption.weight(.medium))
            .monospacedDigit()
            AnswerVideoSteps(video: video, track: .white.opacity(0.26), fill: VideoMakingRing.tint)
        }
        .padding(.horizontal, 14)
        .padding(.top, 40)
        .padding(.bottom, 13)
        .background {
            LinearGradient(colors: [.clear, .black.opacity(0.65), .black.opacity(0.9)],
                           startPoint: .top, endPoint: .bottom)
        }
    }
}
