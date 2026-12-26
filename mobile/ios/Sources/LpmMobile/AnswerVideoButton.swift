import SwiftUI

/// A reply's Video button: asks how far the video goes, shows how far along it is, then
/// opens it.
struct AnswerVideoButton: View {
    @Environment(AppModel.self) private var model
    let videos: ConversationVideos
    /// The answer's entry.
    let item: String

    var body: some View {
        let video = videos.made?[item]
        switch video?.stage {
        case .making:
            Circle()
                .stroke(AgentPause.tint.opacity(0.28), lineWidth: 2)
                .overlay {
                    Circle()
                        .trim(from: 0, to: video?.progress ?? 0)
                        .stroke(AgentPause.tint, style: StrokeStyle(lineWidth: 2, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                }
                .frame(width: 15, height: 15)
                .frame(width: 34, height: 30)
                .accessibilityElement()
                .accessibilityLabel("Making a Video")
                .accessibilityValue(video?.doingLabel ?? "")
        case .ready:
            Button { videos.watching = video } label: { icon("play.fill", AgentPause.tint) }
                .accessibilityLabel("Watch the Video")
        case .failed, nil:
            Button {
                Haptics.tap()
                if let off = videos.off { model.actionError = off } else { videos.asking = .init(id: item) }
            } label: {
                icon("video", .secondary).opacity(videos.off == nil ? 1 : 0.4)
            }
            .accessibilityLabel("Explain in a Video")
        }
    }

    private func icon(_ name: String, _ tint: Color) -> some View {
        Image(systemName: name)
            .font(.system(size: 15))
            .foregroundStyle(tint)
            .frame(width: 34, height: 30)
            .contentShape(Rectangle())
    }
}
