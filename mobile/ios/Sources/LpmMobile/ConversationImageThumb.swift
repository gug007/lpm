import SwiftUI

/// An image attached to a prompt, small in its bubble, whole and in its own shape,
/// fetched from the Mac as it shows; tapped, it opens full size.
struct ConversationImageThumb: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: String
    let index: Int
    @State private var opened: OpenedImage?

    var body: some View {
        let state = model.conversations.image(source, item: item, index: index)
        let size = Self.frame(state)
        Button {
            if case .loaded(_, let full) = state { opened = OpenedImage(image: full) }
        } label: {
            ZStack {
                Color.primary.opacity(0.08)
                switch state {
                case .loaded(let thumb, _):
                    Image(uiImage: thumb).resizable().scaledToFit()
                case .failed:
                    Image(systemName: "photo").foregroundStyle(.secondary)
                case .loading, nil:
                    ProgressView().controlSize(.small)
                }
            }
            .frame(width: size.width, height: size.height)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Image \(index + 1)")
        .task { await model.conversations.loadImage(source, item: item, index: index) }
        .sheet(item: $opened) { ConversationImageViewer(image: $0.image) }
    }

    /// The image in its own shape, at most 240×220 points and at least 48 on a side,
    /// a sliver of one shown whole on a backing; 120×84 until it's here.
    static func frame(_ size: CGSize) -> CGSize {
        guard size.width > 0, size.height > 0 else { return CGSize(width: 120, height: 84) }
        let scale = min(1, 240 / size.width, 220 / size.height)
        return CGSize(width: max(48, size.width * scale), height: max(48, size.height * scale))
    }

    private static func frame(_ state: ConversationImage?) -> CGSize {
        if case .loaded(_, let full) = state { return frame(full.size) }
        return frame(.zero)
    }

    private struct OpenedImage: Identifiable {
        let image: UIImage
        var id: ObjectIdentifier { ObjectIdentifier(image) }
    }
}
