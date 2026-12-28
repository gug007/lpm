import SwiftUI

/// What one edit of a turn did to a file, read when its row in the files list opens:
/// the desktop's ConversationChangedFileEdit.
struct ConversationChangedFileEdit: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: ConversationItem
    let path: String

    var body: some View {
        let detail = model.conversations.detail(source, item)
        Group {
            switch detail {
            case .parts(let parts):
                if let at = parts.changeIndex {
                    ConversationPartView(part: parts[at].unlabeled, ext: (path as NSString).pathExtension,
                                         rest: model.conversations.rest(source, item, at))
                } else {
                    note("This edit has no diff to show.")
                }
            case .failed:
                note("Couldn't read this edit.")
            case .loading, nil:
                note("Loading…")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .fills(detail?.isHere == true)
        .task { await model.conversations.loadDetail(source, item) }
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.caption).foregroundStyle(.secondary)
    }
}
