import SwiftUI

/// Over a prompt that asks for a video, in place of the command that does.
struct VideoRequestLabel: View {
    let quality: VideoQuality?

    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: "video").accessibilityHidden(true)
            Text(quality.flatMap { $0 == .normal ? nil : "Video · \($0.name) quality" } ?? "Video")
        }
        .font(.caption.weight(.medium))
        .foregroundStyle(AgentPause.tint)
    }
}
