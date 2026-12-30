import SwiftUI

/// Environment variables or headers, a name and a value each. A value can come
/// from the shell the agent runs in (`${NAME}`) instead of sitting in the file;
/// one already written in the file shows as dots and stays unless replaced. The
/// desktop's McpEnvRows.
struct McpEntryRows: View {
    let label: String
    /// "variable" or "header", for the buttons and placeholders.
    let noun: String
    @Binding var entries: [McpEntryDraft]
    let invalid: Bool
    /// Said under a key, token or password written as text; nil says nothing.
    let secretNote: String?

    var body: some View {
        Section {
            ForEach($entries) { $entry in
                McpEntryRow(entry: $entry, noun: noun, secretNote: entry.isSecretText ? secretNote : nil) {
                    entries.removeAll { $0.id == entry.id }
                }
            }
            Button { entries.append(.blank()) } label: {
                Label("Add \(noun)", systemImage: "plus")
            }
        } header: {
            Text(label).textCase(nil).foregroundStyle(invalid ? Color.orange : Color.secondary)
        }
    }
}

private struct McpEntryRow: View {
    @Binding var entry: McpEntryDraft
    let noun: String
    let secretNote: String?
    let onRemove: () -> Void

    private var named: String { entry.key.isEmpty ? noun : entry.key }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                TextField(noun == "header" ? "Authorization" : "API_KEY", text: Binding(get: { entry.key }, set: rename))
                    .accessibilityLabel("\(noun) name")
                Button {
                    if entry.fromShell {
                        entry.fromShell = false
                        entry.value = ""
                    } else {
                        entry.readFromShell()
                    }
                } label: {
                    Image(systemName: "dollarsign")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(entry.fromShell ? Color.accentColor : Color.secondary)
                        .frame(width: 30, height: 28)
                        .background(entry.fromShell ? Color.accentColor.opacity(0.15) : Color.clear,
                                    in: RoundedRectangle(cornerRadius: 6))
                }
                .accessibilityLabel("\(named) from your shell")
                .accessibilityHint(entry.fromShell
                                   ? "Type the value instead"
                                   : "From your shell: read it from the agent's environment, so it's not in the file")
                .accessibilityAddTraits(entry.fromShell ? .isSelected : [])
                Button(action: onRemove) {
                    Image(systemName: "xmark")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 30, height: 28)
                }
                .accessibilityLabel("Remove \(named)")
            }
            value
            if let secretNote {
                McpNote(text: secretNote, action: "Read it from my shell") { withAnimation { entry.readFromShell() } }
            }
        }
        .font(.system(.subheadline, design: .monospaced))
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .buttonStyle(.borderless)
    }

    @ViewBuilder
    private var value: some View {
        if entry.fromShell {
            HStack(spacing: 4) {
                Text("$").foregroundStyle(Color.accentColor)
                TextField(entry.key.isEmpty ? "NAME" : entry.shellName, text: Binding(get: { entry.value }, set: {
                    entry.value = $0.replacingOccurrences(of: "\\s+", with: "", options: .regularExpression)
                }))
                .accessibilityLabel("Shell variable for \(named)")
            }
        } else if entry.looksSecret {
            SecureField(entry.hidden ? "•••••••• kept as it is" : "value", text: $entry.value)
                .accessibilityLabel("Value of \(named)")
        } else {
            TextField("value", text: $entry.value)
                .accessibilityLabel("Value of \(named)")
        }
    }

    /// A variable still named after its key follows the key.
    private func rename(_ next: String) {
        let key = next.replacingOccurrences(of: "\\s+", with: "", options: .regularExpression)
        let follows = entry.fromShell && entry.value == entry.shellName
        entry.key = key
        if follows { entry.value = entry.shellName }
    }
}
