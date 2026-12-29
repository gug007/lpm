import SwiftUI

/// Over a prompt that asks for a video, in place of the command that does.
struct VideoRequestLabel: View {
    let quality: VideoQuality?

    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: "video").accessibilityHidden(true)
            Text(["Video", quality?.said].compactMap { $0 }.joined(separator: " · "))
        }
        .font(.caption.weight(.medium))
        .foregroundStyle(AgentPause.tint)
    }
}
