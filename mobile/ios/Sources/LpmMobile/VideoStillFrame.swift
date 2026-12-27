import SwiftUI

/// A video with nothing to play, the size of the player: its newest picture, dimmed under
/// what's said `over` it.
struct VideoStillFrame<Over: View>: View {
    let project: String
    let still: String?
    let dim: Double
    @ViewBuilder let over: Over

    var body: some View {
        Color(white: 0.085)
            .aspectRatio(16 / 9, contentMode: .fit)
            .overlay {
                if let still {
                    ConversationMediaPictureView(project: project, path: still, small: true)
                        .overlay(Color.black.opacity(dim))
                }
            }
            .overlay { over }
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .foregroundStyle(.white)
            .accessibilityElement(children: .combine)
    }
}
