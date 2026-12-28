import SwiftUI

/// A video an answer made: the still explaincast kept, a Play button and its length, or
/// how much is left of one that was left partway. A tap plays it full screen. Its file's
/// name goes under it, but for one with a `title`, which whoever draws it says.
struct ConversationMediaVideo: View {
    let project: String
    let media: ConversationMedia
    var title: String?
    let onOpen: (String) -> Void

    var body: some View {
        let length = media.duration.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 0
        let place = VideoPlaces.shared.place(media.path)
        let left = place > 0 && length > place ? "\(AnswerVideo.clock(length - place)) left" : nil
        VStack(alignment: .leading, spacing: 6) {
            Button { onOpen(media.path) } label: {
                Color.black
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .overlay {
                        if let poster = media.poster {
                            ConversationMediaPictureView(project: project, path: poster, version: media.version, small: true)
                        }
                    }
                    .overlay {
                        Image(systemName: "play.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(.white)
                            .offset(x: 1.5)
                            .frame(width: 54, height: 54)
                            .background(Circle().fill(Color(white: 0.08).opacity(0.82)))
                    }
                    .overlay(alignment: .bottomTrailing) {
                        if length > 0 {
                            Text(left ?? AnswerVideo.clock(length))
                                .font(.system(size: 11, weight: .medium).monospacedDigit())
                                .foregroundStyle(.white)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(RoundedRectangle(cornerRadius: 6).fill(.black.opacity(0.55)))
                                .padding(10)
                        }
                    }
                    .overlay(alignment: .bottomLeading) {
                        if left != nil {
                            Color.white.opacity(0.3)
                                .overlay {
                                    VideoMakingRing.tint.scaleEffect(x: place / length, anchor: .leading)
                                }
                                .frame(height: 3)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Play \(title ?? media.name)")
            .accessibilityValue(left ?? "")
            if title == nil { ConversationMediaCaption(text: media.name) }
        }
    }
}
