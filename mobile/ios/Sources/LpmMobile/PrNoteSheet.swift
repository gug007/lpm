import SwiftUI

/// A note on one line of a pull request: the line, then what you want to say
/// about it. Saved notes go with your review; an emptied one goes away.
struct PrNoteSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let key: PrKey
    let target: PrNoteTarget

    @State private var text = ""
    @FocusState private var focused: Bool

    private var store: PrReviewStore { model.prReview }
    private var existing: PrLineNote? { store.note(key, id: target.id) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(target.code)
                        .font(Font(DiffTypography.codeFont))
                        .lineLimit(4)
                        .foregroundStyle(.secondary)
                } header: {
                    Text("\((target.path as NSString).lastPathComponent), line \(target.line)").textCase(nil)
                }
                Section {
                    TextField("What should change here?", text: $text, axis: .vertical)
                        .lineLimit(4...12)
                        .focused($focused)
                } footer: {
                    Text("Your notes go to GitHub with your review, each on its line.")
                }
                if existing != nil {
                    Section {
                        Button("Delete Note", role: .destructive) {
                            save("")
                        }
                    }
                }
            }
            .navigationTitle(existing == nil ? "New Note" : "Edit Note")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(text) }
                        .fontWeight(.semibold)
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .presentationDetents([.large])
        .onAppear {
            text = existing?.body ?? ""
            focused = true
        }
    }

    private func save(_ body: String) {
        store.setNote(key, PrLineNote(path: target.path, line: target.line, side: target.side, body: body),
                      on: target.commit)
        Haptics.tap()
        dismiss()
    }
}
