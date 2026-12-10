import SwiftUI

/// Paste a server from a README: its JSON (any agent's shape) or the
/// `claude mcp add …` line, and the form fills itself in. The desktop's McpPasteBox.
struct McpPasteBox: View {
    let onUse: (McpPastedServer) -> Void
    let onClose: () -> Void

    @State private var text = ""
    @State private var failed = false
    @FocusState private var focused: Bool

    private static let placeholder = "{ \"mcpServers\": { \"context7\": { \"command\": \"npx\", \"args\": [\"-y\", "
        + "\"@upstash/context7-mcp\"] } } }\n\nor  claude mcp add context7 -- npx -y @upstash/context7-mcp"

    var body: some View {
        Section {
            TextField(Self.placeholder, text: $text, axis: .vertical)
                .lineLimit(4...10)
                .font(.system(.footnote, design: .monospaced))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($focused)
                .accessibilityLabel("Server JSON or mcp add command")
                .onChange(of: text) { old, new in
                    failed = false
                    // A whole server pasted in fills the form at once.
                    let pasted = McpServerFormFields.inserted(from: old, to: new)
                    if pasted.count > 1, McpParse.parsePasted(pasted) != nil { use(pasted) }
                }
            HStack {
                Button("Cancel", action: onClose)
                Spacer()
                Button("Fill in") { use(text) }
                    .fontWeight(.medium)
                    .disabled(text.mcpTrimmed.isEmpty)
            }
            .buttonStyle(.borderless)
        } footer: {
            Text(failed ? "No server found in that. Paste its JSON or its mcp add command."
                        : "Paste a server's JSON or its mcp add command.")
                .foregroundStyle(failed ? Color.orange : Color.secondary)
        }
        .onAppear { focused = true }
    }

    private func use(_ value: String) {
        guard let server = McpParse.parsePasted(value) else {
            failed = true
            return
        }
        onUse(server)
    }
}
