import SwiftUI

/// Pictures an answer names (a screenshot the agent took), small under its words,
/// each in its own shape. A tap opens the file.
struct ConversationMediaShots: View {
    let project: String
    let media: [ConversationMedia]
    let onOpen: (String) -> Void

    private static let height: CGFloat = 160

    var body: some View {
        FlowLayout(spacing: 10) {
            ForEach(media) { shot in
                ConversationMediaPictureView(project: project, path: shot.path, version: shot.version, small: true)
                    .frame(width: min(max(Self.height * (shot.aspect ?? 3 / 4), 90), 300), height: Self.height)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(Color.primary.opacity(0.1)))
                    .opens(shot, onOpen)
            }
        }
    }
}
