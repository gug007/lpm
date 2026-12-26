import SwiftUI

/// An answer's video under it: which step it's on with Stop, its still with Watch, or
/// why it stopped with another go. Each is the same height, so what's being read doesn't
/// move as one turns into the next.
struct AnswerVideoStrip: View {
    @Environment(ConversationVideos.self) private var videos: ConversationVideos?
    let project: String
    /// The answer's entry.
    let item: String

    var body: some View {
        if let videos, let video = videos.made?[item] {
            HStack(spacing: 12) {
                mark(video)
                    .frame(width: 80, height: 45)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 5) {
                    Text(title(video))
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    if video.stage == .making { AnswerVideoSteps(video: video) }
                    detail(video)
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                        .lineLimit(video.stage == .failed ? 2 : 1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
                action(video, videos)
            }
            .padding(10)
            .frame(maxWidth: 460, minHeight: 66)
            .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contextMenu {
                if video.stage != .making {
                    AnswerVideoMakeButtons(video: video) {
                        videos.start(video.item, video.depth, video.quality)
                    } onRemake: { videos.remake(video, $0) }
                    Button(role: .destructive) { videos.remove(video) } label: { Label("Remove", systemImage: "trash") }
                }
            }
            .padding(.top, 4)
        }
    }

    private func title(_ video: AnswerVideo) -> String {
        switch video.stage {
        case .making: return "Making a video"
        case .ready: return video.name
        case .failed: return "The video didn’t finish"
        }
    }

    @ViewBuilder private func detail(_ video: AnswerVideo) -> some View {
        switch video.stage {
        case .making:
            TimelineView(.periodic(from: .now, by: 15)) { clock in
                Text(video.progressLabel(at: clock.date))
            }
        case .ready: Text(video.lengthLabel)
        case .failed: Text(video.failedLabel)
        }
    }

    @ViewBuilder private func mark(_ video: AnswerVideo) -> some View {
        switch video.stage {
        case .making:
            AgentPause.tint.opacity(0.14)
                .overlay { Image(systemName: "video").foregroundStyle(AgentPause.tint) }
        case .failed:
            Color.red.opacity(0.12)
                .overlay { Image(systemName: "exclamationmark.triangle").foregroundStyle(.red) }
        case .ready:
            Color(light: "#EBE5D9", dark: "#EBE5D9")
                .overlay {
                    if let poster = video.media?.poster {
                        ConversationMediaPictureView(project: project, path: poster, small: true)
                    }
                }
                .overlay {
                    Image(systemName: "play.fill")
                        .font(.system(size: 10))
                        .foregroundStyle(.white)
                        .offset(x: 1)
                        .frame(width: 26, height: 26)
                        .background(Circle().fill(Color(white: 0.08).opacity(0.82)))
                }
        }
    }

    @ViewBuilder private func action(_ video: AnswerVideo, _ videos: ConversationVideos) -> some View {
        switch video.stage {
        case .making:
            pill("Stop") { videos.remove(video) }
        case .ready:
            pill("Watch", filled: true) { videos.watching = video }
        case .failed:
            pill("Try Again") { videos.start(video.item, video.depth, video.quality) }
        }
    }

    private func pill(_ label: String, filled: Bool = false, _ run: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            run()
        } label: {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(filled ? Color(light: "#FFFFFF", dark: "#1D1730") : .primary)
                .padding(.horizontal, 14)
                .frame(minHeight: 36)
                .background(filled ? AgentPause.tint : Color.primary.opacity(0.1), in: Capsule())
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .fixedSize()
    }
}
