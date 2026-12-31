import SwiftUI

/// What lpm made for an answer, under its words: each video and sound, then the image
/// alone at its own shape or several in a grid, each named, as on the Mac. A tap opens
/// the file, which can be put in the message from there.
struct ConversationMediaMade: View {
    let project: String
    let media: [ConversationMedia]
    let onOpen: (String) -> Void

    var body: some View {
        let images = media.filter { $0.kind == .image }
        VStack(alignment: .leading, spacing: 16) {
            ForEach(media.filter { $0.kind == .video }) { video in
                ConversationMediaVideo(project: project, media: video, onOpen: onOpen)
            }
            ForEach(media.filter { $0.kind == .audio }) { sound in
                ConversationMediaSound(media: sound, onOpen: onOpen)
            }
            if images.count == 1, let image = images.first {
                single(image)
            } else if images.count > 1 {
                grid(images)
            }
        }
    }

    private func single(_ image: ConversationMedia) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ConversationMediaPictureView(project: project, path: image.path, version: image.version)
                .aspectRatio(image.aspect ?? 3 / 2, contentMode: .fit)
                .frame(maxWidth: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .opens(image, onOpen)
            ConversationMediaCaption(text: image.name)
        }
    }

    private func grid(_ images: [ConversationMedia]) -> some View {
        let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: min(images.count, 4))
        return LazyVGrid(columns: columns, spacing: 12) {
            ForEach(images) { image in
                VStack(alignment: .leading, spacing: 5) {
                    Color.clear
                        .aspectRatio(1, contentMode: .fit)
                        .overlay { ConversationMediaPictureView(project: project, path: image.path, version: image.version, small: true) }
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .opens(image, onOpen)
                    ConversationMediaCaption(text: image.name).accessibilityHidden(true)
                }
            }
        }
    }
}

/// A file's name under what an answer shows.
struct ConversationMediaCaption: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .truncationMode(.middle)
    }
}

extension View {
    /// Opens the file on a tap, named for VoiceOver.
    func opens(_ media: ConversationMedia, _ onOpen: @escaping (String) -> Void) -> some View {
        Button { onOpen(media.path) } label: { self }
            .buttonStyle(.plain)
            .accessibilityLabel("\(media.name), full screen")
    }
}
