import SwiftUI

/// Your comment under its line. `loose` is one whose line the diff no longer shows, at
/// the top of its file with the code it was about.
struct ReviewCommentCard: View {
    let comment: ReviewComment
    var loose = false
    let onEdit: (ReviewComment) -> Void

    private var title: String {
        guard loose else { return "Your comment" }
        return comment.line.map { "Your comment on line \($0)" } ?? "Your comment on code that changed since"
    }

    var body: some View {
        LineNoteCard(title: title, text: comment.body, code: loose ? comment.code : nil,
                     spoken: (comment.line.map { "Your comment on line \($0): " } ?? "\(title): ") + comment.body) {
            onEdit(comment)
        }
    }
}
