import SwiftUI

/// Where a new server starts: what its README shows, pasted, fills in the form below.
/// Text that isn't a server stays, with what it takes. The desktop's McpPasteField.
struct McpPasteField: View {
    let onUse: (McpPastedServer) -> Void

    @State private var text = ""
    @State private var failed = false
    @FocusState private var focused: Bool

    private static let prompt = "Paste JSON or a claude mcp add command"

    var body: some View {
        Section {
            HStack(spacing: 10) {
                Image(systemName: "doc.on.clipboard")
                    .foregroundStyle(.secondary)
                    .accessibilityHidden(true)
                TextField(Self.prompt, text: $text)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.done)
                    .focused($focused)
                    .accessibilityLabel(Self.prompt)
                    .onChange(of: text) { old, new in
                        failed = false
                        let pasted = McpServerFormFields.inserted(from: old, to: new)
                        if Self.isPaste(pasted) { use(new) }
                    }
                    .onSubmit { use(text) }
            }
        } footer: {
            VStack(alignment: .leading, spacing: 8) {
                if failed {
                    Text(McpWords.nothingPasted)
                        .foregroundStyle(Color.orange)
                }
                HStack(spacing: 10) {
                    line
                    Text("or fill it in").fixedSize()
                    line
                }
            }
        }
        .onAppear { focused = true }
    }

    /// More than the keyboard finishing a word, which comes with its space: JSON or a
    /// command line.
    static func isPaste(_ inserted: String) -> Bool {
        inserted.count > 1 && (inserted.mcpTrimmed.contains(where: \.isWhitespace) || inserted.contains("{"))
    }

    private var line: some View {
        Rectangle().fill(Color.secondary.opacity(0.3)).frame(height: 1)
    }

    private func use(_ value: String) {
        if let server = McpParse.parsePasted(value) { onUse(server) } else { failed = !value.mcpTrimmed.isEmpty }
    }
}
