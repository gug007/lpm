import SwiftUI

/// A reply's line: its actions, what its turn took, and on the session's last one Mark
/// as Read at the far end. Its own view, so a status the Mac pushes draws only this
/// again and not the reply's Markdown.
struct ConversationReplyLine<Actions: View, Meta: View>: View {
    @Environment(AppModel.self) private var model
    /// The tab this line marks read; nil on every reply but the last.
    let marks: AnswerSource?
    let hasMeta: Bool
    @ViewBuilder let actions: Actions
    @ViewBuilder let meta: Meta

    var body: some View {
        if let marks, let mark = model.readMark(marks) {
            let control = ConversationReadMark(mark: mark, source: marks)
            if hasMeta {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 4) {
                        actions
                        meta.fixedSize()
                        Spacer(minLength: 4)
                        control
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        marked(control)
                        meta
                    }
                }
            } else {
                marked(control)
            }
        } else if hasMeta {
            // Beside the actions where the row has room for both, else under them.
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 4) {
                    actions
                    meta.fixedSize()
                }
                VStack(alignment: .leading, spacing: 2) {
                    actions
                    meta
                }
            }
        } else {
            actions
        }
    }

    private func marked(_ control: ConversationReadMark) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) {
                actions
                Spacer(minLength: 4)
                control
            }
            VStack(alignment: .trailing, spacing: 2) {
                actions.frame(maxWidth: .infinity, alignment: .leading)
                control
            }
        }
    }
}
