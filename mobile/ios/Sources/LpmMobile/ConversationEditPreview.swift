import SwiftUI

/// The diff of the newest edit in the turn the agent is working on, under its line:
/// its first lines, the rest on asking, and the way to the whole diff. The desktop's
/// ConversationEditPreview.
struct ConversationEditPreview: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: ConversationItem
    let path: String
    let onReview: (String?) -> Void

    private static let lines = 6

    private var part: ConversationPart? {
        guard case .parts(let parts) = model.conversations.detail(source, item) else { return nil }
        // Unlabelled: the line above says what it is.
        let part = parts.first { $0.style == .diff } ?? parts.first { $0.label == "Contents" }
        return part.map { ConversationPart(["style": $0.style.rawValue, "text": $0.text]) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let part {
                ConversationPartView(part: part, ext: (path as NSString).pathExtension, fold: Self.lines)
                Button("Open Diff") { onReview(model.projectPath(of: path, in: source.project)) }
                    .font(.footnote.weight(.semibold))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: item.tool?.state) { await model.conversations.loadDetail(source, item) }
    }
}

extension ConversationEditPreview {
    /// The edit a turn the agent is still working on shows the diff of: its newest, so
    /// a wrong change can be caught as it lands (the desktop's conversation/preview.ts).
    static func previewed(_ items: [ConversationItem]) -> String? {
        for item in items.reversed() {
            if item.prompt != nil { return nil }
            if let tool = item.tool, tool.what == "edit", !tool.path.isEmpty, tool.state != .failed {
                return item.id
            }
        }
        return nil
    }
}
