import SwiftUI

/// A step's long-press menu. On its own so only an opened menu reads the step's
/// detail, rather than every step line each time any detail loads.
struct ConversationStepMenu: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    /// The step's line, as read aloud.
    let spoken: String
    let onOpenPath: (String) -> Void

    var body: some View {
        Button { UIPasteboard.general.string = spoken } label: { Label("Copy", systemImage: "doc.on.doc") }
        if tool.what == "run", !tool.subject.isEmpty {
            Button { Task { await model.copyCommand(source, item) } } label: {
                Label("Copy Command", systemImage: "terminal")
            }
        }
        if case .parts(let parts) = model.conversations.detail(source, item), let output = parts.last, parts.count > 1 {
            Button { UIPasteboard.general.string = output.text } label: {
                Label("Copy Output", systemImage: "text.alignleft")
            }
        }
        if !tool.path.isEmpty {
            Button { UIPasteboard.general.string = tool.path } label: { Label("Copy Path", systemImage: "link") }
            Button { onOpenPath(tool.path) } label: { Label("Open File", systemImage: "doc.text") }
        }
        if !tool.link.isEmpty {
            Button { UIPasteboard.general.string = tool.link } label: { Label("Copy Link", systemImage: "link") }
        }
    }
}
