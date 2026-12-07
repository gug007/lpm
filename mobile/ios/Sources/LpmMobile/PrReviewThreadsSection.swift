import SwiftUI

/// The review comments still open on the pull request, as the desktop's PR card
/// lists them, each one answered or resolved on GitHub from here.
struct PrReviewThreadsSection: View {
    @Environment(AppModel.self) private var model
    let project: String
    let number: Int
    let threads: [ReviewThread]
    let onReply: (ReviewThread) -> Void
    let onOpen: (ReviewThread) -> Void

    var body: some View {
        Section {
            ForEach(threads) { thread in
                PrReviewThreadRow(
                    thread: thread,
                    busy: model.gitExtras.threadsBusy[thread.id],
                    onOpen: { onOpen(thread) },
                    onReply: { onReply(thread) },
                    onResolve: { model.gitExtras.resolveThread(project, number: number, thread: thread.id) }
                )
            }
        } header: {
            Text(threads.count == 1 ? "1 comment to answer" : "\(threads.count) comments to answer")
        } footer: {
            if let error = model.gitExtras.threadErrors[project] {
                Text(error).foregroundStyle(.red)
            }
        }
    }
}

extension View {
    /// Asks for the reply to `thread`, then sends it to GitHub through the Mac. A
    /// reply that didn't go through comes back in the field.
    func reviewThreadReply(_ thread: Binding<ReviewThread?>, project: String, number: Int) -> some View {
        modifier(ReviewThreadReplyAlert(thread: thread, project: project, number: number))
    }
}

private struct ReviewThreadReplyAlert: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var thread: ReviewThread?
    let project: String
    let number: Int
    @State private var text = ""

    func body(content: Content) -> some View {
        content
            .alert(Text("Reply to \(thread?.comments.first?.author ?? "")"),
                   isPresented: Binding(get: { thread != nil }, set: { if !$0 { thread = nil } }),
                   presenting: thread) { thread in
                TextField("Reply", text: $text)
                Button("Cancel", role: .cancel) {}
                Button("Reply") {
                    model.gitExtras.replyToThread(project, number: number, thread: thread.id, body: text)
                }
                .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .onChange(of: thread?.id) { _, id in
                if let id { text = model.gitExtras.threadDrafts[id] ?? "" }
            }
    }
}
