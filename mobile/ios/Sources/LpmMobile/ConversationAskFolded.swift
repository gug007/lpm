import SwiftUI

/// Says how much of a question's start its terminal has no room to draw. The
/// desktop's ConversationAskFolded.
struct ConversationAskFolded: View {
    let rows: Int
    @State private var stays = false

    var body: some View {
        Group {
            if stays {
                Text("The start is cut off: \(rows) more \(rows == 1 ? "line" : "lines") above.")
                    .font(.footnote)
                    .foregroundStyle(.orange)
            }
        }
        .task {
            // The Mac makes room for the whole question almost at once, where it can.
            try? await Task.sleep(for: .seconds(1.5))
            stays = !Task.isCancelled
        }
    }
}
