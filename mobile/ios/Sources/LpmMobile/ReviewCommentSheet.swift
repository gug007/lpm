import SwiftUI

/// A comment being written, with the diff its line was read from.
struct ReviewCommentDraft: Identifiable {
    let comment: ReviewComment
    /// The scope it's kept under: the project, or its branch.
    let key: String
    let diff: String?

    var id: UUID { comment.id }
}

/// A comment on a line of a project's changes, kept until it's sent to an agent.
struct ReviewCommentSheet: View {
    @Environment(AppModel.self) private var model
    @AppStorage("gitReview.commented") private var commented = false
    let draft: ReviewCommentDraft

    private static let wording = LineNoteForm.Wording(
        new: "New Comment", edit: "Edit Comment", delete: "Delete Comment",
        footer: "Your comments go to the agent together, each with its file and line."
    )

    private var comment: ReviewComment { draft.comment }
    private var place: String {
        let name = (comment.path as NSString).lastPathComponent
        guard let line = comment.line else { return name }
        return "\(name), \(comment.side == .left ? "old line" : "line") \(line)"
    }

    var body: some View {
        LineNoteForm(place: place, code: comment.code, existing: comment.body.isEmpty ? nil : comment.body,
                     wording: Self.wording) { words in
            var written = comment
            written.body = words
            model.reviewComments.save(written, in: draft.key, on: draft.diff)
            commented = true
        }
    }
}
