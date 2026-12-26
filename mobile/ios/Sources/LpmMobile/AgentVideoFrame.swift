import SwiftUI

/// A video with nothing to play yet, in the player it will be: its newest picture under
/// how far it is, or under why it came to nothing.
struct AgentVideoFrame: View {
    let project: String
    let video: AgentVideo
    let since: Date

    var body: some View {
        Color(white: 0.085)
            .aspectRatio(16 / 9, contentMode: .fit)
            .overlay {
                if let still = video.still {
                    ConversationMediaPictureView(project: project, path: still, small: true)
                        .overlay(Color.black.opacity(video.stage == .failed ? 0.75 : 0.5))
                }
            }
            .overlay { if video.stage == .failed { failed } else { AgentVideoRing(video: video) } }
            .overlay(alignment: .bottom) { if video.stage == .making { making } }
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .foregroundStyle(.white)
            .accessibilityElement(children: .combine)
    }

    private var making: some View {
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
            AnswerVideoSteps(video: video, track: .white.opacity(0.26), fill: AgentVideoRing.tint)
        }
        .padding(.horizontal, 14)
        .padding(.top, 40)
        .padding(.bottom, 13)
        .background {
            LinearGradient(colors: [.clear, .black.opacity(0.65), .black.opacity(0.9)],
                           startPoint: .top, endPoint: .bottom)
        }
    }

    private var failed: some View {
        VStack(spacing: 4) {
            Image(systemName: "exclamationmark.triangle")
                .font(.title3)
                .foregroundStyle(Color(light: "#FCA5A5", dark: "#FCA5A5"))
                .padding(.bottom, 4)
                .accessibilityHidden(true)
            Text("The video didn’t finish").font(.subheadline.weight(.semibold))
            Text(video.failedLabel)
                .font(.caption)
                .foregroundStyle(.white.opacity(0.75))
                .multilineTextAlignment(.center)
                .lineLimit(2)
        }
        .padding(.horizontal, 20)
    }
}
