import SwiftUI

/// The Video button's place in a reply's More menu, while it's switched off in the row
/// and there's something to do.
struct AnswerVideoMenuButton: View {
    let videos: ConversationVideos
    /// The answer's entry.
    let item: String

    var body: some View {
        let stage = videos.made?[item]?.stage
        if videos.off == nil, stage == nil || stage == .failed {
            Button { videos.asking = .init(id: item) } label: { Label("Explain in a Video", systemImage: "video") }
        }
    }
}
