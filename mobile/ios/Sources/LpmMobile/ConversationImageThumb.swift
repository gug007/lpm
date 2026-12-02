import SwiftUI

/// An image attached to a prompt, small in its bubble, fetched from the Mac as it
/// shows; tapped, it opens full size.
struct ConversationImageThumb: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: String
    let index: Int
    @State private var opened: OpenedImage?

    var body: some View {
        let state = model.conversations.image(source, item: item, index: index)
        Button {
            if case .loaded(_, let full) = state { opened = OpenedImage(image: full) }
        } label: {
            ZStack {
                Color.primary.opacity(0.08)
                switch state {
                case .loaded(let thumb, _):
                    Image(uiImage: thumb).resizable().scaledToFill()
                case .failed:
                    Image(systemName: "photo").foregroundStyle(.secondary)
                case .loading, nil:
                    ProgressView().controlSize(.small)
                }
            }
            .frame(width: 120, height: 84)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Image \(index + 1)")
        .task { await model.conversations.loadImage(source, item: item, index: index) }
        .sheet(item: $opened) { ConversationImageViewer(image: $0.image) }
    }

    private struct OpenedImage: Identifiable {
        let image: UIImage
        var id: ObjectIdentifier { ObjectIdentifier(image) }
    }
}
