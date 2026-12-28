import SwiftUI

/// The note that goes with a preview's answer: the one written, which a tap
/// opens, or the field it's written in — Return keeps it, × leaves it as it was.
/// The desktop's ConversationAskNote.
struct ConversationAskNote: View {
    let note: String
    @Binding var editing: Bool
    let onSave: (String) -> Void
    @State private var text: String
    @FocusState private var focused: Bool

    init(note: String, editing: Binding<Bool>, onSave: @escaping (String) -> Void) {
        self.note = note
        _editing = editing
        self.onSave = onSave
        _text = State(initialValue: note)
    }

    var body: some View {
        if editing {
            let long = AskWords.isTooLong(text)
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    TextField("A note to go with your answer", text: $text)
                        .font(.subheadline)
                        .textInputAutocapitalization(.sentences)
                        .submitLabel(.done)
                        .focused($focused)
                        .onSubmit {
                            guard !long else { return focused = true }
                            onSave(text)
                            editing = false
                        }
                    Button {
                        editing = false
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Close the note")
                }
                .padding(.horizontal, 10)
                .frame(minHeight: 36)
                .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .strokeBorder(Color.orange.opacity(0.45))
                }
                if long {
                    Text(AskWords.noteTooLong)
                        .font(.footnote)
                        .foregroundStyle(.red)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .onAppear { focused = true }
        } else if !note.isEmpty {
            Button {
                text = note
                editing = true
            } label: {
                (Text("Note").fontWeight(.medium).foregroundColor(.secondary)
                    + Text(" · \(note)").foregroundColor(Color(.tertiaryLabel)))
                    .font(.footnote)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Edits the note")
        }
    }
}
