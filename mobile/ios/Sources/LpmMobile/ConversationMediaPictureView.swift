import SwiftUI

/// A picture an answer names, filling the box it's given: a soft pulse while it
/// comes off the Mac, and a quiet note once the file is gone.
struct ConversationMediaPictureView: View {
    @Environment(AppModel.self) private var model
    let project: String
    let path: String
    /// The file's, where the Mac says (`ConversationMedia.version`).
    var version: Int?
    var small = false
    @State private var pulse = false

    var body: some View {
        let state = model.conversations.media.picture(project: project, path: path, version: version)
        Color.primary.opacity(0.08)
            .overlay {
                switch state {
                case .loaded(let image):
                    Image(uiImage: image).resizable().scaledToFill()
                case .failed:
                    VStack(spacing: 4) {
                        Image(systemName: "photo")
                        if !small { Text("Moved or deleted").font(.caption) }
                    }
                    .foregroundStyle(.secondary)
                case .loading, nil:
                    Color.primary.opacity(pulse ? 0.06 : 0)
                        .onAppear {
                            withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true }
                        }
                }
            }
            .clipped()
            .task(id: ConversationMediaStore.key(project, path, version)) {
                model.conversations.media.load(project: project, path: path, version: version)
            }
    }
}
