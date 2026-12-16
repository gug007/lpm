import SwiftUI

/// The sheet a note on one line of a diff is written in: the line, then what you want
/// to say about it. `save` gets the words, and no words to take the note away.
struct LineNoteForm: View {
    /// What the note is called and where it goes.
    struct Wording {
        let new: String
        let edit: String
        let delete: String
        let footer: String
    }

    @Environment(\.dismiss) private var dismiss
    let place: String
    let code: String
    /// The note's words so far; nil for a new one.
    let existing: String?
    let wording: Wording
    let save: (String) -> Void

    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(code)
                        .font(Font(DiffTypography.codeFont))
                        .lineLimit(4)
                        .foregroundStyle(.secondary)
                } header: {
                    Text(place).textCase(nil)
                }
                Section {
                    TextField("What should change here?", text: $text, axis: .vertical)
                        .lineLimit(4...12)
                        .focused($focused)
                } footer: {
                    Text(wording.footer)
                }
                if existing != nil {
                    Section {
                        Button(wording.delete, role: .destructive) { finish("") }
                    }
                }
            }
            .navigationTitle(existing == nil ? wording.new : wording.edit)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { finish(text) }
                        .fontWeight(.semibold)
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .presentationDetents([.large])
        .onAppear {
            text = existing ?? ""
            focused = true
        }
    }

    private func finish(_ words: String) {
        save(words)
        Haptics.tap()
        dismiss()
    }
}
