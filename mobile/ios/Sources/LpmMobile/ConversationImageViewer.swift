import SwiftUI

/// The images attached to a prompt at full size, one at a time from `index` on, to swipe
/// through, pinch closer and share.
struct ConversationImageViewer: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let source: AnswerSource
    let item: String
    let count: Int
    @State var index: Int

    private func state(_ index: Int) -> ConversationImage? { model.conversations.image(source, item: item, index: index) }

    /// All but those that couldn't be read.
    private var shown: [Int] {
        (0..<count).filter { index in
            if case .failed? = state(index) { return false }
            return true
        }
    }

    var body: some View {
        let shown = shown
        NavigationStack {
            Group {
                if shown.count > 1 {
                    TabView(selection: $index) {
                        ForEach(shown, id: \.self) { page($0).tag($0) }
                    }
                    .tabViewStyle(.page(indexDisplayMode: .never))
                } else {
                    page(index)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.black)
            .navigationTitle(shown.count > 1
                ? shown.firstIndex(of: index).map { "\($0 + 1) of \(shown.count)" } ?? "" : "")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if case .loaded(_, let image)? = state(index) {
                        ShareLink(item: Image(uiImage: image), preview: SharePreview("Image", image: Image(uiImage: image)))
                    }
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbarColorScheme(.dark, for: .navigationBar)
        }
    }

    @ViewBuilder
    private func page(_ index: Int) -> some View {
        if case .loaded(_, let image)? = state(index) {
            ConversationImagePage(image: image)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Image \(index + 1)")
                .accessibilityAddTraits(.isImage)
        } else {
            ProgressView().tint(.white)
                .task { await model.conversations.loadImage(source, item: item, index: index) }
        }
    }
}
