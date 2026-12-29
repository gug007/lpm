import SwiftUI

/// One video the agent makes, asked for at `since`: the player it will be, the same size
/// from the start, with how far it is where Play will be. The desktop's AgentVideoFigure.
struct AgentVideoFigure: View {
    @Environment(ConversationVideos.self) private var videos: ConversationVideos?
    let id: String
    let since: Date
    /// It's one of two or more.
    let several: Bool
    let actions: ConversationRowActions
    /// The run it was asked to stop, or try again: a later one can be asked again.
    @State private var askedOf: Date?

    var body: some View {
        if let video = videos?.agent[id] {
            VStack(alignment: .leading, spacing: 4) {
                if let media = video.media {
                    ConversationMediaVideo(project: actions.source.project, media: media, title: video.title,
                                           onOpen: actions.onOpenPath)
                } else {
                    AgentVideoFrame(project: actions.source.project, video: video, since: since)
                }
                HStack(spacing: 8) {
                    Text(video.caption(several: several))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    action(video)
                }
                .frame(minHeight: 40)
            }
        }
    }

    @ViewBuilder private func action(_ video: AgentVideo) -> some View {
        let asked = askedOf == video.runAt
        switch video.stage {
        case .ready: EmptyView()
        case .making:
            pill(asked ? "Stopping…" : "Stop", asked: asked) { ask(video.stopAsk(several: several), video) }
        case .failed:
            pill("Try Again", asked: asked) { ask(video.againAsk(several: several), video) }
        }
    }

    /// Its agent makes it, so stopping it, or another go at it, is asked of the agent.
    private func ask(_ words: String, _ video: AgentVideo) {
        Haptics.tap()
        if actions.onSend(words) { askedOf = video.runAt }
    }

    private func pill(_ label: String, asked: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Text(label)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.primary)
                .padding(.horizontal, 13)
                .frame(minHeight: 32)
                .background(Color.primary.opacity(0.1), in: Capsule())
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .fixedSize()
        .disabled(asked)
        .opacity(asked ? 0.6 : 1)
    }
}
