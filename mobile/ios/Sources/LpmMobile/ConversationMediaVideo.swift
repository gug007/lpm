import SwiftUI

/// A video an answer made: the still explaincast kept, a Play button and its
/// length. A tap plays it full screen. Its file's name goes under it, but for one with a
/// `title`, which whoever draws it says.
struct ConversationMediaVideo: View {
    let project: String
    let media: ConversationMedia
    var title: String?
    let onOpen: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { onOpen(media.path) } label: {
                Color.black
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .overlay {
                        if let poster = media.poster {
                            ConversationMediaPictureView(project: project, path: poster, small: true)
                        }
                    }
                    .overlay {
                        Image(systemName: "play.fill")
                            .font(.system(size: 18))
                            .foregroundStyle(Color(white: 0.08))
                            .offset(x: 1.5)
                            .frame(width: 50, height: 50)
                            .background(Circle().fill(.white.opacity(0.92)))
                            .shadow(color: .black.opacity(0.15), radius: 7, y: 4)
                    }
                    .overlay(alignment: .bottomTrailing) {
                        if let duration = media.duration, duration.isFinite, duration > 0 {
                            Text(MacKeepAwake.clock(duration, rounding: .toNearestOrAwayFromZero))
                                .font(.system(size: 11, weight: .medium).monospacedDigit())
                                .foregroundStyle(.white)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(RoundedRectangle(cornerRadius: 6).fill(.black.opacity(0.55)))
                                .padding(10)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Play \(title ?? media.name)")
            if title == nil { ConversationMediaCaption(text: media.name) }
        }
    }
}
