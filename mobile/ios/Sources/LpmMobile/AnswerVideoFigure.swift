import SwiftUI

/// An answer's video under it: on its way, ready to play, or stopped, each the size of the
/// player, so what's being read doesn't move as one turns into the next. The desktop's
/// AnswerVideoFigure.
struct AnswerVideoFigure: View {
    @Environment(ConversationVideos.self) private var videos: ConversationVideos?
    let project: String
    /// The answer's entry.
    let item: String

    var body: some View {
        if let videos, let video = videos.made?[item] {
            VStack(alignment: .leading, spacing: 4) {
                picture(video, videos)
                HStack(spacing: 8) {
                    Text(caption(video))
                        .font(.caption)
                        .foregroundStyle(video.stage == .failed ? Color.red : .secondary)
                        .lineLimit(video.stage == .failed ? 2 : 1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    actions(video, videos)
                }
                .frame(minHeight: 40)
                if let unfinished = video.unfinished {
                    HStack(spacing: 8) {
                        Text("The new video didn’t finish · \(unfinished.why)")
                            .font(.caption)
                            .foregroundStyle(.red)
                            .lineLimit(2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        dismiss { videos.remove(unfinished.id) }
                    }
                }
            }
            .padding(.top, 4)
        }
    }

    @ViewBuilder private func picture(_ video: AnswerVideo, _ videos: ConversationVideos) -> some View {
        switch video.stage {
        case .making:
            VideoMakingFrame(project: project, video: video, since: video.startedAt)
        case .ready:
            if let media = video.media {
                ConversationMediaVideo(project: project, media: media, title: video.name) { _ in
                    videos.watching = video
                }
            }
        case .failed:
            VideoStillFrame(project: project, still: video.still, dim: 0.6) {
                Image(systemName: "exclamationmark.triangle")
                    .font(.title2)
                    .accessibilityLabel("The video didn’t finish")
            }
        }
    }

    private func caption(_ video: AnswerVideo) -> String {
        switch video.stage {
        case .making: return "Making a video of this answer"
        case .ready: return video.name
        case .failed: return video.failedLabel
        }
    }

    @ViewBuilder private func actions(_ video: AnswerVideo, _ videos: ConversationVideos) -> some View {
        switch video.stage {
        case .making:
            VideoPill("Stop") { videos.remove(video.id) }
        case .ready:
            if video.quality == .low, let sharper = video.quality?.better.first {
                VideoPill("Make It Sharper") { videos.remake(video, sharper) }
                    .accessibilityHint("Makes it in \(sharper.name) quality. Keeps the script and the voice.")
            }
            Menu {
                AnswerVideoMakeButtons(video: video) {
                    videos.start(video.item, video.depth, video.quality)
                } onRemake: { videos.remake(video, $0) }
                Divider()
                Button(role: .destructive) { videos.remove(video.id) } label: { Label("Remove", systemImage: "trash") }
            } label: {
                icon("ellipsis")
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Video Options")
        case .failed:
            VideoPill("Try Again") { videos.start(video.item, video.depth, video.quality) }
            dismiss { videos.remove(video.id) }
        }
    }

    private func dismiss(_ run: @escaping () -> Void) -> some View {
        Button(action: run) { icon("xmark") }
            .buttonStyle(.plain)
            .accessibilityLabel("Dismiss")
    }

    private func icon(_ name: String) -> some View {
        Image(systemName: name)
            .font(.system(size: 15))
            .foregroundStyle(.secondary)
            .frame(width: 34, height: 32)
            .contentShape(Rectangle())
    }
}
