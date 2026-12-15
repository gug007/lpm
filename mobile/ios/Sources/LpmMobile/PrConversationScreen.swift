import SwiftUI

/// A pull request's discussion: each verdict, comment on a line and reply,
/// oldest first.
struct PrConversationScreen: View {
    let number: Int
    let discussion: PrDiscussion?

    var body: some View {
        List {
            if let notes = discussion?.notes, !notes.isEmpty {
                ForEach(notes) { PrNoteRow(note: $0) }
            }
        }
        .overlay {
            if discussion?.notes.isEmpty ?? true {
                ContentUnavailableView("No comments yet", systemImage: "text.bubble",
                                       description: Text("Nobody has commented on #\(number) yet."))
            }
        }
        .navigationTitle("Conversation")
        .navigationBarTitleDisplayMode(.inline)
    }
}
