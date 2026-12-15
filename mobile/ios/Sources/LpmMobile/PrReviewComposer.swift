import SwiftUI

/// The review at the foot of a pull request: Comment, Approve or Request changes,
/// a summary, the notes left on lines, and Submit review. On your own pull
/// request GitHub only takes a comment.
struct PrReviewComposer: View {
    @Environment(AppModel.self) private var model
    let key: PrKey
    let mine: Bool
    let noteCount: Int
    let onFiles: () -> Void

    private var store: PrReviewStore { model.prReview }
    private var draft: Binding<PrReviewDraft> {
        Binding(get: { store.drafts[key] ?? PrReviewDraft(verdict: mine ? .comment : .approve) },
                set: { store.drafts[key] = $0; store.submitErrors[key] = nil })
    }
    private var verdict: PrVerdict { mine ? .comment : draft.wrappedValue.verdict }
    private var sending: Bool { store.submitting.contains(key) }
    private var body_: String { draft.wrappedValue.body.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// GitHub wants words with Request changes, and something with Comment.
    private var ready: Bool {
        switch verdict {
        case .approve: true
        case .changes: !body_.isEmpty
        case .comment: !body_.isEmpty || noteCount > 0
        }
    }

    var body: some View {
        Section {
            if !mine {
                Picker("Review", selection: draft.verdict) {
                    ForEach(PrVerdict.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                .listRowSeparator(.hidden)
            }
            TextField(placeholder, text: draft.body, axis: .vertical)
                .lineLimit(3...8)
                .disabled(sending)
            if store.newCommits.contains(key) {
                Button(action: onFiles) {
                    Label("New commits came in. Look at the files again before you send your review.",
                          systemImage: "exclamationmark.circle")
                        .font(.subheadline)
                }
                .tint(.orange)
            }
            if noteCount > 0 {
                Button(action: onFiles) {
                    Label(noteCount == 1 ? "1 note on a line goes with it" : "\(noteCount) notes on lines go with it",
                          systemImage: "text.bubble")
                        .font(.subheadline)
                }
            }
            Button {
                Haptics.tap()
                if mine { store.drafts[key] = PrReviewDraft(verdict: .comment, body: draft.wrappedValue.body) }
                store.submit(key)
            } label: {
                HStack {
                    Spacer()
                    if sending { ProgressView().tint(.white) }
                    Text(sending ? "Sending…" : "Submit review").fontWeight(.semibold)
                    Spacer()
                }
            }
            .buttonStyle(.borderedProminent)
            .tint(tint)
            .controlSize(.large)
            .disabled(!ready || sending)
            .listRowInsets(EdgeInsets(top: 8, leading: 12, bottom: 8, trailing: 12))
        } header: {
            Text("Your review")
        } footer: {
            if let error = store.submitErrors[key] {
                Text(error).foregroundStyle(.red)
            } else if mine {
                Text("This is your pull request, so GitHub takes a comment but not an approval.")
            } else if verdict == .changes, body_.isEmpty {
                Text("Say what needs to change.")
            }
        }
    }

    private var placeholder: String {
        switch verdict {
        case .approve: "Leave a comment (optional)"
        case .changes: "What needs to change?"
        case .comment: "Leave a comment"
        }
    }

    private var tint: Color {
        switch verdict {
        case .approve: .green
        case .changes: .orange
        case .comment: .accentColor
        }
    }
}
