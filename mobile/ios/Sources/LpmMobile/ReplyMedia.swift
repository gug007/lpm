import SwiftUI

/// The pictures and videos a reply names, under its words as in its conversation:
/// what lpm made large, the rest small. The phone keeps only a reply's words, so
/// they're asked of the Mac as the reply opens. A tap opens the file.
struct ReplyMedia: View {
    @Environment(AppModel.self) private var model
    let project: String
    let terminal: String
    let text: String
    /// What the answer with these words names: none is shown under other words.
    @State private var shown: (text: String, made: [ConversationMedia], named: [ConversationMedia])?
    @State private var preview: FilePreviewTarget?

    var body: some View {
        let made = shown?.text == text ? shown?.made ?? [] : []
        let named = shown?.text == text ? shown?.named ?? [] : []
        VStack(alignment: .leading, spacing: 8) {
            if !made.isEmpty {
                ConversationMediaMade(project: project, media: made, onOpen: open)
            }
            if !named.isEmpty {
                ConversationMediaShots(project: project, media: named, onOpen: open)
            }
        }
        .padding(.top, made.isEmpty && named.isEmpty ? 0 : 16)
        .task(id: "\(model.connection == .ready)\u{0}\(text)") { await load() }
        .sheet(item: $preview) { FilePreviewSheet(target: $0).environment(model) }
    }

    private func open(_ path: String) {
        Haptics.tap()
        preview = FilePreviewTarget(project: project, path: path)
    }

    /// The newest answer is this reply's while its words match what the phone keeps.
    private func load() async {
        guard model.connection == .ready, let source = model.replySource(terminal: terminal, project: project),
              let answer = try? await model.recentAnswers(source, limit: 1).first,
              AgentAnswerStore.kept(answer.text) == text else { return }
        let placed = ConversationMedia.placed(answer.media)
        shown = (text, placed.made, placed.named)
    }
}
