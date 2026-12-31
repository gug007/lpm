import SwiftUI

/// The image a request changes, small; a tap opens it. Nothing is shown for one
/// that can't be read: its name is in the line beside it.
struct GenerateSourceThumb: View {
    @Environment(AppModel.self) private var model
    let request: GenerateRequest
    let source: GenerateRequest.Source
    var side: CGFloat = 64
    @State private var preview: FilePreviewTarget?

    var body: some View {
        if model.conversations.media.picture(project: request.project, path: source.path, version: nil) != .failed {
            Button {
                preview = FilePreviewTarget(project: request.project, path: source.path)
            } label: {
                ConversationMediaPictureView(project: request.project, path: source.path, small: true)
                    .frame(width: side, height: side)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Open \(source.shown)")
            .sheet(item: $preview) { FilePreviewSheet(target: $0).environment(model) }
        }
    }
}

/// Which image a request changes, and what becomes of it.
struct GenerateSourceLine: View {
    let source: GenerateRequest.Source

    var body: some View {
        Text(source.line)
            .font(.footnote)
            .foregroundStyle(source.replaced ? Color.orange : Color.secondary)
    }
}
