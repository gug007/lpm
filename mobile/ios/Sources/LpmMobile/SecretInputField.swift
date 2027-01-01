import SwiftUI

/// A hidden value being typed, with a button that shows it.
struct SecretInputField: View {
    /// What the value is, for the button's name.
    let label: String
    let placeholder: String
    @Binding var text: String

    private enum Field { case hidden, shown }
    @FocusState private var focus: Field?
    @State private var shown = false

    var body: some View {
        HStack(spacing: 8) {
            Group {
                if shown {
                    TextField(placeholder, text: $text)
                        .focused($focus, equals: .shown)
                        .font(text.isEmpty ? .body : .body.monospaced())
                } else {
                    SecureField(placeholder, text: $text)
                        .focused($focus, equals: .hidden)
                }
            }
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            Button(action: toggle) {
                Image(systemName: shown ? "eye.slash" : "eye")
                    .foregroundStyle(.secondary)
                    .frame(width: 32, height: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(shown ? "Hide \(label)" : "Show \(label)")
        }
    }

    /// The keyboard stays up over the field that takes its place.
    private func toggle() {
        let typing = focus != nil
        shown.toggle()
        if typing { focus = shown ? .shown : .hidden }
    }
}
