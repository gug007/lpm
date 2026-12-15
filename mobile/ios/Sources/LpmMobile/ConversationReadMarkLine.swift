import SwiftUI

/// Mark as Read on a line of its own, under a session that ended without a reply.
struct ConversationReadMarkLine: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource

    var body: some View {
        if let mark = model.readMark(source) {
            ConversationReadMark(mark: mark, source: source)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
    }
}
