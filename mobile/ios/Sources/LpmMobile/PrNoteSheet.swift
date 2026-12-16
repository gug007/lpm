import SwiftUI

/// A note on one line of a pull request. Saved notes go with your review; an
/// emptied one goes away.
struct PrNoteSheet: View {
    @Environment(AppModel.self) private var model
    let key: PrKey
    let target: PrNoteTarget

    private static let wording = LineNoteForm.Wording(
        new: "New Note", edit: "Edit Note", delete: "Delete Note",
        footer: "Your notes go to GitHub with your review, each on its line."
    )

    private var store: PrReviewStore { model.prReview }

    var body: some View {
        LineNoteForm(place: "\((target.path as NSString).lastPathComponent), line \(target.line)",
                     code: target.code, existing: store.note(key, id: target.id)?.body,
                     wording: Self.wording) { words in
            store.setNote(key, PrLineNote(path: target.path, line: target.line, side: target.side, body: words),
                          on: target.commit)
        }
    }
}
