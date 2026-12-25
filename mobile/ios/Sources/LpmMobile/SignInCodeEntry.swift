import SwiftUI

/// The code a site asks for while the Mac signs an agent in: typed here, it goes
/// to the Mac over the end-to-end connection, and nothing keeps it.
struct SignInCodeEntry: View {
    let request: SignInRequest
    let macName: String
    let busy: Bool
    let send: (String) -> Void
    /// Nil for a paired server's request: nobody can sign in on a server.
    let signInOnMac: (() -> Void)?
    @State private var code = ""
    @FocusState private var focused: Bool

    private var refused: Bool { request.refusedCodes > 0 && !request.note.isEmpty }
    private var ready: Bool { !code.trimmingCharacters(in: .whitespaces).isEmpty && !busy }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if refused {
                Label(request.note, systemImage: "exclamationmark.triangle")
                    .font(.footnote)
                    .foregroundStyle(.orange)
            }
            Text("\(request.site) asks for the code it sent you, so \(request.waiter) can sign in. It goes to \(macName), and nothing keeps it.")
                .font(.footnote)
                .foregroundStyle(.secondary)
            TextField("Code", text: $code)
                .textContentType(.oneTimeCode)
                .keyboardType(.asciiCapable)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .font(.title3.monospaced())
                .padding(12)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 10))
                .overlay {
                    if refused { RoundedRectangle(cornerRadius: 10).strokeBorder(.orange) }
                }
                .focused($focused)
                .submitLabel(.send)
                .onSubmit { if ready { send(code.trimmingCharacters(in: .whitespaces)) } }
            Button {
                send(code.trimmingCharacters(in: .whitespaces))
            } label: {
                Text("Send to \(macName)").frame(maxWidth: .infinity, minHeight: 34)
            }
            .buttonStyle(.borderedProminent)
            .disabled(!ready)
            if let signInOnMac {
                Button(action: signInOnMac) {
                    Text("Sign in on the Mac instead").frame(maxWidth: .infinity, minHeight: 34)
                }
                .disabled(busy)
            }
        }
        .onAppear { focused = true }
    }
}
