import SwiftUI

/// A video's menu rows that make it anew: from the answer once more, or as it is with a
/// better picture.
struct AnswerVideoMakeButtons: View {
    let video: AnswerVideo
    let onAgain: () -> Void
    let onRemake: (VideoQuality) -> Void

    var body: some View {
        Button(action: onAgain) { Label("Make It Again", systemImage: "arrow.clockwise") }
        if video.stage == .ready {
            ForEach(video.quality?.better ?? []) { quality in
                Button { onRemake(quality) } label: {
                    Label("Make It in \(quality.name) Quality", systemImage: "sparkles.tv")
                    Text("Keeps the script and the voice")
                }
            }
        }
    }
}
