import SwiftUI

/// An agent's video that came to nothing: why, over the last there was to see of it.
struct AgentVideoFailed: View {
    let project: String
    let video: AgentVideo

    var body: some View {
        VideoStillFrame(project: project, still: video.still, dim: 0.75) {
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
}
