import SwiftUI

/// The Video button's place in a reply's More menu, while it's switched off in the row
/// and there's something to do.
struct AnswerVideoMenuButton: View {
    let videos: ConversationVideos
    /// The answer's entry.
    let item: String

    var body: some View {
        let video = videos.made?[item]
        if let video, video.stage == .ready {
            Button { videos.watching = video } label: { Label("Watch the Video", systemImage: "play.fill") }
        } else if videos.off == nil, video?.stage != .making {
            Button { videos.asking = .init(id: item) } label: { Label("Explain in a Video", systemImage: "video") }
        }
    }
}
